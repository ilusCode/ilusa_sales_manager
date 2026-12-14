import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BackupsApiUnavailable, createBackupsApi } from './backups-api.mjs';

const BASE = 'http://127.0.0.1:4320';

function recording(answer) {
  const calls = [];
  const api = createBackupsApi(BASE, async (url, options) => {
    calls.push({ url: String(url), options });
    return answer();
  });
  return { api, calls };
}

test('lists the backups', async () => {
  const list = { folder: '/data/backups', failed: false, backups: [] };
  const { api, calls } = recording(() => Response.json(list));
  assert.deepEqual(await api.list(), { status: 200, body: list });
  assert.equal(calls[0].url, `${BASE}/api/backups`);
  assert.equal(calls[0].options.method, undefined);
});

test('asks for a backup, and to restore one, in JSON', async () => {
  const { api, calls } = recording(() => Response.json({ created: true }));
  assert.deepEqual(await api.create(), { status: 200, body: { created: true } });
  await api.restore('2026-12-09T23-50-00-000Z');
  const [create, restore] = calls;
  assert.equal(create.url, `${BASE}/api/backups`);
  assert.equal(create.options.method, 'POST');
  assert.equal(create.options.body, '{}');
  assert.equal(restore.url, `${BASE}/api/restore`);
  assert.equal(restore.options.headers['Content-Type'], 'application/json');
  assert.equal(restore.options.body, '{"id":"2026-12-09T23-50-00-000Z"}');
});

test('passes on its errors', async () => {
  const { api } = recording(() =>
    Response.json({ error: 'The backup does not exist.' }, { status: 400 }),
  );
  assert.deepEqual(await api.restore('nope'), {
    status: 400,
    body: { error: 'The backup does not exist.' },
  });
});

test('says when the backups API cannot be reached or does not answer JSON', async () => {
  const down = createBackupsApi(BASE, async () => {
    throw new TypeError('fetch failed', { cause: new Error('connect ECONNREFUSED') });
  });
  await assert.rejects(down.list(), new BackupsApiUnavailable('connect ECONNREFUSED'));

  const { api } = recording(() => new Response('Bad gateway', { status: 502 }));
  assert.deepEqual(await api.create(), {
    status: 502,
    body: { error: 'The backups API answered 502.' },
  });
});
