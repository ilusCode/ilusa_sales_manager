import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createLimiter,
  hashPassword,
  NO_PASSWORD,
  readCookie,
  sessionCookie,
  tokenHash,
  newToken,
  verifyPassword,
} from './auth.mjs';

test('checks a password against its hash, which never contains it', async () => {
  const hash = await hashPassword('una clave larga');
  assert.match(hash, /^scrypt\$32768\$8\$1\$[\w-]+\$[\w-]+$/);
  assert.ok(!hash.includes('una clave larga'));
  assert.equal(await verifyPassword('una clave larga', hash), true);
  assert.equal(await verifyPassword('otra clave', hash), false);
  assert.equal(await verifyPassword(undefined, hash), false);
  assert.equal(await verifyPassword('una clave larga', 'nonsense'), false);
  assert.equal(await verifyPassword('', NO_PASSWORD), false);
  await assert.rejects(hashPassword('corta'));
});

test('two hashes of the same password are different', async () => {
  assert.notEqual(await hashPassword('la misma clave'), await hashPassword('la misma clave'));
});

test('session tokens are random, and only their hash is stored', () => {
  const token = newToken();
  assert.notEqual(token, newToken());
  assert.ok(token.length >= 40);
  assert.equal(tokenHash(token), tokenHash(token));
  assert.notEqual(tokenHash(token), token);
});

test('the cookie is only for this site and not for scripts', () => {
  assert.equal(
    sessionCookie('abc'),
    'ilusia_session=abc; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict',
  );
  assert.equal(
    sessionCookie(undefined, { secure: false }),
    'ilusia_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict',
  );
  assert.equal(readCookie('a=1; ilusia_session=x=y; b=2'), 'x=y');
  assert.equal(readCookie('ilusia_session='), undefined);
  assert.equal(readCookie(undefined), undefined);
});

test('after five failures it makes the user wait', () => {
  let time = 0;
  const limiter = createLimiter({ now: () => time });
  for (let i = 0; i < 5; i++) {
    assert.equal(limiter.wait('ana'), 0);
    limiter.failed('ana');
    time += 1000;
  }
  assert.ok(limiter.wait('ana') > 0);
  assert.equal(limiter.wait('luis'), 0);
  time += 15 * 60 * 1000;
  assert.equal(limiter.wait('ana'), 0);
  limiter.failed('ana');
  limiter.succeeded('ana');
  assert.equal(limiter.wait('ana'), 0);
});
