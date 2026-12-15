// What the tests of the service with another API share: a database in memory instead of MongoDB,
// a made-up API that records what it is sent, and sessions and live notices. Only for the tests.
import assert from 'node:assert/strict';
import { createServer, get } from 'node:http';
import { newToken, tokenHash } from './auth.mjs';

/** The few MongoDB operations the service uses to check sessions, on arrays in memory. */
export function memoryDatabase() {
  const data = new Map();
  const matches = (doc, filter) =>
    Object.entries(filter).every(([key, value]) =>
      value && typeof value === 'object' && '$ne' in value
        ? doc[key] !== value.$ne
        : doc[key] === value,
    );
  const collection = (name) => {
    if (!data.has(name)) data.set(name, []);
    const docs = data.get(name);
    const remove = (filter, many) => {
      for (let i = docs.length - 1; i >= 0; i--) {
        if (matches(docs[i], filter)) {
          docs.splice(i, 1);
          if (!many) break;
        }
      }
    };
    return {
      createIndex: async () => {},
      findOne: async (filter) => docs.find((doc) => matches(doc, filter)) ?? null,
      countDocuments: async (filter = {}) => docs.filter((doc) => matches(doc, filter)).length,
      insertOne: async (doc) => void docs.push(doc),
      deleteOne: async (filter) => remove(filter, false),
      deleteMany: async (filter) => remove(filter, true),
    };
  };
  return {
    collection,
    revision: async () => 0,
    cleanUpFiles: async () => {},
    close: async () => {},
  };
}

const isOperator = (value) =>
  typeof value === 'object' && value !== null && Object.keys(value).some((k) => k.startsWith('$'));

const OPERATORS = {
  $ne: (value, other) => value !== other,
  $in: (value, list) => list.includes(value),
  $nin: (value, list) => !list.includes(value),
  $lt: (value, other) => value < other,
};

function matchesFilter(doc, filter) {
  return Object.entries(filter).every(([key, wanted]) =>
    isOperator(wanted)
      ? Object.entries(wanted).every(([name, value]) => OPERATORS[name](doc[key], value))
      : doc[key] === wanted,
  );
}

/** The value of an expression of an update's steps: only those `database.mjs` uses. */
function evaluate(expression, doc) {
  if (typeof expression === 'string' && expression.startsWith('$')) return doc[expression.slice(1)];
  if (typeof expression !== 'object' || expression === null) return expression;
  if ('$literal' in expression) return expression.$literal;
  if ('$ifNull' in expression) {
    const [first, second] = expression.$ifNull;
    return evaluate(first, doc) ?? evaluate(second, doc);
  }
  if ('$mergeObjects' in expression) {
    return Object.assign({}, ...expression.$mergeObjects.map((part) => evaluate(part, doc)));
  }
  return Object.fromEntries(
    Object.entries(expression).map(([key, value]) => [key, evaluate(value, doc)]),
  );
}

/**
 * Stands in for the MongoDB driver's client, with the data in memory: the operations this service
 * uses, and no others.
 */
