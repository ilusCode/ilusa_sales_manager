import { randomUUID } from 'node:crypto';
import { Binary, MongoClient } from 'mongodb';

/** The app's collections and the field that identifies each document. */
export const COLLECTIONS = {
  products: 'id',
  categories: 'name',
  sales: 'id',
  customers: 'id',
  discounts: 'id',
  history: 'id',
  images: 'id',
  expenses: 'id',
  cashCuts: 'id',
  purchases: 'id',
  orders: 'id',
};

const ONE_DAY = 24 * 60 * 60 * 1000;

/** The data sent by the app is not valid. */
export class InvalidData extends Error {}

/**
 * MongoDB access. The connection opens on first use and recovers on its own. `prefix` is prepended
 * to the collection names; useful for testing. `client` replaces the MongoDB driver, for the tests.
 */
export function createDatabase(
  uri,
  prefix = '',
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 }),
) {
  const db = client.db();
  const collection = (name) => db.collection(prefix + name);

  // Operations run one at a time so they never overlap.
  let queue = Promise.resolve();
  function enqueue(task) {
    const result = queue.then(task);
    queue = result.catch(() => {});
    return result;
  }

  /** Finishes saving anything left halfway and returns the current revision. */
  async function prepare() {
    const state = await collection('state').findOneAndUpdate(
      { _id: 'data' },
      { $setOnInsert: { revision: 0 } },
      { upsert: true, returnDocument: 'after' },
    );
    if (state.pending) await apply(state.pending, state.revision);
    return state.revision;
  }

  /** Safe to run again if it gets interrupted. */
  async function apply(changes, revision) {
    let position = 0;
    for (const [name, { save, remove, orders }] of Object.entries(changes)) {
      const operations = [
        ...remove.map((key) => ({ deleteOne: { filter: { _id: key } } })),
        ...save.map((doc, i) => {
          const key = doc[COLLECTIONS[name]];
          // `order` keeps the position in which it was added, even if it is updated later.
          const added = { $ifNull: ['$order', revision * 100_000 + position++] };
          const order = orders?.[i] ?? added;
          const newDoc = [{ $literal: doc }, { _id: { $literal: key }, order }];
          return {
            updateOne: {
              filter: { _id: key },
              update: [{ $replaceWith: { $mergeObjects: newDoc } }],
              upsert: true,
            },
          };
        }),
      ];
      if (operations.length) await collection(name).bulkWrite(operations);
    }
    await collection('state').updateOne({ _id: 'data', revision }, { $unset: { pending: '' } });
  }

  /** `undefined` if the data changed since that revision. */
  async function commit(revision, changes) {
    // They are first recorded as pending: if something fails halfway, `prepare` finishes them.
    const { matchedCount } = await collection('state').updateOne(
      { _id: 'data', revision },
      { $set: { pending: changes, revision: revision + 1 } },
    );
    if (!matchedCount) return undefined;
    await apply(changes, revision + 1);
    return revision + 1;
  }

  /** The documents as they are in the database. */
  const readRaw = (name) => collection(name).find().sort({ order: 1 }).toArray();

  return {
    close: () => client.close(),

    /** A collection outside the app's data, such as the users. */
    collection,

    /** The ids of those history entries that already exist. */
    existingHistory: async (entries) => {
      const ids = Array.isArray(entries)
        ? entries.map((e) => e?.id).filter((id) => typeof id === 'string')
        : [];
      if (!ids.length) return new Set();
      const found = await collection('history')
        .find({ _id: { $in: ids } }, { projection: { _id: 1 } })
        .toArray();
      return new Set(found.map((e) => e._id));
    },

    revision: () => enqueue(prepare),

    /** Everything stored, in the order it was added. */
    read: () =>
      enqueue(async () => {
        const revision = await prepare();
        const data = {};
        for (const name of Object.keys(COLLECTIONS)) {
          data[name] = await collection(name)
            .find({}, { projection: { _id: 0, order: 0 } })
            .sort({ order: 1 })
            .toArray();
        }
        return { revision, data };
      }),

    /**
     * Saves all the changes or none and returns the new revision; `undefined` if the data changed
     * since the revision the app had.
     */
    save: (revision, changes) => {
      validate(revision, changes);
      return enqueue(async () => {
        await prepare();
        return commit(revision, changes);
      });
    },

    /** Everything stored, to back it up. */
    dump: () =>
      enqueue(async () => {
        const revision = await prepare();
        const data = {};
        for (const name of Object.keys(COLLECTIONS)) data[name] = await readRaw(name);
        return { revision, data };
      }),

    /** Leaves everything as it was in a `dump` and returns the new revision. */
    restore: (data) =>
      enqueue(async () => {
        const revision = await prepare();
        const changes = {};
        for (const name of Object.keys(COLLECTIONS)) {
          // A backup from before the collection existed says nothing about it.
          if (!data[name]) continue;
          const current = new Map((await readRaw(name)).map((d) => [d._id, JSON.stringify(d)]));
          const different = data[name].filter((d) => current.get(d._id) !== JSON.stringify(d));
          const wanted = new Set(data[name].map((d) => d._id));
          changes[name] = {
            save: different.map(({ _id, order, ...doc }) => doc),
            remove: [...current.keys()].filter((key) => !wanted.has(key)),
            orders: different.map((d) => d.order),
          };
        }
        return commit(revision, changes);
      }),

    saveFile: async (type, data) => {
      const _id = randomUUID();
      const createdAt = new Date();
      await collection('files').insertOne({ _id, type, data: new Binary(data), createdAt });
      return _id;
    },

    /** Puts back an image with the id it had, if it is missing. */
    restoreFile: (_id, type, data) =>
      collection('files').updateOne(
        { _id },
        { $setOnInsert: { type, data: new Binary(data), createdAt: new Date() } },
        { upsert: true },
      ),

    readFile: async (id) => {
      const file = await collection('files').findOne({ _id: id });
      return file && { type: file.type, data: file.data.buffer };
    },

    /** Deletes the images no product uses anymore. */
    cleanUpFiles: () =>
      enqueue(async () => {
        await prepare();
        const used = await collection('images').distinct('files');
        await collection('files').deleteMany({
          _id: { $nin: used },
          createdAt: { $lt: new Date(Date.now() - ONE_DAY) },
        });
      }),
  };
}

function validate(revision, changes) {
  const isObject = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);
  const isKey = (x) => typeof x === 'string' && x !== '';
  const valid =
    Number.isSafeInteger(revision) &&
    revision >= 0 &&
    isObject(changes) &&
    Object.entries(changes).every(
      ([name, change]) =>
        Object.hasOwn(COLLECTIONS, name) &&
        Array.isArray(change?.save) &&
        Array.isArray(change?.remove) &&
        change.remove.every(isKey) &&
        change.save.every((d) => isObject(d) && isKey(d[COLLECTIONS[name]])),
    );
  if (!valid) throw new InvalidData('The changes are not valid.');
}
