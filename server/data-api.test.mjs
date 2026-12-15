import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDataApi, DataApiUnavailable } from './data-api.mjs';

const BASE = 'http://127.0.0.1:4340';

function recording(answer) {
  const calls = [];
  const api = createDataApi(BASE, async (url, options) => {
    calls.push({ url: String(url), options });
    return answer();
  });
  return { api, calls };
}

test('passes a save on with the cookie, and gives back the answer as it came', async () => {
  const { api, calls } = recording(() => new Response('{"revision": 4}', { status: 200 }));
  const answer = await api.forward({
    method: 'POST',
    path: '/api/changes',
    body: '{"revision":3,"changes":{}}',
    cookie: 'ilusia_session=abc',
  });
  assert.deepEqual(answer, { status: 200, text: '{"revision": 4}' });
  const [call] = calls;
  assert.equal(call.url, `${BASE}/api/changes`);
  assert.equal(call.options.method, 'POST');
  assert.equal(call.options.body, '{"revision":3,"changes":{}}');
  assert.deepEqual(call.options.headers, {
    Cookie: 'ilusia_session=abc',
    'Content-Type': 'application/json',
  });
  assert.ok(call.options.signal instanceof AbortSignal);
});

test('reads without a body or a content type', async () => {
  const { api, calls } = recording(
    () => new Response('{"error":"Sign in first."}', { status: 401 }),
  );
  const answer = await api.forward({ method: 'GET', path: '/api/data' });
  assert.deepEqual(answer, { status: 401, text: '{"error":"Sign in first."}' });
  assert.deepEqual(calls[0].options.headers, {});
  assert.equal(calls[0].options.body, undefined);
});

test('says when the data API cannot be reached', async () => {
  const api = createDataApi(BASE, async () => {
    throw new TypeError('fetch failed', { cause: new Error('connect ECONNREFUSED') });
  });
  await assert.rejects(api.forward({ method: 'GET', path: '/api/data' }), (error) => {
    assert.ok(error instanceof DataApiUnavailable);
    assert.equal(error.message, 'connect ECONNREFUSED');
    return true;
  });
});
