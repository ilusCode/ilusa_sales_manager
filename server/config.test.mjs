import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadConfig, readInfisical } from './config.mjs';

const fail = (error) => async () => {
  throw error;
};

async function envFile(text) {
  const file = join(await mkdtemp(join(tmpdir(), 'config-')), 'config.env');
  await writeFile(file, text);
  return file;
}

test('reads the environment it is asked for from Infisical', async () => {
  let args;
  const exec = async (_, a) => {
    args = a;
    return "MONGODB_URI='mongodb://from-infisical'\nBACKUP_FOLDER='/backups'\n";
  };
  const result = await readInfisical('dev', exec);
  assert.deepEqual(result.values, {
    MONGODB_URI: 'mongodb://from-infisical',
    BACKUP_FOLDER: '/backups',
  });
  assert.ok(args.includes('--env=dev'));
});

test('Infisical comes first and the file is not read', async () => {
  const target = {};
  const exec = async () => 'MONGODB_URI=mongodb://from-infisical\n';
  const file = await envFile('MONGODB_URI=mongodb://from-file\nBACKUP_FOLDER=/from-file\n');
  const source = await loadConfig({ env: 'dev', file, exec, target, warn: () => {} });
  assert.equal(source, 'Infisical (dev)');
  assert.deepEqual(target, { MONGODB_URI: 'mongodb://from-infisical' });
});

test('falls back to the file when Infisical fails, and says why', async () => {
  const target = {};
  const warnings = [];
  const exec = fail(Object.assign(new Error('exit 1'), { stderr: 'You must be logged in\nmore' }));
  const file = await envFile('MONGODB_URI=mongodb://from-file\n');
  const source = await loadConfig({
    env: 'dev',
    file,
    exec,
    target,
    warn: (m) => warnings.push(m),
  });
  assert.equal(source, file);
  assert.equal(target.MONGODB_URI, 'mongodb://from-file');
  assert.match(warnings[0], /You must be logged in\.$/);
});

test('explains when the infisical command is missing', async () => {
  const result = await readInfisical(
    'dev',
    fail(Object.assign(new Error('spawn'), { code: 'ENOENT' })),
  );
  assert.equal(result.error, 'no está instalado el comando infisical');
});

test('keeps what is already set and gives null without any source', async () => {
  const target = { MONGODB_URI: 'mongodb://already-set' };
  const exec = async () => 'MONGODB_URI=mongodb://from-infisical\n';
  await loadConfig({ env: 'dev', file: 'missing.env', exec, target, warn: () => {} });
  assert.equal(target.MONGODB_URI, 'mongodb://already-set');

  const none = await loadConfig({
    env: 'dev',
    file: 'missing.env',
    exec: fail(new Error('x')),
    target: {},
    warn: () => {},
  });
  assert.equal(none, null);
});
