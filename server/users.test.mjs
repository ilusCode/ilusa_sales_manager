import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SESSION_MS } from './auth.mjs';
import {
  createUsers,
  leavesNoAdmin,
  normalizeUsername,
  stampHistory,
  UserError,
} from './users.mjs';

/** Enough of a MongoDB collection for the users: equality, `$ne` and `$in`. */
function memoryCollection(unique) {
  const docs = [];
  const matches = (doc, filter) =>
    Object.entries(filter).every(([key, wanted]) => {
      if (wanted && typeof wanted === 'object' && !(wanted instanceof Date)) {
        if ('$ne' in wanted) return doc[key] !== wanted.$ne;
        if ('$in' in wanted) return wanted.$in.includes(doc[key]);
      }
      return doc[key] === wanted;
    });
  const cursor = (found) => ({
    sort: ({ name }) => cursor([...found].sort((a, b) => a.name.localeCompare(b.name) * name)),
    toArray: async () => found.map((d) => ({ ...d })),
  });
  return {
    docs,
    createIndex: async () => {},
    countDocuments: async (filter) => docs.filter((d) => matches(d, filter)).length,
    find: (filter = {}) => cursor(docs.filter((d) => matches(d, filter))),
    findOne: async (filter) => {
      const doc = docs.find((d) => matches(d, filter));
      return doc ? { ...doc } : null;
    },
    insertOne: async (doc) => {
      if (unique && docs.some((d) => d[unique] === doc[unique])) {
        throw Object.assign(new Error('duplicate key'), { code: 11000 });
      }
      docs.push({ ...doc });
    },
    updateOne: async (filter, { $set }) => {
      const doc = docs.find((d) => matches(d, filter));
      if (doc) Object.assign(doc, $set);
    },
    deleteOne: async (filter) => {
      const index = docs.findIndex((d) => matches(d, filter));
      if (index >= 0) docs.splice(index, 1);
    },
    deleteMany: async (filter) => {
      for (let i = docs.length - 1; i >= 0; i--) if (matches(docs[i], filter)) docs.splice(i, 1);
    },
  };
}

function setup() {
  let time = new Date('2026-12-14T12:00:00Z');
  const collections = { users: memoryCollection('username'), sessions: memoryCollection() };
  const users = createUsers(
    (name) => collections[name],
    () => time,
  );
  return { users, collections, later: (ms) => (time = new Date(time.getTime() + ms)) };
}

const ADMIN = { username: ' Ana ', name: 'Ana López', role: 'admin', password: 'clave de ana' };
const EMPLOYEE = { username: 'luis', name: 'Luis', role: 'employee', password: 'clave de luis' };

test('creates users without ever keeping their password', async () => {
  const { users, collections } = setup();
  assert.equal(await users.exist(), false);
  const ana = await users.create(ADMIN);
  assert.deepEqual(Object.keys(ana).sort(), [
    'active',
    'id',
    'name',
    'permissions',
    'role',
    'username',
  ]);
  assert.equal(ana.username, 'ana');
  assert.equal(await users.exist(), true);
  const [stored] = collections.users.docs;
  assert.ok(stored.passwordHash.startsWith('scrypt$'));
  assert.ok(!JSON.stringify(stored).includes('clave de ana'));
  assert.deepEqual(
    (await users.list()).map((u) => u.username),
    ['ana'],
  );
});

test('refuses users that are not valid', async () => {
  const { users } = setup();
  await users.create(ADMIN);
  const code = async (data) => {
    try {
      await users.create({ ...EMPLOYEE, ...data });
      return 'created';
    } catch (error) {
      assert.ok(error instanceof UserError);
      return error.code;
    }
  };
  assert.equal(await code({ username: 'ANA' }), 'taken');
  assert.equal(await code({ username: 'a b' }), 'invalid-username');
  assert.equal(await code({ username: 'lu' }), 'invalid-username');
  assert.equal(await code({ name: '  ' }), 'invalid-name');
  assert.equal(await code({ role: 'owner' }), 'invalid-role');
  assert.equal(await code({ password: 'corta' }), 'invalid-password');
  assert.equal(await code({ permissions: { sales: 'all' } }), 'invalid-permissions');
  assert.equal(await code({ permissions: ['edit'] }), 'invalid-permissions');
  assert.equal(await code({}), 'created');
});

test('keeps what each employee may do, and lets them keep their session', async () => {
  const { users, collections } = setup();
  const ana = await users.create(ADMIN);
  const luis = await users.create({ ...EMPLOYEE, permissions: { cash: 'none' } });
  assert.equal(luis.permissions.cash, 'none');
  assert.equal(luis.permissions.sales, 'edit');
  const token = await users.signIn(luis.id);
  const changed = await users.update(luis.id, { permissions: { sales: 'view' } }, ana);
  assert.equal(changed.permissions.sales, 'view');
  assert.equal(changed.permissions.cash, 'none', 'sections left out keep their level');
  assert.equal((await users.session(token))?.permissions.sales, 'view');
  const stored = collections.users.docs.find((u) => u._id === luis.id);
  assert.equal(stored.permissions.sales, 'view');
  await assert.rejects(users.update(luis.id, { permissions: { cash: 'mucho' } }, ana), {
    code: 'invalid-permissions',
  });
  // An administrator may do everything, whatever was saved.
  const promoted = await users.update(luis.id, { role: 'admin' }, ana);
  assert.equal(promoted.permissions.sales, 'edit');
});

test('signs in only with the right password, and only active users', async () => {
  const { users } = setup();
  const ana = await users.create(ADMIN);
  const luis = await users.create(EMPLOYEE);
  assert.equal((await users.check('ANA', 'clave de ana'))?.id, ana.id);
  assert.equal(await users.check('ana', 'clave de luis'), null);
  assert.equal(await users.check('nadie', 'clave de ana'), null);
  await users.update(luis.id, { active: false }, ana);
  assert.equal(await users.check('luis', 'clave de luis'), null);
});

