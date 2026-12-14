import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFilesApi, FilesApiUnavailable } from './files-api.mjs';

const BASE = 'http://127.0.0.1:4310';

test('forwards an upload with its type and gives back the answer', async () => {
  const calls = [];
  const api = createFilesApi(BASE, async (url, options) => {
    calls.push({ url: String(url), options });
    return Response.json({ id: 'abc' }, { status: 201 });
  });
  const data = Buffer.from('image');
  assert.deepEqual(await api.upload('image/png', data), { status: 201, body: { id: 'abc' } });
  const [{ url, options }] = calls;
  assert.equal(url, `${BASE}/api/files`);
  assert.equal(options.method, 'POST');
  assert.equal(options.headers['Content-Type'], 'image/png');
  assert.equal(options.body, data);
});

test('reads a photo, and passes on what it says when there is none', async () => {
  const api = createFilesApi(BASE, async (url) => {
    if (String(url).endsWith('/known')) {
      return new Response('bytes', { headers: { 'Content-Type': 'image/webp' } });
    }
    return Response.json({ error: 'Not found.' }, { status: 404 });
  });
  const photo = await api.read('known');
  assert.equal(photo.status, 200);
  assert.equal(photo.type, 'image/webp');
  assert.equal(photo.data.toString(), 'bytes');
  assert.deepEqual(await api.read('missing'), { status: 404, body: { error: 'Not found.' } });
});

test('keeps the id inside its route', async () => {
  const urls = [];
  const api = createFilesApi(BASE, async (url) => {
    urls.push(String(url));
    return Response.json({ error: 'Not found.' }, { status: 404 });
  });
  await api.read('../backups');
  assert.deepEqual(urls, [`${BASE}/api/files/..%2Fbackups`]);
});

test('says when the files API cannot be reached or does not answer JSON', async () => {
  const down = createFilesApi(BASE, async () => {
    throw new TypeError('fetch failed', { cause: new Error('connect ECONNREFUSED') });
  });
  await assert.rejects(down.read('x'), new FilesApiUnavailable('connect ECONNREFUSED'));

  const broken = createFilesApi(BASE, async () => new Response('Bad gateway', { status: 502 }));
  assert.deepEqual(await broken.upload('image/png', Buffer.from('x')), {
    status: 502,
    body: { error: 'The files API answered 502.' },
  });
});
