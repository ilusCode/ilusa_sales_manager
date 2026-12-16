import {
  Api,
  Conflict,
  ConnectionError,
  fileUrl,
  NotAllowed,
  RequestError,
  SignedOut,
  WrongPassword,
} from './api';

/** Stands in for the browser's live notices. */
class Notices {
  static readonly CLOSED = 2;
  static last: Notices;
  readyState = 1;
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onerror?: () => void;
  constructor(readonly url: string) {
    Notices.last = this;
  }
  close() {
    this.readyState = Notices.CLOSED;
  }
}

const ana = { id: 'u1', username: 'ana', name: 'Ana', role: 'admin', active: true };

describe('Api', () => {
  const fetch = vi.fn<(url: string, options?: RequestInit) => Promise<unknown>>();
  let api: Api;
  beforeEach(() => {
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('EventSource', Notices);
    api = new Api();
  });
  afterEach(() => {
    fetch.mockReset();
    vi.unstubAllGlobals();
  });

  /** What the service answers next. */
  const answer = (status: number, body: unknown = {}) =>
    fetch.mockResolvedValueOnce({
      status,
      ok: status >= 200 && status < 300,
      json: async () => {
        if (body === 'not json') throw new SyntaxError();
        return body;
      },
    });
  const signIn = async () => {
    answer(200, { user: ana });
    await api.login('ana', 'a password');
  };
  /** What the last request sent. */
  const sent = () => {
    const [url, options] = fetch.mock.lastCall!;
    return {
      url,
      method: options?.method ?? 'GET',
      body: typeof options?.body === 'string' ? JSON.parse(options.body) : options?.body,
    };
  };

  describe('session', () => {
    it('knows who is signed in', async () => {
      answer(200, { user: ana });
      expect(await api.session()).toEqual(ana);
      expect(api.user()).toEqual(ana);
    });

    it('knows that no one is, and whether the first user is missing', async () => {
      answer(401, { setup: true });
      expect(await api.session()).toBeNull();
      expect(api.user()).toBeNull();
      expect(api.needsSetup()).toBe(true);
      answer(401, 'not json');
      await api.session();
      expect(api.needsSetup()).toBe(false);
    });

    it('fails without a connection or if the service does', async () => {
      fetch.mockRejectedValueOnce(new TypeError());
      await expect(api.session()).rejects.toBeInstanceOf(ConnectionError);
      answer(503);
      await expect(api.session()).rejects.toBeInstanceOf(ConnectionError);
    });
  });

  describe('login', () => {
    it('signs in with what was written', async () => {
      await signIn();
      expect(sent()).toEqual({
        url: '/api/login',
        method: 'POST',
        body: { username: 'ana', password: 'a password' },
      });
      expect(api.user()).toEqual(ana);
    });

    it('tells a wrong password from too many attempts and from no connection', async () => {
      answer(401);
      await expect(api.login('ana', 'x')).rejects.toMatchObject({ tooMany: false });
      answer(429);
      const error = await api.login('ana', 'x').catch((e) => e);
      expect(error).toBeInstanceOf(WrongPassword);
      expect(error.tooMany).toBe(true);
      answer(500);
      await expect(api.login('ana', 'x')).rejects.toBeInstanceOf(ConnectionError);
      fetch.mockRejectedValueOnce(new TypeError());
      await expect(api.login('ana', 'x')).rejects.toBeInstanceOf(ConnectionError);
    });

    it('signs out, and stops listening', async () => {
      api.listen(() => {});
      await signIn();
      answer(200);
      await api.logout();
      expect(sent().url).toBe('/api/logout');
      expect(api.user()).toBeNull();
      expect(Notices.last.readyState).toBe(Notices.CLOSED);
    });
  });

  it('asks for each thing where it is', async () => {
    const users = [ana];
    answer(200, { users });
    expect(await api.users()).toEqual(users);
    expect(sent().url).toBe('/api/users');

    answer(201, { user: ana });
    const data = { username: 'ana', name: 'Ana', role: 'admin', password: 'a password' };
    expect(await api.createUser(data as Parameters<Api['createUser']>[0])).toEqual(ana);
    expect(sent()).toEqual({ url: '/api/users', method: 'POST', body: data });

    answer(200, { user: ana });
    expect(await api.updateUser('a/b', { active: false })).toEqual(ana);
    expect(sent()).toEqual({ url: '/api/users/a%2Fb', method: 'PATCH', body: { active: false } });

    answer(200, { revision: 3, data: {} });
    expect(await api.read()).toEqual({ revision: 3, data: {} });
    expect(sent().url).toBe('/api/data');

    answer(200, { version: '1.0.0' });
    expect(await api.version()).toBe('1.0.0');
    expect(sent().url).toBe('/api/version');

    answer(200, { revision: 4 });
    expect(await api.save(3, {})).toBe(4);
    expect(sent()).toEqual({
      url: '/api/changes',
      method: 'POST',
      body: { revision: 3, changes: {} },
    });

    answer(200, {});
    await api.changePassword('old', 'new');
    expect(sent()).toMatchObject({
      url: '/api/password',
      body: { current: 'old', password: 'new' },
    });
  });

  it('makes, lists and restores backups', async () => {
    const list = { backups: [], folder: 'x', failed: false };
    answer(200, list);
    expect(await api.backups()).toEqual(list);
    answer(200, { created: false });
    expect(await api.createBackup()).toBe(false);
    expect(sent()).toMatchObject({ url: '/api/backups', method: 'POST' });
    answer(200, { revision: 1 });
    await api.restoreBackup('b1');
    expect(sent()).toEqual({ url: '/api/restore', method: 'POST', body: { id: 'b1' } });
  });

  it('uploads an image as it is, with its type', async () => {
    const image = new Blob(['x'], { type: 'image/png' });
    answer(201, { id: 'f1' });
    expect(await api.upload(image)).toBe('f1');
    expect(sent().body).toBe(image);
    expect(fetch.mock.lastCall![1]!.headers).toEqual({ 'Content-Type': 'image/png' });
    answer(201, { id: 'f2' });
    await api.upload(new Blob(['x']));
    expect(fetch.mock.lastCall![1]!.headers).toEqual({ 'Content-Type': 'image/jpeg' });
    expect(fileUrl('f1')).toBe('/api/files/f1');
  });

  describe('when the service refuses', () => {
    it('tells a conflict, a service that fails and no connection apart', async () => {
      answer(409);
      await expect(api.save(1, {})).rejects.toBeInstanceOf(Conflict);
      answer(503);
      await expect(api.read()).rejects.toBeInstanceOf(ConnectionError);
      fetch.mockRejectedValueOnce(new TypeError());
      await expect(api.read()).rejects.toBeInstanceOf(ConnectionError);
    });

    it('signs out if the session ended', async () => {
      await signIn();
      answer(401);
      await expect(api.read()).rejects.toBeInstanceOf(SignedOut);
      expect(api.user()).toBeNull();
    });

    it('explains why, when the service says so', async () => {
      answer(400, { code: 'taken' });
      const error = await api.users().catch((e) => e);
      expect(error).toBeInstanceOf(RequestError);
      expect(error.code).toBe('taken');
      expect(error.message).not.toBe('');
      answer(400, 'not json');
      await expect(api.users()).rejects.toBeInstanceOf(ConnectionError);
    });

    it('tells what only an administrator can do from what the permissions do not allow', async () => {
      answer(403, 'not json');
      const admin = await api.users().catch((e) => e);
      expect(admin).toBeInstanceOf(NotAllowed);
      expect(admin.byPermissions).toBe(false);
      expect(fetch).toHaveBeenCalledOnce();
    });

    it('reads the permissions again if they changed', async () => {
      await signIn();
      answer(403, { code: 'not-allowed' });
      answer(200, { user: { ...ana, role: 'employee' } });
      await expect(api.save(1, {})).rejects.toMatchObject({ byPermissions: true });
      await vi.waitFor(() => expect(api.user()?.role).toBe('employee'));
    });
  });

  describe('listen', () => {
    it('reports each revision', () => {
      const onChange = vi.fn();
      api.listen(onChange);
      expect(Notices.last.url).toBe('/api/events');
      Notices.last.onmessage!({ data: '7' });
      expect(onChange).toHaveBeenCalledWith(7);
    });

    it('listens again after signing in, and only once', async () => {
      api.listen(() => {});
      const before = Notices.last;
      await signIn();
      expect(Notices.last).not.toBe(before);
      expect(before.readyState).toBe(Notices.CLOSED);
    });

    it('counts each time it connects', () => {
      api.listen(() => {});
      const before = api.connections();
      Notices.last.onopen!();
      expect(api.connections()).toBe(before + 1);
    });

    it('listens again when asked, only with someone signed in', async () => {
      await signIn();
      api.listen(() => {});
      const before = Notices.last;
      api.reconnect();
      expect(Notices.last).not.toBe(before);
      expect(before.readyState).toBe(Notices.CLOSED);

      answer(200);
      await api.logout();
      const last = Notices.last;
      api.reconnect();
      expect(Notices.last).toBe(last);
    });

    it('asks whether the session ended when the service closes it', async () => {
      await signIn();
      api.listen(() => {});
      const notices = Notices.last;
      fetch.mockClear();
      // It is trying to connect again on its own.
      notices.onerror!();
      expect(fetch).not.toHaveBeenCalled();

      notices.readyState = Notices.CLOSED;
      fetch.mockRejectedValueOnce(new TypeError());
      notices.onerror!();
      await new Promise((resolve) => setTimeout(resolve));
      expect(api.user()).toEqual(ana);

      answer(401);
      notices.onerror!();
      await vi.waitFor(() => expect(api.user()).toBeNull());
    });
  });
});
