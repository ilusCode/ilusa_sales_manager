import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createLimiter,
  createSignInLimits,
  deviceOf,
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

test('attempts sent at once are counted before the password is checked', () => {
  const limits = createSignInLimits(() => 0);
  const allowed = Array.from({ length: 50 }, () => limits.attempt('10.0.0.2', 'ana'));
  assert.equal(allowed.filter((wait) => wait === 0).length, 5);
});

test('someone else failing does not lock a user out of their own device', () => {
  let time = 0;
  const limits = createSignInLimits(() => time);
  for (let i = 0; i < 5; i++) limits.attempt('10.0.0.9', 'ana');
  assert.ok(limits.attempt('10.0.0.9', 'ana') > 0);
  assert.equal(limits.attempt('10.0.0.2', 'ana'), 0);
  limits.succeeded('10.0.0.2', 'ana');
  // Many devices together still meet a limit per user.
  for (let i = 0; i < 60; i++) limits.attempt(`10.0.1.${i}`, 'luis');
  assert.ok(limits.attempt('10.0.0.3', 'luis') > 0);
});

test('one device cannot try a password on every user', () => {
  const limits = createSignInLimits(() => 0);
  for (let i = 0; i < 20; i++) assert.equal(limits.attempt('10.0.0.9', `user${i}`), 0);
  assert.ok(limits.attempt('10.0.0.9', 'ana') > 0);
});

test('signing in right takes back that attempt from the device', () => {
  const limits = createSignInLimits(() => 0);
  for (let i = 0; i < 30; i++) {
    assert.equal(limits.attempt('10.0.0.2', 'ana'), 0);
    limits.succeeded('10.0.0.2', 'ana');
  }
});

test('forgets names with no recent failures', () => {
  let time = 0;
  const limiter = createLimiter({ now: () => time });
  for (let i = 0; i < 100; i++) limiter.failed(`user${i}`);
  time += 16 * 60 * 1000;
  for (let i = 0; i < 100; i++) limiter.wait(`user${i}`);
  assert.equal(limiter.size, 0);
});

test('the device is the address that reached this computer, or the one its proxy adds', () => {
  const request = (remoteAddress, forwarded) => ({
    socket: { remoteAddress },
    headers: forwarded ? { 'x-forwarded-for': forwarded } : {},
  });
  assert.equal(deviceOf(request('127.0.0.1', '100.64.0.5')), '100.64.0.5');
  assert.equal(deviceOf(request('127.0.0.1', '1.2.3.4, 100.64.0.5')), '100.64.0.5');
  assert.equal(deviceOf(request('::1')), '::1');
  assert.equal(deviceOf(request('192.168.1.20', '100.64.0.5')), '192.168.1.20');
});
