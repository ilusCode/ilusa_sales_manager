import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { createDatabase } from './database.mjs';
import { startServer } from './server.mjs';
import { freePort, json, memoryClient, openNotices as notices } from './testing.mjs';
import { createUsers } from './users.mjs';

// The whole service without any of the other APIs: it signs people in, and keeps the data, the
// photos and the backups itself. The database is in memory, and the backups go to a folder that is
// deleted.

const PASSWORD = 'a good password';

let folder;
let database;
let users;
let service;
let port;
let base;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'ilusia-'));
  await mkdir(join(folder, 'app'));
  await writeFile(join(folder, 'app', 'index.html'), '<h1>Ilusia</h1>');
  await writeFile(join(folder, 'app', 'main-ABCDEFGH.js'), 'app()');
  database = createDatabase('', '', memoryClient());
  users = createUsers(database.collection);
  await users.create({ username: 'ana', name: 'Ana', role: 'admin', password: PASSWORD });
  port = await freePort();
  base = `http://127.0.0.1:${port}`;
  service = await startServer({
    port,
    database,
    backupFolder: join(folder, 'backups'),
    staticFolder: join(folder, 'app'),
  });
});

afterEach(async () => {
  await service.close();
  await rm(folder, { recursive: true });
});

const login = (username, password = PASSWORD) =>
  fetch(`${base}/api/login`, json({ username, password }));

/** Signs in and gives the cookie. */
async function signIn(username = 'ana') {
  const response = await login(username);
  assert.equal(response.status, 200);
  return response.headers.get('set-cookie').split(';')[0];
}

/** Asks for something with a session: with `body`, sends it. */
async function call(cookie, path, body, method) {
  const options = body === undefined ? {} : json(body);
  const response = await fetch(base + path, {
    ...options,
    ...(method && { method }),
    headers: { ...options.headers, Cookie: cookie },
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

const employee = (permissions) =>
  users.create({
    username: 'luis',
    name: 'Luis',
    role: 'employee',
    password: PASSWORD,
    ...(permissions && { permissions }),
  });

const product = (id) => ({ products: { save: [{ id, name: id }], remove: [] } });

test('signs in and out', async () => {
  const response = await login(' ANA ');
  const { user } = await response.json();
  assert.equal(user.name, 'Ana');
  assert.equal(user.passwordHash, undefined);
  assert.match(response.headers.get('set-cookie'), /HttpOnly/);
  const cookie = response.headers.get('set-cookie').split(';')[0];
  assert.equal((await call(cookie, '/api/session')).body.user.username, 'ana');
  const out = await fetch(`${base}/api/logout`, {
    ...json({}),
    headers: { ...json({}).headers, Cookie: cookie },
  });
  assert.equal(out.status, 200);
  assert.deepEqual(await call(cookie, '/api/session'), {
    status: 401,
    body: { error: 'Sign in first.', setup: false },
  });
});

test('says that the first user is missing', async () => {
  await database.collection('users').deleteMany({});
  assert.equal((await call('', '/api/session')).body.setup, true);
});

test('makes whoever tries many passwords wait', async () => {
  let response;
  for (let i = 0; i < 30; i++) {
    response = await login('ana', 'not that one');
    if (response.status !== 401) break;
  }
  assert.equal(response.status, 429);
  assert.ok(Number(response.headers.get('retry-after')) > 0);
  // Not even with the right one, until then.
  assert.equal((await login('ana')).status, 429);
});

test('needs a session for everything else', async () => {
  for (const path of [
    '/api/data',
    '/api/version',
    '/api/backups',
    '/api/files/x',
    '/api/events',
    '/api/users',
  ]) {
    assert.equal((await call('', path)).status, 401, path);
  }
  assert.equal((await call('', '/api/nothing')).status, 404);
});

test('says which version of the app it has', async () => {
  const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url)));
  assert.deepEqual(await call(await signIn(), '/api/version'), { status: 200, body: { version } });
});

