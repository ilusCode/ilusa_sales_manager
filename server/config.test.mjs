import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadConfig, machineLogin, projectId, readInfisical, reason } from './config.mjs';

const KEYS = { 'client-id': 'id', 'client-secret': 'secret', domain: 'https://secrets.test' };

/**
 * A stand-in for running commands: the Keychain holds `keys`, the machine login gives `token` (or
 * fails), and `export` answers with `withToken` or `withSession` (an Error to fail). Records calls.
 */
function fakeExec({ keys = {}, token = 'tok', withToken, withSession } = {}) {
  const calls = [];
  const exec = async (command, args, extraEnv = {}) => {
    calls.push({ command, args, extraEnv });
    if (command === 'security') {
      const value = keys[args[args.indexOf('-a') + 1]];
      if (value === undefined) throw new Error('not found');
      return `${value}\n`;
    }
    if (args[0] === 'login') {
      if (token instanceof Error) throw token;
      return `${token}\n`;
    }
    const answer = extraEnv.INFISICAL_UNIVERSAL_AUTH_ACCESS_TOKEN ? withToken : withSession;
    if (answer instanceof Error || answer === undefined) throw answer ?? new Error('no answer');
    return answer;
  };
  return { exec, calls };
}

const failure = (stderr) => Object.assign(new Error('exit 1'), { stderr });

async function tempFile(name, text) {
  const file = join(await mkdtemp(join(tmpdir(), 'config-')), name);
  await writeFile(file, text);
  return file;
}

const options = async (extra) => ({
  env: 'dev',
  file: 'missing.env',
  projectFile: await tempFile('.infisical.yaml', 'secrets-management:\n  project-id: p-1\n'),
  target: {},
  warn: () => {},
  ...extra,
});

test('reads the environment it is asked for with the session', async () => {
  const { exec, calls } = fakeExec({
    withSession: "MONGODB_URI='mongodb://from-infisical'\nBACKUP_FOLDER='/backups'\n",
  });
  const result = await readInfisical('dev', exec);
  assert.deepEqual(result.values, {
    MONGODB_URI: 'mongodb://from-infisical',
    BACKUP_FOLDER: '/backups',
  });
  assert.ok(calls[0].args.includes('--env=dev'));
});

test('the app key comes first, with its server and project, keys outside the arguments', async () => {
  const { exec, calls } = fakeExec({ keys: KEYS, withToken: 'MONGODB_URI=mongodb://app\n' });
  const opts = await options({ exec });
  assert.equal(await loadConfig(opts), 'Infisical (dev, llave de la app)');
  assert.deepEqual(opts.target, { MONGODB_URI: 'mongodb://app' });

  const login = calls.find((c) => c.args[0] === 'login');
  assert.equal(login.extraEnv.INFISICAL_DOMAIN, KEYS.domain);
  assert.ok(!login.args.join(' ').includes('secret'));
  const read = calls.find((c) => c.args[0] === 'export');
  assert.ok(read.args.includes('--projectId=p-1'));
  assert.equal(read.extraEnv.INFISICAL_UNIVERSAL_AUTH_ACCESS_TOKEN, 'tok');
});

test('never signs in to the cloud when the server is not in the Keychain', async () => {
  const { exec, calls } = fakeExec({ keys: { 'client-id': 'id', 'client-secret': 'secret' } });
  assert.match((await machineLogin(exec)).error, /domain/);
  assert.ok(!calls.some((c) => c.args[0] === 'login'));
});

test('without the app key it uses the session, quietly', async () => {
  const warnings = [];
  const { exec } = fakeExec({ withSession: 'MONGODB_URI=mongodb://session\n' });
  const opts = await options({ exec, warn: (m) => warnings.push(m) });
  assert.equal(await loadConfig(opts), 'Infisical (dev, tu sesión)');
  assert.equal(opts.target.MONGODB_URI, 'mongodb://session');
  assert.deepEqual(warnings, []);
});

test('when the app key fails it says why and uses the session', async () => {
  const warnings = [];
  const { exec } = fakeExec({
    keys: KEYS,
    token: failure('invalid client secret\nmore'),
    withSession: 'MONGODB_URI=mongodb://session\n',
  });
  const opts = await options({ exec, warn: (m) => warnings.push(m) });
  assert.equal(await loadConfig(opts), 'Infisical (dev, tu sesión)');
  assert.match(warnings[0], /llave de la app: invalid client secret\.$/);
});

