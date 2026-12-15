/**
 * Checks that the four copies of the permission rules say the same:
 *
 * - server/permissions.mjs, which the service applies;
 * - src/app/users/permissions.ts, for the screens (its sections and levels; see
 *   server/permissions-copies.test.mjs, which runs with the service's tests);
 * - app/services/permissions.py in ilusia-auth-api and in ilusia-data-api.
 *
 * Usage: node scripts/check-permissions.mjs [auth-api folder] [data-api folder]
 *
 * The folders default to ../ilusia-auth-api and ../ilusia-data-api. It runs each API's rules with
 * Python (`PYTHON`, or `python3`) on the same cases as the service's and lists every answer that
 * differs. It exits with 1 if any does. It reads nothing but those files: no database, no network.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import {
  allPermissions,
  can,
  canSave,
  checkedPermissions,
  permissionsOf,
  SECTIONS,
  WRITERS,
} from '../server/permissions.mjs';

const here = dirname(fileURLToPath(import.meta.url));

/** The rules each API must have; any other rule it has is compared too. */
export const REQUIRED = {
  auth: ['SECTIONS', 'allPermissions', 'checkedPermissions', 'permissionsOf'],
  data: [
    'SECTIONS',
    'WRITERS',
    'allPermissions',
    'checkedPermissions',
    'permissionsOf',
    'can',
    'canSave',
  ],
};

/** The cases every copy answers: every section and level, and the odd values a request may bring. */
export function cases() {
  const sections = Object.keys(SECTIONS);
  const levels = ['none', 'view', 'edit'];
  const odd = ['', 'admin', 'EDIT', null, true, 1, ['edit'], { level: 'edit' }];

  // Permission sets: everything, nothing, only views, and each section alone at each level.
  const sets = [
    allPermissions(),
    Object.fromEntries(sections.map((s) => [s, 'none'])),
    Object.fromEntries(sections.map((s) => [s, 'view'])),
  ];
  for (const section of sections) {
    for (const level of SECTIONS[section]) {
      sets.push({ ...sets[1], [section]: level });
    }
  }

  const values = [
    {},
    ...sets,
    { sales: 'view' },
    { reports: 'edit' },
    { unknown: 'view' },
    ...odd.map((level) => ({ sales: level })),
    null,
    [],
    'edit',
    1,
  ];

  const users = [
    { role: 'admin' },
    { role: 'admin', permissions: sets[1] },
    { role: 'employee' },
    { role: 'employee', permissions: null },
    { role: 'employee', permissions: 'none' },
    { role: 'employee', permissions: { sales: 'banana' } },
    ...sets.map((permissions) => ({ role: 'employee', permissions })),
  ];

  const canCases = [];
  for (const permissions of sets) {
    for (const section of [...sections, 'unknown']) {
      for (const level of [...levels, 'all']) canCases.push([permissions, section, level]);
    }
  }
  canCases.push([{ sales: 'banana' }, 'sales', 'view'], [{}, 'sales', 'none']);

  const change = { save: [], remove: [] };
  const changes = [
    ...[...Object.keys(WRITERS), 'history', 'unknown'].map((name) => ({ [name]: change })),
    { history: change, sales: change, products: change },
    { products: change, categories: change, images: change, purchases: change },
    { expenses: change, cashCuts: change },
    {},
    null,
    [],
    'sales',
  ];
  const canSaveCases = sets.flatMap((permissions) => changes.map((c) => [permissions, c]));

  return {
    values,
    withCurrent: values.flatMap((value) => sets.slice(0, 3).map((current) => [value, current])),
    users,
    can: canCases,
    canSave: canSaveCases,
  };
}

/** What the service answers to the cases, in the shape the Python side prints. */
export function expected(input) {
  const answer = (value) => value ?? null;
  return {
    SECTIONS,
    WRITERS,
    allPermissions: allPermissions(),
    checkedPermissions: input.values.map((v) => answer(checkedPermissions(v))),
    checkedPermissionsWithCurrent: input.withCurrent.map(([v, c]) =>
      answer(checkedPermissions(v, c)),
    ),
    permissionsOf: input.users.map((user) => permissionsOf(user)),
    can: input.can.map(([p, section, level]) => can(p, section, level)),
    canSave: input.canSave.map(([p, changes]) => canSave(p, changes)),
  };
}

/**
 * The differences between what the service answers and what an API answered, as readable lines.
 * `required` are the rules the API must have; a rule it lacks and does not need is skipped.
 */
export function differences(input, want, got, required = []) {
  const found = [];
  for (const [rule, value] of Object.entries(want)) {
    const theirs = got?.[rule];
    if (theirs === null || theirs === undefined) {
      if (required.includes(rule)) found.push(`${rule}: missing`);
      continue;
    }
    if (rule === 'SECTIONS' || rule === 'WRITERS') {
      // The order counts: it is the order of the menu.
      if (!isDeepStrictEqual(Object.entries(theirs), Object.entries(value))) {
        found.push(`${rule}: ${JSON.stringify(theirs)} instead of ${JSON.stringify(value)}`);
      }
      continue;
    }
    if (!Array.isArray(value)) {
      if (!isDeepStrictEqual(theirs, value)) found.push(`${rule}: ${JSON.stringify(theirs)}`);
      continue;
    }
    const asked = {
      checkedPermissions: input.values,
      checkedPermissionsWithCurrent: input.withCurrent,
      permissionsOf: input.users,
      can: input.can,
      canSave: input.canSave,
    }[rule];
    value.forEach((answer, i) => {
      if (!isDeepStrictEqual(theirs[i], answer)) {
        found.push(
          `${rule}(${JSON.stringify(asked[i])}): ${JSON.stringify(theirs[i])} ` +
            `instead of ${JSON.stringify(answer)}`,
        );
      }
    });
  }
  return found;
}

/** Runs the rules in `folder`, an API's checkout, on the cases. */
export function answersOf(folder, input, python = process.env.PYTHON || 'python3') {
  const file = join(folder, 'app', 'services', 'permissions.py');
  if (!existsSync(file)) throw new Error(`${file} does not exist.`);
  const run = spawnSync(python, ['-I', join(here, 'permissions_check.py'), file], {
    input: JSON.stringify(input),
    encoding: 'utf8',
  });
  if (run.error) throw run.error;
  if (run.status !== 0) throw new Error(`${python} failed:\n${run.stderr}`);
  return JSON.parse(run.stdout);
}

/** Checks one API; returns the differences found. */
export function checkApi(kind, folder, python) {
  const input = cases();
  return differences(input, expected(input), answersOf(folder, input, python), REQUIRED[kind]);
}

if (import.meta.main) {
  const [auth = '../ilusia-auth-api', data = '../ilusia-data-api'] = process.argv.slice(2);
  let failed = false;
  for (const [kind, folder] of [
    ['auth', auth],
    ['data', data],
  ]) {
    try {
      const found = checkApi(kind, resolve(folder));
      if (found.length) {
        failed = true;
        console.error(`✗ ${folder}: ${found.length} differences`);
        for (const line of found.slice(0, 20)) console.error(`  ${line}`);
      } else {
        console.log(`✓ ${folder}: the same rules as server/permissions.mjs`);
      }
    } catch (error) {
      failed = true;
      console.error(`✗ ${folder}: ${error.message}`);
    }
  }
  process.exitCode = failed ? 1 : 0;
}