test('changes one’s own password, and signs out the other devices', async () => {
  const [phone, computer] = [await signIn(), await signIn()];
  const change = (current, password) => call(computer, '/api/password', { current, password });
  const wrong = await change('not that one', 'another password');
  assert.equal(wrong.status, 400);
  assert.equal(wrong.body.code, 'wrong-password');
  assert.equal((await change(PASSWORD, 'another password')).status, 200);
  assert.equal((await call(computer, '/api/session')).status, 200);
  assert.equal((await call(phone, '/api/session')).status, 401);
  assert.equal((await login('ana', 'another password')).status, 200);
});

test('lets only an administrator manage the users', async () => {
  await employee();
  const [ana, luis] = [await signIn(), await signIn('luis')];
  assert.equal((await call(luis, '/api/users')).status, 403);

  const data = { username: 'eva', name: 'Eva', role: 'employee', password: PASSWORD };
  const created = await call(ana, '/api/users', data);
  assert.equal(created.status, 201);
  assert.equal((await call(ana, '/api/users', data)).status, 400);
  const { body } = await call(ana, '/api/users');
  assert.deepEqual(
    body.users.map((u) => u.name),
    ['Ana', 'Eva', 'Luis'],
  );
  const path = `/api/users/${created.body.user.id}`;
  const changed = await call(ana, path, { name: 'Eva María' }, 'PATCH');
  assert.equal(changed.body.user.name, 'Eva María');
  assert.equal((await call(ana, '/api/users', { name: 'x' }, 'PATCH')).status, 404);
  assert.equal((await call(ana, '/api/users/none', { name: 'x' }, 'PATCH')).body.code, 'not-found');
});

test('closes at once the screens of who is turned off', async () => {
  const { id } = await employee();
  const [ana, luis] = [await signIn(), await signIn('luis')];
  const tab = await notices(base, luis);
  await call(ana, `/api/users/${id}`, { active: false }, 'PATCH');
  await tab.ended;
  assert.equal((await call(luis, '/api/session')).status, 401);
  assert.equal((await login('luis')).status, 401);
});

test('saves the changes, tells the open screens and refuses what is out of date', async () => {
  const cookie = await signIn();
  const tab = await notices(base, cookie);
  assert.equal(tab.first, 0);
  const saved = await call(cookie, '/api/changes', { revision: 0, changes: product('mug') });
  assert.deepEqual(saved, { status: 200, body: { revision: 1 } });
  assert.equal(await tab.next(), 1);
  assert.deepEqual((await call(cookie, '/api/data')).body.data.products, [
    { id: 'mug', name: 'mug' },
  ]);
  const late = await call(cookie, '/api/changes', { revision: 0, changes: product('plate') });
  assert.equal(late.status, 409);
  const invalid = await call(cookie, '/api/changes', { revision: -1, changes: {} });
  assert.equal(invalid.status, 400);
});

test('writes who made each change, and lets no one change it later', async () => {
  const cookie = await signIn();
  const history = (entry) => ({ history: { save: [entry], remove: [] } });
  const entry = { id: 'h1', type: 'sale', user: 'Someone else' };
  await call(cookie, '/api/changes', { revision: 0, changes: history(entry) });
  const changed = { ...entry, type: 'add' };
  await call(cookie, '/api/changes', { revision: 1, changes: history(changed) });
  await call(cookie, '/api/changes', {
    revision: 2,
    changes: { history: { save: [], remove: ['h1'] } },
  });
  assert.deepEqual((await call(cookie, '/api/data')).body.data.history, [
    { id: 'h1', type: 'sale', user: 'Ana', username: 'ana' },
  ]);
});

test('refuses what the permissions do not allow', async () => {
  await employee({
    sales: 'view',
    orders: 'none',
    inventory: 'view',
    customers: 'none',
    discounts: 'none',
    cash: 'none',
    reports: 'none',
    history: 'none',
    backups: 'none',
  });
  const cookie = await signIn('luis');
  for (const [path, body] of [
    ['/api/changes', { revision: 0, changes: product('mug') }],
    ['/api/backups', undefined],
    ['/api/backups', {}],
  ]) {
    const answer = await call(cookie, path, body);
    assert.equal(answer.status, 403);
    assert.equal(answer.body.code, 'not-allowed');
  }
  assert.equal((await database.read()).revision, 0);
});

