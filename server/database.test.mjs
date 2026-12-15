import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { COLLECTIONS, createDatabase, InvalidData } from './database.mjs';
import { memoryClient } from './testing.mjs';

// They run on the stand-in for the MongoDB driver, in memory: no real database is used.

let client;
let database;
/** The operation that fails the next time, as when the connection is lost halfway. */
let failing;

beforeEach(() => {
  failing = undefined;
  client = memoryClient();
  const { collection } = client.db();
  client.db = () => ({
    collection: (name) =>
      new Proxy(collection(name), {
        get(target, operation) {
          if (operation !== failing) return target[operation];
          failing = undefined;
          return () => Promise.reject(new Error('connection lost'));
        },
      }),
  });
  database = createDatabase('', '', client);
});

const save = (...docs) => ({ save: docs, remove: [] });
const remove = (...keys) => ({ save: [], remove: keys });
const names = async (collection = 'products') =>
  (await database.read()).data[collection].map((d) => d.name);

test('starts empty, with every collection', async () => {
  assert.equal(await database.revision(), 0);
  const { revision, data } = await database.read();
  assert.equal(revision, 0);
  assert.deepEqual(Object.keys(data), Object.keys(COLLECTIONS));
  assert.ok(Object.values(data).every((docs) => docs.length === 0));
});

test('saves several collections at once and gives back exactly what was saved', async () => {
  const mug = { id: 'p1', name: 'Taza', price: 12.5, tags: ['$a', 'b'], note: '$price' };
  const changes = { products: save(mug), categories: save({ name: 'Hogar' }) };
  assert.equal(await database.save(0, changes), 1);
  const { revision, data } = await database.read();
  assert.equal(revision, 1);
  assert.deepEqual(data.products, [mug]);
  assert.deepEqual(data.categories, [{ name: 'Hogar' }]);
});

test('keeps the order they were added in, even if one is changed later', async () => {
  await database.save(0, { products: save({ id: 'b', name: 'B' }, { id: 'a', name: 'A' }) });
  await database.save(1, { products: save({ id: 'c', name: 'C' }) });
  await database.save(2, { products: save({ id: 'b', name: 'B2' }) });
  assert.deepEqual(await names(), ['B2', 'A', 'C']);
});

test('replaces the whole document, without leaving what it no longer has', async () => {
  await database.save(0, { products: save({ id: 'a', name: 'A', barcode: '1' }) });
  await database.save(1, { products: save({ id: 'a', name: 'A' }) });
  assert.deepEqual((await database.read()).data.products, [{ id: 'a', name: 'A' }]);
});

test('removes by the key of each collection', async () => {
  await database.save(0, {
    products: save({ id: 'a', name: 'A' }, { id: 'b', name: 'B' }),
    categories: save({ name: 'Hogar' }, { name: 'Cocina' }),
  });
  await database.save(1, { products: remove('a', 'none'), categories: remove('Hogar') });
  assert.deepEqual(await names(), ['B']);
  assert.deepEqual(await names('categories'), ['Cocina']);
});

test('saves nothing if the data changed since it was read', async () => {
  await database.save(0, { products: save({ id: 'a', name: 'A' }) });
  assert.equal(await database.save(0, { products: save({ id: 'b', name: 'B' }) }), undefined);
  assert.deepEqual(await names(), ['A']);
  assert.equal(await database.revision(), 1);
});

test('of two saves at the same time, only one is made', async () => {
  const results = await Promise.all([
    database.save(0, { products: save({ id: 'a', name: 'A' }) }),
    database.save(0, { products: save({ id: 'b', name: 'B' }) }),
  ]);
  assert.deepEqual(results, [1, undefined]);
  assert.deepEqual(await names(), ['A']);
});

test('finishes later what was left halfway, without losing or repeating anything', async () => {
  failing = 'bulkWrite';
  const changes = { products: save({ id: 'a', name: 'A' }), customers: save({ id: 'c' }) };
  await assert.rejects(database.save(0, changes), /connection lost/);
  const { revision, data } = await database.read();
  assert.equal(revision, 1);
  assert.deepEqual(data.products, [{ id: 'a', name: 'A' }]);
  assert.deepEqual(data.customers, [{ id: 'c' }]);
  assert.equal(await database.save(1, { products: save({ id: 'b', name: 'B' }) }), 2);
  assert.deepEqual(await names(), ['A', 'B']);
});

