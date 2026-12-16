import { Injectable, signal } from '@angular/core';
import type { Changes, AppData } from './data';
import { NewUser, User, UserChanges, userError } from '../users/user';

const TIMEOUT_MS = 15_000;
const LONG_TIMEOUT_MS = 120_000;

/** The database could not be used. */
export class ConnectionError extends Error {}

/** Someone else saved changes since the data was last read. */
export class Conflict extends Error {}

/** The session ended, or there was none: the sign-in screen is shown. */
export class SignedOut extends ConnectionError {}

/**
 * Only an administrator can do it, or, when `byPermissions`, the permissions of the person do not
 * allow it.
 */
export class NotAllowed extends Error {
  constructor(readonly byPermissions = false) {
    super();
  }
}

/** The service refused what was asked; the message says why, in Spanish. */
export class RequestError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** The user name or the password is not right, or there were too many attempts. */
export class WrongPassword extends Error {
  constructor(readonly tooMany = false) {
    super();
  }
}

/** Who is signed in: `undefined` until it is known, `null` when no one is. */
const currentUser = signal<User | null | undefined>(undefined);
/** No one can sign in yet: the first administrator must be created. */
const needsSetup = signal(false);
/** How many times the live notices have connected. */
const connections = signal(0);
let notices: EventSource | undefined;
let onNotice: ((revision: number) => void) | undefined;

/** Listens for changes, again after signing in. */
function connect(): void {
  notices?.close();
  if (!onNotice) return;
  const notify = onNotice;
  const source = new EventSource('/api/events');
  notices = source;
  source.onopen = () => connections.update((n) => n + 1);
  source.onmessage = (event) => notify(Number(event.data));
  // The service closes it when the session ends, such as when the user is turned off, and the
  // browser cannot open it again: then it asks whether someone is still signed in.
  source.onerror = () => {
    if (source.readyState === EventSource.CLOSED && notices === source) void checkSession();
  };
}

/** Shows the sign-in screen if the session ended; a connection problem changes nothing. */
async function checkSession(): Promise<void> {
  const response = await fetch('/api/session').catch(() => undefined);
  if (response?.status === 401) {
    notices?.close();
    currentUser.set(null);
  }
}

/** Reads again who is signed in, with what they may do; a connection problem changes nothing. */
async function refreshUser(): Promise<void> {
  const response = await fetch('/api/session').catch(() => undefined);
  if (response?.ok) currentUser.set((await response.json()).user);
}

/** A copy of everything stored, made by the service. */
export interface Backup {
  id: string;
  date: string;
  products: number;
  sales: number;
  customers: number;
}

export interface BackupList {
  /** From newest to oldest. */
  backups: Backup[];
  folder: string;
  /** Whether the last attempt to make one failed. */
  failed: boolean;
}

/** Communication with the service in the `server` folder, which saves to MongoDB. */
@Injectable({ providedIn: 'root' })
export class Api {
  readonly user = currentUser.asReadonly();
  readonly needsSetup = needsSetup.asReadonly();
  /** Grows each time the live notices connect, also when the service starts again. */
  readonly connections = connections.asReadonly();

  /** Who is signed in on this device, if anyone. */
  async session(): Promise<User | null> {
    const response = await fetch('/api/session', { signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(
      () => {
        throw new ConnectionError();
      },
    );
    if (response.status === 401) {
      needsSetup.set(Boolean((await response.json().catch(() => ({}))).setup));
      currentUser.set(null);
      return null;
    }
    if (!response.ok) throw new ConnectionError();
    const { user } = await response.json();
    currentUser.set(user);
    return user;
  }

  /** Fails with `WrongPassword` if the user name or the password is not right. */
  async login(username: string, password: string): Promise<User> {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch(() => {
      throw new ConnectionError();
    });
    if (response.status === 401 || response.status === 429) {
      throw new WrongPassword(response.status === 429);
    }
    if (!response.ok) throw new ConnectionError();
    const { user } = await response.json();
    currentUser.set(user);
    connect();
    return user;
  }

  async logout(): Promise<void> {
    await post('/api/logout', {});
    notices?.close();
    currentUser.set(null);
  }

  /** Changes one's own password; the other devices of this user are signed out. */
  async changePassword(current: string, password: string): Promise<void> {
    await post('/api/password', { current, password });
  }

  async users(): Promise<User[]> {
    return (await send('/api/users')).json().then((body) => body.users);
  }

  async createUser(user: NewUser): Promise<User> {
    return (await post('/api/users', user)).user;
  }

  async updateUser(id: string, changes: UserChanges): Promise<User> {
    const options = {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(changes),
    };
    return (await (await send(`/api/users/${encodeURIComponent(id)}`, options)).json()).user;
  }

  async read(): Promise<{ revision: number; data: AppData }> {
    return (await send('/api/data')).json();
  }

  /** Saves all the changes or none, and returns the new revision. */
  async save(revision: number, changes: Changes): Promise<number> {
    return (await post('/api/changes', { revision, changes })).revision;
  }

  async backups(): Promise<BackupList> {
    return (await send('/api/backups')).json();
  }

  /** Returns whether it was needed: nothing is done if there were no changes since the last one. */
  async createBackup(): Promise<boolean> {
    return (await post('/api/backups', {}, LONG_TIMEOUT_MS)).created;
  }

  /** Leaves everything as it was in that backup; `listen` will report it. */
  async restoreBackup(id: string): Promise<void> {
    await post('/api/restore', { id }, LONG_TIMEOUT_MS);
  }

  /** Saves an image and returns its id. */
  async upload(image: Blob): Promise<string> {
    const response = await send('/api/files', {
      method: 'POST',
      headers: { 'Content-Type': image.type || 'image/jpeg' },
      body: image,
    });
    return (await response.json()).id;
  }

  /** Reports the current revision on connect and every time the data changes. */
  listen(onChange: (revision: number) => void): void {
    onNotice = onChange;
    connect();
  }

  /**
   * Listens again, if someone is signed in, which also reports the current revision. A phone cuts
   * the connection of an app left in the background, sometimes without it noticing.
   */
  reconnect(): void {
    if (currentUser()) connect();
  }

  /** The version of the app the service has, which may be newer than the one that is open. */
  async version(): Promise<string> {
    return (await (await send('/api/version')).json()).version;
  }
}

export function fileUrl(id: string): string {
  return `/api/files/${id}`;
}

async function post(url: string, content: unknown, timeout?: number) {
  const options = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(content),
  };
  return (await send(url, options, timeout)).json();
}

async function send(url: string, options?: RequestInit, timeout = TIMEOUT_MS): Promise<Response> {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(timeout),
  }).catch(() => {
    throw new ConnectionError();
  });
  if (response.status === 409) throw new Conflict();
  if (response.status === 401) {
    currentUser.set(null);
    notices?.close();
    throw new SignedOut();
  }
  if (response.status === 403) {
    const { code } = await response.json().catch(() => ({}));
    if (code !== 'not-allowed') throw new NotAllowed();
    // The permissions changed since they were read: the screens show what is allowed now.
    void refreshUser();
    throw new NotAllowed(true);
  }
  if (response.status === 400) {
    const { code } = await response.json().catch(() => ({}));
    if (code) throw new RequestError(code, userError(code));
  }
  if (!response.ok) throw new ConnectionError();
  return response;
}
