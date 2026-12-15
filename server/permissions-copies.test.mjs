// The permission rules are written in four places; these tests check that they say the same.
// The two Python copies are checked by scripts/check-permissions.mjs, in CI (permissions.yml).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  answersOf,
  cases,
  checkApi,
  differences,
  expected,
  REQUIRED,
} from '../scripts/check-permissions.mjs';
import * as screens from '../src/app/users/permissions.ts';
import * as service from './permissions.mjs';

test('the screens have the same sections, in the same order, with the same levels', () => {
  const ofScreens = Object.entries(screens.SECTIONS).map(([s, { levels }]) => [s, levels]);
  assert.deepEqual(ofScreens, Object.entries(service.SECTIONS));
  assert.deepEqual(screens.allPermissions(), service.allPermissions());
});

test('the screens and the service agree on what each level allows', () => {
  for (const [permissions, section, level] of cases().can) {
    if (!Object.hasOwn(service.SECTIONS, section)) continue;
    if (!['none', 'view', 'edit'].includes(level)) continue;
    assert.equal(
      screens.can(permissions, section, level),
      service.can(permissions, section, level),
      `${section} ${level} with ${JSON.stringify(permissions)}`,
    );
  }
});

test('the check finds the answers that differ and the rules that are missing', () => {
  const input = cases();
  const want = expected(input);
  assert.deepEqual(differences(input, want, want, REQUIRED.data), []);

  const reordered = {
    ...want,
    SECTIONS: Object.fromEntries(Object.entries(want.SECTIONS).reverse()),
  };
  assert.equal(differences(input, want, reordered).length, 1);

  const wrong = { ...want, can: want.can.map((answer, i) => (i === 0 ? !answer : answer)) };
  const [line] = differences(input, want, wrong);
  assert.match(line, /^can\(/);

  const partial = { SECTIONS: want.SECTIONS, WRITERS: null };
  assert.deepEqual(differences(input, want, partial, ['SECTIONS']), []);
  assert.ok(differences(input, want, partial, REQUIRED.data).includes('WRITERS: missing'));
});

const python = process.env.PYTHON || 'python3';
const hasPython = !spawnSync(python, ['--version']).error;

test('an API whose rules differ is reported', { skip: !hasPython && 'no Python' }, () => {
  const folder = mkdtempSync(join(tmpdir(), 'ilusia-permissions-'));
  try {
    assert.throws(() => answersOf(folder, cases(), python), /does not exist/);
    mkdirSync(join(folder, 'app', 'services'), { recursive: true });
    writeFileSync(
      join(folder, 'app', 'services', 'permissions.py'),
      'SECTIONS = {"sales": ("none", "edit")}\n' +
        'def all_permissions():\n    return {"sales": "edit"}\n',
    );
    const found = checkApi('auth', folder, python);
    assert.ok(found.some((line) => line.startsWith('SECTIONS:')));
    assert.ok(found.includes('permissionsOf: missing'));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
