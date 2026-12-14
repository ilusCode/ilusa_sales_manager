import assert from 'node:assert/strict';
import { createServer, get } from 'node:http';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { newToken, tokenHash } from './auth.mjs';
import { startServer } from './server.mjs';

// The service with AUTH_API_URL: a sign-in API made up for the tests stands in for
// ilusia-auth-api, and a database in memory for MongoDB.

/** The few MongoDB operations the service uses to check sessions, on arrays in memory. */
function memoryDatabase() {
  const data = new Map();
  const matches = (doc, filter) =>
    Object.entries(filter).every(([key, value]) =>
      value && typeof value === 'object' && '$ne' in value
        ? doc[key] !== value.$ne
        : doc[key] === value,
    );
  const collection = (name) => {
    if (!data.has(name)) data.set(name, []);
    const docs = data.get(name);
    const remove = (filter, many) => {
      for (let i = docs.length - 1; i >= 0; i--) {
        if (matches(docs[i], filter)) {
          docs.splice(i, 1);
          if (!many) break;
        }
      }
    };
    return {
      createIndex: async () => {},
      findOne: async (filter) => docs.find((doc) => matches(doc, filter)) ?? null,
      countDocuments: async (filter = {}) => docs.filter((doc) => matches(doc, filter)).length,
      insertOne: async (doc) => void docs.push(doc),
      deleteOne: async (filter) => remove(filter, false),
      deleteMany: async (filter) => remove(filter, true),
    };
  };
  return {
    collection,
    revision: async () => 0,
    cleanUpFiles: async () => {},
    close: async () => {},
  };
}

/** A free port on this computer. */
function freePort() {
  return new Promise((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

let database;
let calls;
let answer;
let api;
let apiUrl;
let service;
let base;

before(async () => {
  // The sign-in API: records each request and answers with `answer`.
  api = createServer(async (request, response) => {
    const parts = [];
    for await (const part of request) parts.push(part);
    const call = {
      method: request.method,
      url: request.url,
      headers: request.headers,
      body: Buffer.concat(parts).toString(),
    };
    calls.push(call);
    const reply = await answer(call);
    // `null` stands for an API that cannot be reached: the connection drops.
    if (reply === null) return request.socket.destroy();
    const { status = 200, body = {}, headers = {} } = reply;
    response.writeHead(status, { 'Content-Type': 'application/json', ...headers });
    response.end(JSON.stringify(body));
  });
  await new Promise((resolve) => api.listen(0, '127.0.0.1', resolve));
  apiUrl = `http://127.0.0.1:${api.address().port}`;
});

after(() => api.close());

beforeEach(async () => {
  calls = [];
  answer = () => ({});
  database = memoryDatabase();
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  service = await startServer({
    port,
    database,
    authApi: apiUrl,
    // Neither backups nor photos are used here; this keeps the service from making backups.
    backupsApi: 'http://127.0.0.1:9',
  });
});

afterEach(() => service.close());

/** Adds a user with an open session, as the sign-in API would, and returns its cookie. */
async function signedIn(role, id = `id-${role}`) {
  const token = newToken();
  await database.collection('users').insertOne({
    _id: id,
    username: role,
    name: role,
    role,
    active: true,
  });
  await database.collection('sessions').insertOne({
    _id: tokenHash(token),
    userId: id,
    expiresAt: new Date(Date.now() + 60_000),
  });
  return `ilusia_session=${token}`;
}

/** Opens the live notices of a session; resolves `ended` when the service closes them. */
function openNotices(cookie) {
  return new Promise((resolve, reject) => {
    get(`${base}/api/events`, { headers: { Cookie: cookie } }, (response) => {
      assert.equal(response.statusCode, 200);
      const ended = new Promise((done) => response.on('close', done));
      response.once('data', () => resolve({ ended, response }));
      response.resume();
    }).on('error', reject);
  });
}

const json = (body, headers = {}) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body),
});

test('passes a sign-in on with the device and HTTPS, and gives back its cookie', async () => {
  answer = () => ({
    body: { user: { id: 'u1' } },
    headers: { 'Set-Cookie': 'ilusia_session=abc; Path=/; HttpOnly; Secure' },
  });
  const response = await fetch(
    `${base}/api/login`,
    json({ username: 'ana', password: 'una clave' }, { 'X-Forwarded-For': '203.0.113.5' }),
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { user: { id: 'u1' } });
  assert.equal(response.headers.get('set-cookie'), 'ilusia_session=abc; Path=/; HttpOnly; Secure');
  const [call] = calls;
  assert.equal(call.method, 'POST');
  assert.equal(call.url, '/api/login');
  assert.deepEqual(JSON.parse(call.body), { username: 'ana', password: 'una clave' });
  assert.equal(call.headers['x-forwarded-for'], '203.0.113.5');
  assert.equal(call.headers['x-forwarded-proto'], 'https');
});