test('sessions last 30 days and end on signing out', async () => {
  const { users, collections, later } = setup();
  const ana = await users.create(ADMIN);
  const token = await users.signIn(ana.id);
  assert.ok(!collections.sessions.docs.some((s) => s._id === token));
  assert.equal((await users.session(token))?.name, 'Ana López');
  assert.equal(await users.session('otro'), null);
  assert.equal(await users.session(undefined), null);
  later(SESSION_MS + 1);
  assert.equal(await users.session(token), null);

  const again = await users.signIn(ana.id);
  await users.signOut(again);
  assert.equal(await users.session(again), null);
});

test('deactivating, a new role or a new password ends the sessions of that user', async () => {
  const { users } = setup();
  const ana = await users.create(ADMIN);
  const luis = await users.create(EMPLOYEE);
  for (const change of [{ role: 'admin' }, { password: 'otra clave más' }, { active: false }]) {
    const token = await users.signIn(luis.id);
    await users.update(luis.id, change, ana);
    assert.equal(await users.session(token), null, JSON.stringify(change));
  }
  // Changing only the name keeps them.
  const token = await users.signIn(ana.id);
  assert.equal((await users.update(ana.id, { name: 'Ana L.' }, ana)).name, 'Ana L.');
  assert.equal((await users.session(token))?.name, 'Ana L.');
});

test('there is always an active administrator, and no one demotes themselves', async () => {
  const { users } = setup();
  const ana = await users.create(ADMIN);
  const luis = await users.create(EMPLOYEE);
  const code = (promise) =>
    promise.then(
      () => 'done',
      (e) => e.code,
    );
  assert.equal(await code(users.update(ana.id, { role: 'employee' }, ana)), 'self');
  assert.equal(await code(users.update(ana.id, { active: false }, ana)), 'self');
  const admin = await users.update(luis.id, { role: 'admin' }, ana);
  assert.equal(await code(users.update(ana.id, { active: false }, admin)), 'done');
  assert.equal(
    await code(users.update(luis.id, { role: 'employee' }, { id: 'cli' })),
    'last-admin',
  );
  assert.equal(await code(users.update('nadie', { name: 'X' }, ana)), 'not-found');
  assert.equal(await code(users.update(luis.id, { active: 'no' }, ana)), 'invalid-active');
});

test('changing one own password needs the current one and keeps this session', async () => {
  const { users } = setup();
  const ana = await users.create(ADMIN);
  const here = await users.signIn(ana.id);
  const elsewhere = await users.signIn(ana.id);
  await assert.rejects(
    users.changePassword(ana, 'mal', 'nueva clave larga', here),
    (e) => e.code === 'wrong-password',
  );
  await users.changePassword(ana, 'clave de ana', 'nueva clave larga', here);
  assert.ok(await users.session(here));
  assert.equal(await users.session(elsewhere), null);
  assert.equal(await users.check('ana', 'clave de ana'), null);
  assert.ok(await users.check('ana', 'nueva clave larga'));
});

test('stores user names in lower case, without spaces', () => {
  assert.equal(normalizeUsername('  Ana.Lopez '), 'ana.lopez');
  assert.equal(normalizeUsername(undefined), '');
});

test('knows when a change would leave no active administrator', () => {
  const list = [
    { _id: 'a', role: 'admin', active: true },
    { _id: 'b', role: 'employee', active: true },
    { _id: 'c', role: 'admin', active: false },
  ];
  assert.equal(leavesNoAdmin(list, 'a', { role: 'employee' }), true);
  assert.equal(leavesNoAdmin(list, 'a', { active: false }), true);
  assert.equal(leavesNoAdmin(list, 'b', { active: false }), false);
  assert.equal(leavesNoAdmin(list, 'c', { active: true }), false);
});

test('two administrators turning each other off at once leave one active', async () => {
  const { users } = setup();
  const ana = await users.create(ADMIN);
  const luis = await users.create({ ...EMPLOYEE, role: 'admin' });
  const results = await Promise.allSettled([
    users.update(luis.id, { active: false }, ana),
    users.update(ana.id, { active: false }, luis),
  ]);
  assert.ok(results.some((r) => r.status === 'rejected' && r.reason.code === 'last-admin'));
  const admins = (await users.list()).filter((u) => u.role === 'admin' && u.active);
  assert.ok(admins.length >= 1);
});

test('the history only grows: new entries carry who saved them, nothing else changes', () => {
  const changes = {
    products: { save: [{ id: 'p' }], remove: [] },
    history: {
      save: [
        { id: 'new', type: 'sale', user: 'Alguien más', username: 'otro' },
        { id: 'old', type: 'add', user: 'Cambiado' },
        { id: 'other', type: 'add' },
      ],
      remove: ['older'],
      orders: [1, 2, 3],
    },
  };
  const ana = { id: 'a', name: 'Ana', username: 'ana' };
  const stamped = stampHistory(changes, ana, new Set(['old']));
  assert.deepEqual(stamped.history.save, [
    { id: 'new', type: 'sale', user: 'Ana', username: 'ana' },
    { id: 'other', type: 'add', user: 'Ana', username: 'ana' },
  ]);
  assert.deepEqual(stamped.history.orders, [1, 3]);
  assert.deepEqual(stamped.history.remove, []);
  assert.equal(stamped.products, changes.products);
  assert.equal(stampHistory({ products: changes.products }, ana, new Set()).history, undefined);
  assert.equal(stampHistory(undefined, ana, new Set()), undefined);
});
