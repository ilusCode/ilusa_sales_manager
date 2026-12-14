/**
 * The pieces of signing in: password hashes, session tokens, the cookie that carries them, and a
 * limit on failed attempts.
 */
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);

export const COOKIE = 'ilusia_session';
export const SESSION_DAYS = 30;
export const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
export const MIN_PASSWORD = 8;
const MAX_PASSWORD = 200;
/** scrypt cost: about 50 ms per attempt, which slows down guessing. */
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH = 32;

/** Whether a password is long enough to be accepted. */
export function validPassword(password) {
  return (
    typeof password === 'string' &&
    password.length >= MIN_PASSWORD &&
    password.length <= MAX_PASSWORD
  );
}

/** `scrypt$32768$8$1$<salt>$<hash>`, in base64url. The password itself is never kept. */
export async function hashPassword(password) {
  if (!validPassword(password)) {
    throw new Error(
      `The password must have between ${MIN_PASSWORD} and ${MAX_PASSWORD} characters.`,
    );
  }
  const salt = randomBytes(16);
  const hash = await derive(password, salt, KEY_LENGTH, COST);
  return [
    'scrypt',
    COST.N,
    COST.r,
    COST.p,
    salt.toString('base64url'),
    hash.toString('base64url'),
  ].join('$');
}

/** Whether it is the password of that hash, taking the same time whatever it is. */
export async function verifyPassword(password, stored) {
  const [kind, N, r, p, salt, hash] = String(stored).split('$');
  if (kind !== 'scrypt' || !salt || !hash || typeof password !== 'string') return false;
  const expected = Buffer.from(hash, 'base64url');
  const cost = { N: Number(N), r: Number(r), p: Number(p), maxmem: COST.maxmem };
  const actual = await derive(
    password.slice(0, MAX_PASSWORD + 1),
    Buffer.from(salt, 'base64url'),
    expected.length,
    cost,
  );
  return timingSafeEqual(actual, expected);
}

/** A hash no password matches, to take the same time when the user does not exist. */
export const NO_PASSWORD = `scrypt$${COST.N}$${COST.r}$${COST.p}$${Buffer.alloc(16).toString('base64url')}$${Buffer.alloc(KEY_LENGTH).toString('base64url')}`;

/** A new session token: random, and only its hash is stored. */
export function newToken() {
  return randomBytes(32).toString('base64url');
}

/** What is stored of a token, so a copy of the database cannot be used to sign in. */
export function tokenHash(token) {
  return createHash('sha256').update(String(token)).digest('base64url');
}

/**
 * The `Set-Cookie` header to sign in, or with no token, to sign out. `secure` only lets it travel
 * over HTTPS, as on the server; on this computer the app is served over plain HTTP.
 */
export function sessionCookie(token, { secure = true } = {}) {
  const age = token ? SESSION_MS / 1000 : 0;
  return [
    `${COOKIE}=${token ?? ''}`,
    'Path=/',
    `Max-Age=${age}`,
    'HttpOnly',
    ...(secure ? ['Secure'] : []),
    'SameSite=Strict',
  ].join('; ');
}

/** The session token in a request's cookies, if any. */
export function readCookie(header) {
  for (const part of String(header ?? '').split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === COOKIE) return value.join('=') || undefined;
  }
  return undefined;
}

/**
 * Counts the failed attempts of each key, such as a user name: after `max` within `windowMs`, it
 * must wait until the oldest one is that old. Keys with no recent attempts are forgotten, so made-up
 * names do not fill the memory.
 */
export function createLimiter({ max = 5, windowMs = 15 * 60 * 1000, now = () => Date.now() } = {}) {
  const failures = new Map();
  const recent = (key) => (failures.get(key) ?? []).filter((time) => time > now() - windowMs);
  function sweep() {
    for (const key of failures.keys()) if (!recent(key).length) failures.delete(key);
  }
  return {
    /** Milliseconds to wait before trying again, or 0. */
    wait(key) {
      const times = recent(key);
      if (!times.length) failures.delete(key);
      return times.length < max ? 0 : times[0] + windowMs - now();
    },
    failed(key) {
      if (failures.size >= 10_000) sweep();
      failures.set(key, [...recent(key), now()].slice(-max));
    },
    succeeded(key) {
      failures.delete(key);
    },
    /** Takes back the last attempt counted, which turned out right. */
    undo(key) {
      const times = recent(key).slice(0, -1);
      if (times.length) failures.set(key, times);
      else failures.delete(key);
    },
    /** How many keys it remembers, for the tests. */
    get size() {
      return failures.size;
    },
  };
}

/**
 * The limits on signing in. Each attempt counts as failed before the password is checked, so many
 * attempts sent at once cannot slip in before the first one fails. The limits:
 *
 * - 5 per user name from one device: guessing someone's password.
 * - 20 from one device, whatever the user names: trying one password on every user.
 * - 50 per user name from all devices together: guessing from several devices.
 *
 * Someone else's wrong attempts only lock a user out from their own device, until the third limit.
 */
export function createSignInLimits(now) {
  const byDeviceAndUser = createLimiter({ max: 5, now });
  const byDevice = createLimiter({ max: 20, now });
  const byUser = createLimiter({ max: 50, now });
  const keys = (device, username) => {
    const user = String(username ?? '')
      .trim()
      .toLowerCase()
      .slice(0, 64);
    return [
      [byDeviceAndUser, `${device} ${user}`],
      [byDevice, device],
      [byUser, user],
    ];
  };
  return {
    /** Milliseconds to wait, or 0 after counting this attempt as failed until it succeeds. */
    attempt(device, username) {
      const all = keys(device, username);
      const wait = Math.max(...all.map(([limiter, key]) => limiter.wait(key)));
      if (wait > 0) return wait;
      for (const [limiter, key] of all) limiter.failed(key);
      return 0;
    },
    /**
     * The right password: forgets this user's failures, and takes back this attempt from the
     * device's, whose earlier failures stay, so a valid account cannot be used to start over.
     */
    succeeded(device, username) {
      const [[deviceAndUser, first], [byDevice, second], [user, third]] = keys(device, username);
      deviceAndUser.succeeded(first);
      byDevice.undo(second);
      user.succeeded(third);
    },
  };
}

/**
 * Which device a request comes from. The service only listens on this computer, so a request
 * from it either is the device itself or comes through `tailscale serve` or `ng serve`, which add
 * the device's address last in `X-Forwarded-For`. That header is only believed from this computer.
 */
export function deviceOf(request) {
  const address = request.socket?.remoteAddress ?? '';
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address);
  const forwarded = String(request.headers?.['x-forwarded-for'] ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .at(-1);
  return local && forwarded ? forwarded : address;
}
