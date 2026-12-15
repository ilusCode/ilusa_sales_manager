import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import { startServer } from './server.mjs';
import {
  fakeApi,
  freePort,
  json,
  memoryDatabase,
  openNotices as notices,
  signedIn as addSession,
} from './testing.mjs';

// The service with DATA_API_URL: a data API made up for the tests stands in for ilusia-data-api,
// and a database in memory for MongoDB, which this service only reads the sessions from.

let database;
let calls;
let answer;
let api;
let service;
let base;

before(async () => {
  api = await fakeApi();
  api.answer = (call) => answer(call);
});

after(() => api.close());

beforeEach(async () => {
  api.calls.length = 0;
  calls = api.calls;
  answer = () => ({});
  database = memoryDatabase();
  // With the data API, this service never asks its own database for the revision.
  database.revision = () => assert.fail('the revision comes from the data API');
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  service = await startServer({
    port,
    database,
    dataApi: api.url,
    // Neither backups nor photos are used here; this keeps the service from making backups.
    backupsApi: 'http://127.0.0.1:9',
  });
});

afterEach(() => service.close());

const signedIn = () => addSession(database, 'employee');
const openNotices = (cookie) => notices(base, cookie);

test('checks the session itself before passing the data on', async () => {
  assert.equal((await fetch(`${base}/api/data`)).status, 401);
  assert.equal(
    (await fetch(`${base}/api/changes`, json({ revision: 0, changes: {} }))).status,
    401,
  );
  assert.equal(calls.length, 0);
});

test('passes the data on with the cookie, and gives back the answer as it came', async () => {
  const cookie = await signedIn();
  const text = '{"revision":7,  "data":{"products":[{"id":"p1","price":12.5}]}}';
  answer = () => ({ text });
  const response = await fetch(`${base}/api/data`, { headers: { Cookie: cookie } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/json');
  assert.equal(await response.text(), text);
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].url, '/api/data');
  assert.equal(calls[0].headers.cookie, cookie);
});

test('passes a save on as it was sent, and notifies the open tabs', async () => {
  const cookie = await signedIn();
  answer = (call) =>
    call.url === '/api/revision' ? { body: { revision: 3 } } : { body: { revision: 4 } };
  const tab = await openNotices(cookie);
  assert.equal(tab.first, 3);

  const sent = '{"revision":3,"changes":{"products":{"save":[{"id":"p1","n":-0}],"remove":[]}}}';
  const response = await fetch(`${base}/api/changes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: sent,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { revision: 4 });
  const save = calls.find((call) => call.url === '/api/changes');
  assert.equal(save.method, 'POST');
  assert.equal(save.body, sent);
  assert.equal(save.headers['content-type'], 'application/json');
  assert.equal(save.headers.cookie, cookie);
  assert.equal(await tab.next(), 4);
  tab.response.destroy();
});

test('gives back a refused save and notifies nobody', async () => {
  const cookie = await signedIn();
  let saves = 0;
  answer = (call) => {
    if (call.url === '/api/revision') return { body: { revision: 3 } };
    saves++;
    return saves === 1
      ? { status: 409, body: { error: 'The data changed.' } }
      : { body: { revision: 4 } };
  };
  const tab = await openNotices(cookie);
  const refused = await fetch(
    `${base}/api/changes`,
    json({ revision: 2, changes: {} }, { Cookie: cookie }),
  );
  assert.equal(refused.status, 409);
  assert.deepEqual(await refused.json(), { error: 'The data changed.' });
  // The next notice is the next save's, not the refused one's.
  await fetch(`${base}/api/changes`, json({ revision: 3, changes: {} }, { Cookie: cookie }));
  assert.equal(await tab.next(), 4);
  tab.response.destroy();
});

test('does not pass on content that is not JSON or too large', async () => {
  const cookie = await signedIn();
  const wrongType = await fetch(`${base}/api/changes`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain', Cookie: cookie },
    body: '{}',
  });
  assert.equal(wrongType.status, 400);
  const large = await fetch(`${base}/api/changes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: ' '.repeat(15 * 1024 * 1024 + 1),
  });
  assert.equal(large.status, 400);
  assert.deepEqual(await large.json(), { error: 'The content is too large.' });
  assert.equal(calls.length, 0);
});