test('keeps the photos, for who is signed in', async () => {
  const cookie = await signIn();
  const send = (type) =>
    fetch(`${base}/api/files`, {
      method: 'POST',
      headers: { 'Content-Type': type, Cookie: cookie },
      body: 'photo',
    });
  const { id } = await (await send('image/png')).json();
  const photo = await fetch(`${base}/api/files/${id}`, { headers: { Cookie: cookie } });
  assert.equal(photo.headers.get('content-type'), 'image/png');
  assert.match(photo.headers.get('cache-control'), /immutable/);
  assert.equal(await photo.text(), 'photo');
  assert.equal((await call(cookie, '/api/files/none')).status, 404);
  assert.equal((await call(cookie, '/api/files')).status, 404);
  assert.notEqual((await send('text/html')).status, 201);
});

test('makes backups and goes back to one of them', async () => {
  const cookie = await signIn();
  await call(cookie, '/api/changes', { revision: 0, changes: product('mug') });
  assert.deepEqual(await call(cookie, '/api/backups', {}), {
    status: 200,
    body: { created: true },
  });
  assert.equal((await call(cookie, '/api/backups', {})).body.created, false);
  const [backup] = (await call(cookie, '/api/backups')).body.backups;
  assert.equal(backup.products, 1);
  await call(cookie, '/api/changes', {
    revision: 1,
    changes: { products: { save: [], remove: ['mug'] } },
  });
  const tab = await notices(base, cookie);
  const restored = await call(cookie, '/api/restore', { id: backup.id });
  assert.equal(restored.status, 200);
  assert.equal(await tab.next(), restored.body.revision);
  assert.equal((await call(cookie, '/api/data')).body.data.products.length, 1);
  assert.equal((await call(cookie, '/api/restore', { id: '../../x' })).status, 400);
  assert.equal((await call(cookie, '/api/restore', { id: 5 })).status, 400);
});

test('lets only an administrator restore a backup', async () => {
  await employee();
  assert.equal((await call(await signIn('luis'), '/api/restore', { id: 'x' })).status, 403);
});

test('refuses what is not JSON, or is too large', async () => {
  const cookie = await signIn();
  const send = (type, body) =>
    fetch(`${base}/api/password`, {
      method: 'POST',
      headers: { 'Content-Type': type, Cookie: cookie },
      body,
    });
  assert.equal((await send('text/plain', '{}')).status, 400);
  assert.equal((await send('application/json', '{')).status, 400);
  const large = await send('application/json', JSON.stringify('x'.repeat(5000))).catch(() => null);
  assert.notEqual(large?.status, 200);
});

test('says so when the database cannot be used, and keeps running', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  const cookie = await signIn();
  const read = t.mock.method(database, 'read', async () => {
    throw new Error('connection lost');
  });
  assert.equal((await call(cookie, '/api/data')).status, 503);
  assert.ok(log.mock.calls.some((c) => c.arguments.includes('connection lost')));
  read.mock.restore();
  assert.equal((await call(cookie, '/api/data')).status, 200);
});

test('serves the app and its screens, and not what is outside its folder', async () => {
  const page = await fetch(`${base}/orders/123`);
  assert.equal(page.status, 200);
  assert.equal(await page.text(), '<h1>Ilusia</h1>');
  assert.equal(page.headers.get('cache-control'), 'no-cache');
  assert.equal(page.headers.get('x-frame-options'), 'DENY');
  const script = await fetch(`${base}/main-ABCDEFGH.js`, { method: 'HEAD' });
  assert.match(script.headers.get('cache-control'), /immutable/);
  assert.equal(script.headers.get('content-length'), '5');
  assert.equal((await fetch(`${base}/none.js`)).status, 404);
});

test('serves no one who comes through another web page’s domain', async () => {
  const status = await new Promise((resolve, reject) => {
    httpRequest({ port, path: '/api/session', headers: { Host: 'evil.example' } }, (response) => {
      response.resume();
      resolve(response.statusCode);
    })
      .on('error', reject)
      .end();
  });
  assert.equal(status, 403);
});