export function memoryClient() {
  const collections = new Map();
  const copy = (doc) => structuredClone(doc);

  function collection(name) {
    if (!collections.has(name)) collections.set(name, { docs: [], unique: [] });
    const { docs, unique } = collections.get(name);

    function insert(doc) {
      const repeated = ['_id', ...unique].some((key) => docs.some((d) => d[key] === doc[key]));
      if (repeated) throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
      docs.push(doc);
    }
    function update(filter, changes, { upsert = false } = {}) {
      let doc = docs.find((d) => matchesFilter(d, filter));
      const isNew = !doc;
      if (isNew && !upsert) return { matchedCount: 0, doc: null };
      if (isNew) {
        doc = { ...filter };
        insert(doc);
      }
      if (Array.isArray(changes)) {
        for (const { $replaceWith } of changes) {
          const next = copy(evaluate($replaceWith, doc));
          for (const key of Object.keys(doc)) delete doc[key];
          Object.assign(doc, next);
        }
      } else {
        Object.assign(doc, isNew && copy(changes.$setOnInsert ?? {}), copy(changes.$set ?? {}));
        for (const key of Object.keys(changes.$unset ?? {})) delete doc[key];
      }
      return { matchedCount: isNew ? 0 : 1, doc };
    }
    function remove(filter, many) {
      for (let i = 0; i < docs.length; i++) {
        if (!matchesFilter(docs[i], filter)) continue;
        docs.splice(i--, 1);
        if (!many) return;
      }
    }
    function cursor(found, projection) {
      return {
        sort: (order) => {
          const [[key, direction]] = Object.entries(order);
          return cursor(
            [...found].sort((a, b) => (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : 0) * direction),
            projection,
          );
        },
        // What is left out can still be used to sort.
        toArray: async () => found.map((doc) => copy(project(doc, projection))),
      };
    }
    const project = (doc, projection = {}) => {
      const kept = Object.entries(projection).filter(([, shown]) => shown);
      const isKept = (key) =>
        kept.length ? key === '_id' || projection[key] : projection[key] !== 0;
      return Object.fromEntries(Object.entries(doc).filter(([key]) => isKept(key)));
    };

    const operations = {
      createIndex: (keys, options = {}) => {
        if (options.unique) unique.push(...Object.keys(keys));
      },
      countDocuments: (filter = {}) => docs.filter((d) => matchesFilter(d, filter)).length,
      distinct: (field) => [...new Set(docs.flatMap((d) => d[field] ?? []))],
      findOne: (filter) => copy(docs.find((d) => matchesFilter(d, filter)) ?? null),
      findOneAndUpdate: (filter, changes, options) => copy(update(filter, changes, options).doc),
      insertOne: (doc) => insert(copy(doc)),
      updateOne: (filter, changes, options) => {
        const { matchedCount } = update(filter, changes, options);
        return { matchedCount };
      },
      deleteOne: (filter) => remove(filter, false),
      deleteMany: (filter) => remove(filter, true),
      bulkWrite: (steps) => {
        for (const { deleteOne, updateOne } of steps) {
          if (deleteOne) remove(deleteOne.filter, false);
          else update(updateOne.filter, updateOne.update, updateOne);
        }
      },
    };
    return {
      find: (filter = {}, { projection } = {}) =>
        cursor(
          docs.filter((d) => matchesFilter(d, filter)),
          projection,
        ),
      ...Object.fromEntries(
        Object.entries(operations).map(([operation, run]) => [
          operation,
          async (...args) => run(...args),
        ]),
      ),
    };
  }
  return { db: () => ({ collection }), close: async () => {} };
}

/** A free port on this computer. */
export function freePort() {
  return new Promise((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/**
 * A made-up API: records each request in `calls` and answers with what `answer(call)` gives:
 * `{ status, body, headers }`, or `{ status, text }` for an answer written as it is; `null` drops
 * the connection, as an API that cannot be reached.
 */
export async function fakeApi() {
  const api = { calls: [], answer: () => ({}) };
  const server = createServer(async (request, response) => {
    const parts = [];
    for await (const part of request) parts.push(part);
    const call = {
      method: request.method,
      url: request.url,
      headers: request.headers,
      body: Buffer.concat(parts).toString(),
    };
    api.calls.push(call);
    const reply = await api.answer(call);
    if (reply === null) return request.socket.destroy();
    const { status = 200, body = {}, headers = {}, text } = reply;
    response.writeHead(status, { 'Content-Type': 'application/json', ...headers });
    response.end(text ?? JSON.stringify(body));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  api.url = `http://127.0.0.1:${server.address().port}`;
  api.close = () => server.close();
  return api;
}

/**
 * Adds a user with an open session, as the sign-in API would, and returns its cookie. `more` adds
 * to the user, such as its permissions.
 */
export async function signedIn(database, role, id = `id-${role}`, more = {}) {
  const token = newToken();
  await database.collection('users').insertOne({
    _id: id,
    username: role,
    name: role,
    role,
    active: true,
    ...more,
  });
  await database.collection('sessions').insertOne({
    _id: tokenHash(token),
    userId: id,
    expiresAt: new Date(Date.now() + 60_000),
  });
  return `ilusia_session=${token}`;
}

/**
 * Opens the live notices of a session. Resolves with the response, `ended`, which resolves when the
 * service closes them, and `next()`, the next revision notified.
 */
export function openNotices(base, cookie) {
  return new Promise((resolve, reject) => {
    get(`${base}/api/events`, { headers: { Cookie: cookie } }, (response) => {
      assert.equal(response.statusCode, 200);
      const ended = new Promise((done) => response.on('close', done));
      const waiting = [];
      const received = [];
      response.setEncoding('utf8');
      response.on('data', (chunk) => {
        for (const [, revision] of chunk.matchAll(/^data: (\d+)$/gm)) {
          const next = waiting.shift();
          if (next) next(Number(revision));
          else received.push(Number(revision));
        }
      });
      const next = () =>
        received.length
          ? Promise.resolve(received.shift())
          : new Promise((done) => waiting.push(done));
      // The first notice is the current revision.
      next().then((first) => resolve({ ended, response, first, next }));
    }).on('error', reject);
  });
}

/** A JSON request. */
export const json = (body, headers = {}) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body),
});