test('gives back the answer of the data API when it refuses the revision', async () => {
  const cookie = await signedIn();
  answer = () => ({ status: 401, body: { error: 'Sign in first.' } });
  const response = await fetch(`${base}/api/events`, { headers: { Cookie: cookie } });
  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: 'Sign in first.' });
});

test('answers 503 when the data API cannot be reached', async (context) => {
  context.mock.method(console, 'error', () => {});
  const cookie = await signedIn();
  answer = () => null;
  const response = await fetch(`${base}/api/data`, { headers: { Cookie: cookie } });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'The data API could not be used.' });
  assert.match(console.error.mock.calls[0].arguments[0], /No se pudo usar la API de datos/);
});

test('notifies nobody when a save comes back without a revision', async (context) => {
  context.mock.method(console, 'error', () => {});
  const cookie = await signedIn();
  let saves = 0;
  answer = (call) => {
    if (call.url === '/api/revision') return { body: { revision: 3 } };
    saves++;
    return saves === 1 ? { text: 'not JSON' } : { body: { revision: 5 } };
  };
  const tab = await openNotices(cookie);
  const broken = await fetch(
    `${base}/api/changes`,
    json({ revision: 3, changes: {} }, { Cookie: cookie }),
  );
  assert.equal(broken.status, 200);
  assert.equal(await broken.text(), 'not JSON');
  assert.match(console.error.mock.calls[0].arguments[1], /without a revision/);
  // The next notice is the next save's.
  await fetch(`${base}/api/changes`, json({ revision: 3, changes: {} }, { Cookie: cookie }));
  assert.equal(await tab.next(), 5);
  tab.response.destroy();
});

test('answers 503 to the live notices when the revision is not valid', async (context) => {
  context.mock.method(console, 'error', () => {});
  const cookie = await signedIn();
  answer = () => ({ body: { revision: 'three' } });
  const response = await fetch(`${base}/api/events`, { headers: { Cookie: cookie } });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: 'The data API could not be used.' });
});

test('refuses what the permissions of the user do not allow, before passing it on', async () => {
  const permissions = {
    sales: 'view',
    orders: 'none',
    inventory: 'view',
    customers: 'view',
    discounts: 'none',
    cash: 'none',
    backups: 'none',
  };
  const cookie = await addSession(database, 'employee', 'id-seller', { permissions });
  const send = (path, body) => fetch(`${base}${path}`, json(body, { Cookie: cookie }));
  for (const changes of [{ sales: [] }, { products: [] }, { history: [] }]) {
    const response = await send('/api/changes', { revision: 0, changes });
    assert.equal(response.status, 403, JSON.stringify(changes));
    assert.equal((await response.json()).code, 'not-allowed');
  }
  assert.equal((await fetch(`${base}/api/backups`, { headers: { Cookie: cookie } })).status, 403);
  assert.equal((await send('/api/backups', {})).status, 403);
  const photo = await fetch(`${base}/api/files`, {
    method: 'POST',
    headers: { 'Content-Type': 'image/png', Cookie: cookie },
    body: 'png',
  });
  assert.equal(photo.status, 403);
  assert.equal(calls.length, 0);
  // Reading the data is still allowed: the other screens need it.
  assert.equal((await fetch(`${base}/api/data`, { headers: { Cookie: cookie } })).status, 200);
});

test('passes on the saves the permissions of the user allow', async () => {
  const cookie = await addSession(database, 'employee', 'id-seller', {
    permissions: { sales: 'edit', inventory: 'view' },
  });
  answer = () => ({ body: { revision: 1 } });
  const body = { revision: 0, changes: { sales: [], products: [], history: [] } };
  const response = await fetch(`${base}/api/changes`, json(body, { Cookie: cookie }));
  assert.equal(response.status, 200);
  assert.equal(calls.length, 1);
});