test('gives back the wait of a blocked sign-in', async () => {
  answer = () => ({
    status: 429,
    body: { error: 'Too many attempts.' },
    headers: { 'Retry-After': '900' },
  });
  const response = await fetch(`${base}/api/login`, json({ username: 'ana', password: 'x' }));
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('retry-after'), '900');
});

test('passes the session question on with the cookie', async () => {
  answer = () => ({ status: 401, body: { error: 'Sign in first.', setup: false } });
  const response = await fetch(`${base}/api/session`, {
    headers: { Cookie: 'ilusia_session=abc' },
  });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'Sign in first.', setup: false });
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].headers.cookie, 'ilusia_session=abc');
});

test('does not pass on content that is not JSON', async () => {
  const response = await fetch(`${base}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: 'ana',
  });
  assert.equal(response.status, 400);
  assert.equal(calls.length, 0);
});

test('checks the session and the role itself before passing the users screen on', async () => {
  assert.equal((await fetch(`${base}/api/users`)).status, 401);
  const employee = await signedIn('employee');
  assert.equal((await fetch(`${base}/api/users`, { headers: { Cookie: employee } })).status, 403);
  assert.equal(calls.length, 0);

  answer = () => ({ body: { users: [] } });
  const admin = await signedIn('admin');
  const response = await fetch(`${base}/api/users`, { headers: { Cookie: admin } });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { users: [] });
  assert.equal(calls[0].url, '/api/users');
});

test('passes a user change on to that user, and needs a valid user id', async () => {
  const admin = await signedIn('admin');
  const change = (path) =>
    fetch(`${base}${path}`, { ...json({ name: 'Ana' }, { Cookie: admin }), method: 'PATCH' });
  for (const path of ['/api/users', '/api/users/a%20b', '/api/users/..%2Fsession']) {
    assert.equal((await change(path)).status, 404, path);
  }
  assert.equal(calls.length, 0);

  const id = '3f2b8c1e-9a4d-4c6b-8e2f-1a2b3c4d5e6f';
  answer = () => ({ body: { user: { id } } });
  const response = await change(`/api/users/${id}`);
  assert.equal(response.status, 200);
  assert.equal(calls[0].method, 'PATCH');
  assert.equal(calls[0].url, `/api/users/${id}`);
});

test('closes the live notices of a session the sign-in API ends', async () => {
  const cookie = await signedIn('employee');
  const notices = await openNotices(cookie);
  answer = async () => {
    // The sign-in API ends the session in the shared database.
    await database.collection('sessions').deleteMany({ userId: 'id-employee' });
    return { body: {}, headers: { 'Set-Cookie': 'ilusia_session=; Max-Age=0' } };
  };
  const response = await fetch(`${base}/api/logout`, json({}, { Cookie: cookie }));
  assert.equal(response.status, 200);
  assert.equal(calls[0].url, '/api/logout');
  await notices.ended;
});

test('closes the live notices of a user an administrator turns off', async () => {
  const admin = await signedIn('admin');
  const employee = await signedIn('employee');
  const notices = await openNotices(employee);
  answer = async () => {
    await database.collection('sessions').deleteMany({ userId: 'id-employee' });
    return { body: { user: { id: 'id-employee', active: false } } };
  };
  await fetch(`${base}/api/users/id-employee`, {
    ...json({ active: false }, { Cookie: admin }),
    method: 'PATCH',
  });
  await notices.ended;
});

test('keeps the live notices of the tab that changes its own password', async () => {
  const cookie = await signedIn('employee');
  const notices = await openNotices(cookie);
  answer = () => ({ body: {} });
  const response = await fetch(
    `${base}/api/password`,
    json({ current: 'una clave', password: 'otra clave' }, { Cookie: cookie }),
  );
  assert.equal(response.status, 200);
  assert.equal(calls[0].url, '/api/password');
  assert.equal(notices.response.destroyed, false);
  notices.response.destroy();
});

test('answers 503 when the sign-in API cannot be reached', async (context) => {
  context.mock.method(console, 'error', () => {});
  answer = () => null;
  const response = await fetch(`${base}/api/login`, json({ username: 'ana', password: 'x' }));
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'The sign-in API could not be used.' });
  assert.match(
    console.error.mock.calls[0].arguments[0],
    /No se pudo usar la API de inicio de sesión/,
  );
});