test('keeps working after one operation fails', async () => {
  failing = 'findOneAndUpdate';
  await assert.rejects(database.read(), /connection lost/);
  assert.equal(await database.revision(), 0);
});

test('refuses what is not valid before touching anything', async () => {
  for (const [revision, changes] of [
    [-1, {}],
    [1.5, {}],
    ['0', {}],
    [0, null],
    [0, []],
    [0, { users: save() }],
    [0, { toString: save() }],
    [0, { products: {} }],
    [0, { products: { save: [] } }],
    [0, { products: remove('') }],
    [0, { products: remove({ $ne: null }) }],
    [0, { products: save({ name: 'without id' }) }],
    [0, { products: save({ id: { $ne: null } }) }],
    [0, { products: save(null) }],
  ]) {
    assert.throws(() => database.save(revision, changes), InvalidData, JSON.stringify(changes));
  }
  assert.equal(await database.revision(), 0);
});

test('knows which history entries already exist', async () => {
  await database.save(0, { history: save({ id: 'h1' }, { id: 'h2' }) });
  const existing = await database.existingHistory([{ id: 'h2' }, { id: 'h3' }, null, { id: 5 }]);
  assert.deepEqual([...existing], ['h2']);
  assert.equal((await database.existingHistory([])).size, 0);
  assert.equal((await database.existingHistory(undefined)).size, 0);
});

test('goes back to how it was in a backup, in the same order', async () => {
  await database.save(0, {
    products: save({ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }),
    customers: save({ id: 'x', name: 'Ana' }),
  });
  // As it is kept in a file.
  const backup = JSON.parse(JSON.stringify(await database.dump()));
  assert.equal(backup.revision, 1);
  await database.save(1, {
    products: { save: [{ id: 'b', name: 'B2' }], remove: ['a'] },
    customers: save({ id: 'y', name: 'Luis' }),
  });
  await database.save(2, { products: save({ id: 'd', name: 'D' }) });

  assert.equal(await database.restore(backup.data), 4);
  assert.deepEqual(await names(), ['A', 'B', 'C']);
  assert.deepEqual(await names('customers'), ['Ana']);
});

test('leaves alone a collection that did not exist when the backup was made', async () => {
  await database.save(0, { orders: save({ id: 'o', name: 'O' }) });
  const { data } = await database.dump();
  delete data.orders;
  await database.restore(data);
  assert.deepEqual(await names('orders'), ['O']);
});

test('keeps the photos, and puts back only the missing ones', async () => {
  const id = await database.saveFile('image/png', Buffer.from('photo'));
  const read = async (id) => {
    const file = await database.readFile(id);
    return file && [file.type, Buffer.from(file.data).toString()];
  };
  assert.deepEqual(await read(id), ['image/png', 'photo']);
  assert.equal(await read('none'), null);
  await database.restoreFile(id, 'image/png', Buffer.from('another'));
  await database.restoreFile('old', 'image/jpeg', Buffer.from('restored'));
  assert.deepEqual(await read(id), ['image/png', 'photo']);
  assert.deepEqual(await read('old'), ['image/jpeg', 'restored']);
});

test('deletes the photos no product uses, but not the ones just uploaded', async () => {
  const [kept, unused, recent] = [
    await database.saveFile('image/png', Buffer.from('1')),
    await database.saveFile('image/png', Buffer.from('2')),
    await database.saveFile('image/png', Buffer.from('3')),
  ];
  const yesterday = new Date(Date.now() - 25 * 60 * 60 * 1000);
  for (const _id of [kept, unused]) {
    await database.collection('files').updateOne({ _id }, { $set: { createdAt: yesterday } });
  }
  await database.save(0, { images: save({ id: 'p1', files: [kept] }) });
  await database.cleanUpFiles();
  assert.ok(await database.readFile(kept));
  assert.ok(await database.readFile(recent));
  assert.equal(await database.readFile(unused), null);
});

test('closes the connection', async (t) => {
  const close = t.mock.method(client, 'close', async () => {});
  await database.close();
  assert.equal(close.mock.callCount(), 1);
});
