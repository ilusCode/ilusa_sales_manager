import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AuthApiUnavailable, createAuthApi } from './auth-api.mjs';

const BASE = 'http://127.0.0.1:4330';

function recording(answer) {
  const calls = [];
  const api = createAuthApi(BASE, async (url, options) => {
    calls.push({ url: String(url), options });
    return answer();
  });
  return { api, calls };
}

test('passes on a sign-in with the device, the protocol and the cookie it sets', async () => {
  const user = { id: 'u1', username: 'ana', name: 'Ana', role: 'admin', active: true };
  const { api, calls } = recording(
    () =>
      new Response(JSON.stringify({ user }), {
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': 'ilusia_session=abc; Path=/; HttpOnly',
        },
      }),
  );
  const answer = await api.forward({
    method: 'POST',
    path: '/api/login',
    body: '{"username":"ana","password":"x"}',
    device: '100.64.0.5',
    secure: true,
  });
  assert.deepEqual(answer, {
    status: 200,
    body: { user },
    setCookie: 'ilusia_session=abc; Path=/; HttpOnly',
    retryAfter: undefined,
  });
  const [call] = calls;
  assert.equal(call.url, `${BASE}/api/login`);
  assert.equal(call.options.method, 'POST');
  assert.equal(call.options.body, '{"username":"ana","password":"x"}');
  assert.deepEqual(call.options.headers, {
    'X-Forwarded-For': '100.64.0.5',
    'X-Forwarded-Proto': 'https',
    'Content-Type': 'application/json',
  });
});

test('passes the session cookie, and says when the page uses plain HTTP', async () => {
  const { api, calls } = recording(() => Response.json({ users: [] }));
  await api.forward({
    method: 'GET',
    path: '/api/users',
    cookie: 'ilusia_session=abc',
    device: '127.0.0.1',
    secure: false,
  });
  const [call] = calls;
  assert.equal(call.options.body, undefined);
  assert.equal(call.options.headers.Cookie, 'ilusia_session=abc');
  assert.equal(call.options.headers['X-Forwarded-Proto'], 'http');
  assert.equal(call.options.headers['Content-Type'], undefined);
});

test('passes on its errors and how long to wait', async () => {
  const { api } = recording(
    () =>
      new Response(JSON.stringify({ error: 'Too many attempts.' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json', 'Retry-After': '900' },
      }),
  );
  const answer = await api.forward({ method: 'POST', path: '/api/login', body: '{}' });
  assert.equal(answer.status, 429);
  assert.equal(answer.retryAfter, '900');
  assert.deepEqual(answer.body, { error: 'Too many attempts.' });

  const { api: broken } = recording(() => new Response('<html>', { status: 502 }));
  const odd = await broken.forward({ method: 'GET', path: '/api/session' });
  assert.deepEqual(odd.body, { error: 'The sign-in API answered 502.' });
});

test('says when it cannot be reached', async () => {
  const api = createAuthApi(BASE, async () => {
    throw new TypeError('fetch failed', { cause: new Error('connect ECONNREFUSED') });
  });
  await assert.rejects(
    api.forward({ method: 'GET', path: '/api/session' }),
    (error) => error instanceof AuthApiUnavailable && error.message === 'connect ECONNREFUSED',
  );
});
