import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  allPermissions,
  can,
  canSave,
  checkedPermissions,
  noPermissions,
  permissionsOf,
  SECTIONS,
} from './permissions.mjs';

const only = (permissions) => ({ ...noneAtAll(), ...permissions });
const noneAtAll = () => Object.fromEntries(Object.keys(SECTIONS).map((s) => [s, 'none']));

test('administrators and users from before may do everything', () => {
  const all = allPermissions();
  assert.equal(all.sales, 'edit');
  assert.equal(all.reports, 'view');
  assert.equal(all.backups, 'edit');
  assert.deepEqual(permissionsOf({ role: 'admin', permissions: noneAtAll() }), all);
  assert.deepEqual(permissionsOf({ role: 'employee' }), all);
  assert.deepEqual(permissionsOf({ role: 'employee', permissions: null }), all);
});

test('permissions that are not valid give nothing', () => {
  assert.deepEqual(noPermissions(), noneAtAll());
  for (const saved of ['nada', [], { sales: 'banana' }, { sales: null }, { users: 'edit' }]) {
    const permissions = permissionsOf({ role: 'employee', permissions: saved });
    assert.deepEqual(permissions, noneAtAll(), JSON.stringify(saved));
    assert.equal(canSave(permissions, { sales: { save: [], remove: [] } }), false);
  }
});

test('employees may do what was saved for them', () => {
  const saved = only({ sales: 'view' });
  assert.deepEqual(permissionsOf({ role: 'employee', permissions: saved }), saved);
});

test('keeps only known sections and levels, and fills in the rest', () => {
  assert.deepEqual(checkedPermissions({ sales: 'view' }), { ...allPermissions(), sales: 'view' });
  const current = only({ cash: 'view' });
  assert.deepEqual(checkedPermissions({ sales: 'edit' }, current), { ...current, sales: 'edit' });
  assert.equal(checkedPermissions({ reports: 'edit' }), undefined);
  assert.equal(checkedPermissions({ sales: 'all' }), undefined);
  assert.equal(checkedPermissions({ users: 'edit' }), undefined);
  assert.equal(checkedPermissions(JSON.parse('{"__proto__":"edit"}')), undefined);
  for (const value of [null, [], 'edit', 3]) assert.equal(checkedPermissions(value), undefined);
});

test('a level includes the ones below it', () => {
  const permissions = only({ sales: 'view', cash: 'edit' });
  assert.equal(can(permissions, 'sales', 'view'), true);
  assert.equal(can(permissions, 'sales', 'edit'), false);
  assert.equal(can(permissions, 'cash', 'view'), true);
  assert.equal(can(permissions, 'orders', 'view'), false);
  assert.equal(can(permissions, 'reports', 'edit'), false);
  assert.equal(can(permissions, 'nothing', 'view'), false);
  assert.equal(can(undefined, 'sales', 'view'), false);
});

test('a save may change only what the sections of the user change', () => {
  const seller = only({ sales: 'edit', inventory: 'view' });
  assert.equal(canSave(seller, { sales: [], products: [], history: [] }), true);
  assert.equal(canSave(seller, { categories: [] }), false);
  assert.equal(canSave(seller, { expenses: [] }), false);
  assert.equal(canSave(only({ sales: 'view' }), { history: [] }), false);
  assert.equal(canSave(only({ cash: 'edit' }), { cashCuts: [], history: [] }), true);
  // What is not valid is left for the save's own checks.
  assert.equal(canSave(noneAtAll(), { unknown: [] }), true);
  assert.equal(canSave(noneAtAll(), undefined), true);
});