test('falls back to the file when Infisical fails, and says why', async () => {
  const warnings = [];
  const { exec } = fakeExec({ withSession: failure('You must be logged in\nmore') });
  const file = await tempFile('config.env', 'MONGODB_URI=mongodb://from-file\n');
  const opts = await options({ exec, file, warn: (m) => warnings.push(m) });
  assert.equal(await loadConfig(opts), file);
  assert.equal(opts.target.MONGODB_URI, 'mongodb://from-file');
  assert.match(warnings[0], /You must be logged in\.$/);
});

test('explains when the infisical command is missing', async () => {
  const exec = async () => {
    throw Object.assign(new Error('spawn'), { code: 'ENOENT' });
  };
  assert.equal((await readInfisical('dev', exec)).error, 'no está instalado el comando infisical');
});

test('keeps what is already set and gives null without any source', async () => {
  const { exec } = fakeExec({ withSession: 'MONGODB_URI=mongodb://from-infisical\n' });
  const opts = await options({ exec, target: { MONGODB_URI: 'mongodb://already-set' } });
  await loadConfig(opts);
  assert.equal(opts.target.MONGODB_URI, 'mongodb://already-set');

  const none = await options({ exec: fakeExec({ withSession: failure('down') }).exec });
  assert.equal(await loadConfig(none), null);
});

test('reads the project ID from .infisical.yaml', async () => {
  const file = await tempFile(
    '.infisical.yaml',
    'version: 1\nsecrets-management:\n  project-id: abc-123\n',
  );
  assert.equal(await projectId(file), 'abc-123');
  assert.equal(await projectId('missing.yaml'), null);
});

test('gives the server message as the reason, without a final period', () => {
  const stderr =
    'Request: GET https://secrets.test/api\nResponse Code: 403\nMessage: Not a member.\n';
  assert.equal(reason(failure(stderr)), 'Not a member');
  assert.equal(reason(failure('unable to authenticate.\nmore')), 'unable to authenticate');
});

/** A stand-in for Infisical's API: answers the login and the secrets, and records the calls. */
function fakeApi({ loginStatus = 200, secrets = [] } = {}) {
  const calls = [];
  const request = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const answer = (status, body) => ({ ok: status < 400, status, json: async () => body });
    if (String(url).endsWith('/universal-auth/login')) {
      return answer(loginStatus, { accessToken: 'tok' });
    }
    return answer(200, { secrets });
  };
  return { request, calls };
}

test('on the server, the key in the environment reads Infisical through its API first', async () => {
  const { request, calls } = fakeApi({
    secrets: [{ secretKey: 'MONGODB_URI', secretValue: 'mongodb://server' }],
  });
  const target = {
    INFISICAL_CLIENT_ID: 'id',
    INFISICAL_CLIENT_SECRET: 'secret',
    INFISICAL_DOMAIN: 'http://127.0.0.1:8080/',
    BACKUP_FOLDER: '/data/backups',
  };
  const opts = await options({ target, request, exec: fakeExec().exec });
  assert.equal(await loadConfig(opts), 'Infisical (dev, llave del servidor)');
  assert.equal(target.MONGODB_URI, 'mongodb://server');
  // What was already set stays, and the key is not left around.
  assert.equal(target.BACKUP_FOLDER, '/data/backups');
  assert.equal(target.INFISICAL_CLIENT_SECRET, undefined);
  assert.equal(calls[0].url, 'http://127.0.0.1:8080/api/v1/auth/universal-auth/login');
  assert.deepEqual(JSON.parse(calls[0].init.body), { clientId: 'id', clientSecret: 'secret' });
  const read = new URL(calls[1].url);
  assert.equal(read.pathname, '/api/v4/secrets');
  assert.deepEqual(
    [read.searchParams.get('projectId'), read.searchParams.get('environment')],
    ['p-1', 'dev'],
  );
  assert.equal(calls[1].init.headers.Authorization, 'Bearer tok');
});

test('on the server, it says why Infisical failed, and never goes to the cloud', async () => {
  const warnings = [];
  const { request, calls } = fakeApi({ loginStatus: 401 });
  const keys = { INFISICAL_CLIENT_ID: 'id', INFISICAL_CLIENT_SECRET: 'secret' };
  const exec = fakeExec().exec;
  let opts = await options({ target: { ...keys }, request, exec, warn: (w) => warnings.push(w) });
  assert.equal(await loadConfig(opts), null);
  assert.equal(calls.length, 0);
  assert.match(warnings[0], /falta INFISICAL_DOMAIN/);

  const target = { ...keys, INFISICAL_DOMAIN: 'http://127.0.0.1:8080' };
  opts = await options({ target, request, exec, warn: (w) => warnings.push(w) });
  assert.equal(await loadConfig(opts), null);
  assert.ok(warnings.some((w) => w.includes('respondió 401 al entrar')));
});
