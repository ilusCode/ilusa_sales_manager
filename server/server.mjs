import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { isIP } from 'node:net';
import { createSignInLimits, deviceOf, readCookie, sessionCookie } from './auth.mjs';
import { AuthApiUnavailable, createAuthApi } from './auth-api.mjs';
import { BackupsApiUnavailable, createBackupsApi } from './backups-api.mjs';
import { createBackups } from './backups.mjs';
import { createDatabase, InvalidData } from './database.mjs';
import { createDataApi, DataApiUnavailable } from './data-api.mjs';
import { createFilesApi, FilesApiUnavailable } from './files-api.mjs';
import { can, canSave, permissionsOf } from './permissions.mjs';
import { serveFile } from './static.mjs';
import { createUsers, stampHistory, UserError } from './users.mjs';

/** The version of the app this service came with. */
const { version: VERSION } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);
const MEGABYTE = 1024 * 1024;
/** The app's pages are not shown inside other pages, nor say where the person came from. */
const PAGE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
};
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
/** Routes that work without signing in. */
const PUBLIC_ROUTES = new Set(['POST /api/login', 'POST /api/logout', 'GET /api/session']);
/** Routes only for administrators. */
const ADMIN_ROUTES = new Set([
  'GET /api/users',
  'POST /api/users',
  'PATCH /api/users',
  'POST /api/restore',
]);

/** Routes that need a level of a section's permissions (see permissions.mjs). */
const SECTION_ROUTES = {
  'GET /api/backups': ['backups', 'view'],
  'POST /api/backups': ['backups', 'edit'],
  'POST /api/files': ['inventory', 'edit'],
};
const NOT_ALLOWED = { error: 'You are not allowed to do this.', code: 'not-allowed' };

/**
 * Whether a request for that host can be served: this computer by its name, any address, or a
 * name of the store's Tailscale network. Keeps other web pages from using the service through a
 * domain pointing to this computer: a request to an address cannot come from one, and only
 * Tailscale gives out names under `ts.net`.
 */
export function allowedHost(hostname) {
  return (
    ['localhost', '127.0.0.1', '[::1]'].includes(hostname) ||
    isIP(hostname.replace(/^\[|\]$/g, '')) > 0 ||
    hostname.endsWith('.ts.net')
  );
}

/**
 * Service that connects the app to MongoDB. It listens on `host`, this computer by default; with
 * `staticFolder`, it also serves the built app, as on the server. With `filesApi`, the address of
 * the files API, the photos go to it instead of straight to MongoDB, and it deletes the unused
 * ones; with `backupsApi`, the backups
 * API makes the backups; with `authApi`, the sign-in API signs people in and manages the users;
 * with `dataApi`, the data API reads and saves the store's data.
 * `database` replaces the MongoDB one, for the tests.
 */
export function startServer({
  uri,
  port,
  prefix,
  backupFolder,
  host = '127.0.0.1',
  staticFolder,
  filesApi,
  backupsApi,
  authApi,
  dataApi,
  secureCookies = true,
  database = createDatabase(uri, prefix),
}) {
  const users = createUsers(database.collection);
  const limits = createSignInLimits();
  const cookie = (token) => sessionCookie(token, { secure: secureCookies });
  const files = filesApi ? createFilesApi(filesApi) : null;
  // With the backups API, it makes the backups; this service only passes the requests on.
  const remoteBackups = backupsApi ? createBackupsApi(backupsApi) : null;
  const backups = remoteBackups ? null : createBackups(database, backupFolder);
  const remoteAuth = authApi ? createAuthApi(authApi) : null;
  const remoteData = dataApi ? createDataApi(dataApi) : null;
  /** The open tabs, to notify them when the data changes, with the session each one uses. */
  const tabs = new Map();

  /** Closes the tabs whose session ended: signed out, turned off, or expired. */
  async function closeEndedTabs(userId) {
    for (const [tab, { token, user }] of tabs) {
      if (userId !== undefined && user !== userId) continue;
      if (!(await users.session(token))) {
        tabs.delete(tab);
        tab.end();
      }
    }
  }

  const routes = {
    'POST /api/login': async (request, response) => {
      requireType(request, ['application/json']);
      const { username, password } = parseBody(await readBody(request, 4096));
      const device = deviceOf(request);
      const wait = limits.attempt(device, username);
      if (wait > 0) {
        response.setHeader('Retry-After', Math.ceil(wait / 1000));
        return send(response, 429, { error: 'Too many attempts.' });
      }
      const user = await users.check(username, password);
      if (!user) return send(response, 401, { error: 'Wrong user name or password.' });
      limits.succeeded(device, username);
      response.setHeader('Set-Cookie', cookie(await users.signIn(user.id)));
      send(response, 200, { user });
    },

    'POST /api/logout': async (request, response) => {
      requireType(request, ['application/json']);
      const token = readCookie(request.headers.cookie);
      const user = await users.session(token);
      await users.signOut(token);
      response.setHeader('Set-Cookie', cookie());
      send(response, 200, { user: null });
      if (user) await closeEndedTabs(user.id);
    },

    'GET /api/session': async (request, response) => {
      const user = await users.session(readCookie(request.headers.cookie));
      if (user) return send(response, 200, { user });
      send(response, 401, { error: 'Sign in first.', setup: !(await users.exist()) });
    },

    'POST /api/password': async (request, response, _, session) => {
      requireType(request, ['application/json']);
      const { current, password } = parseBody(await readBody(request, 4096));
      await users.changePassword(session.user, current, password, session.token);
      send(response, 200, { changed: true });
      await closeEndedTabs(session.user.id);
    },

    'GET /api/users': async (_, response) => send(response, 200, { users: await users.list() }),

    'POST /api/users': async (request, response) => {
      requireType(request, ['application/json']);
      send(response, 201, { user: await users.create(parseBody(await readBody(request, 4096))) });
    },

    'PATCH /api/users': async (request, response, id, session) => {
      requireType(request, ['application/json']);
      if (!id) return send(response, 404, { error: 'Not found.' });
      const changes = parseBody(await readBody(request, 4096));
      send(response, 200, { user: await users.update(id, changes, session.user) });
      await closeEndedTabs(id);
    },

    'GET /api/version': async (_, response) => send(response, 200, { version: VERSION }),

    'GET /api/data': async (_, response) => send(response, 200, await database.read()),

    'POST /api/changes': async (request, response, _, session) => {
      requireType(request, ['application/json']);
      const body = parseBody(await readBody(request, 15 * MEGABYTE));
      if (!canSave(permissionsOf(session.user), body.changes))
        return send(response, 403, NOT_ALLOWED);
      const changes = stampHistory(
        body.changes,
        session.user,
        await database.existingHistory(body.changes?.history?.save),
      );
      const newRevision = await database.save(body.revision, changes);
      if (newRevision === undefined) return send(response, 409, { error: 'The data changed.' });
      send(response, 200, { revision: newRevision });
      for (const tab of tabs.keys()) notify(tab, newRevision);
    },

    'GET /api/backups': async (_, response) => {
      if (remoteBackups) {
        const { status, body } = await remoteBackups.list();
        return send(response, status, body);
      }
      send(response, 200, await backups.list());
    },

    'POST /api/backups': async (request, response) => {
      requireType(request, ['application/json']);
      if (remoteBackups) {
        const { status, body } = await remoteBackups.create();
        return send(response, status, body);
      }
      send(response, 200, { created: await backups.create() });
    },

    'POST /api/restore': async (request, response) => {
      requireType(request, ['application/json']);
      const { id } = parseBody(await readBody(request, MEGABYTE));
      if (typeof id !== 'string') throw new InvalidData('The backup does not exist.');
      let revision;
      if (remoteBackups) {
        const { status, body } = await remoteBackups.restore(id);
        if (status !== 200) return send(response, status, body);
        revision = body.revision;
      } else {
        revision = await backups.restore(id);
      }
      send(response, 200, { revision });
      for (const tab of tabs.keys()) notify(tab, revision);
    },

    'POST /api/files': async (request, response) => {
      const type = requireType(request, IMAGE_TYPES);
      const data = await readBody(request, 10 * MEGABYTE);
      if (files) {
        const { status, body } = await files.upload(type, data);
        return send(response, status, body);
      }
      send(response, 201, { id: await database.saveFile(type, data) });
    },

    'GET /api/files': async (_, response, id) => {
      if (!id) return send(response, 404, { error: 'Not found.' });
      const file = files ? await files.read(id) : await database.readFile(id);
      if (!file) return send(response, 404, { error: 'Not found.' });
      if (file.status && file.status !== 200) return send(response, file.status, file.body);
      response.writeHead(200, {
        'Content-Type': file.type,
        'Cache-Control': 'private, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(file.data);
    },

    'GET /api/events': async (request, response, __, session) => {
      const { revision, status, text } = await currentRevision(request);
      if (status) return sendText(response, status, text);
      response.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
      });
      notify(response, revision);
      tabs.set(response, { token: session.token, user: session.user.id });
      response.on('close', () => tabs.delete(response));
    },
  };

  // With the sign-in API, it signs people in and manages the users; this service only passes
  // those routes on. It still checks every other request's session, and closes the live notices
  // of the sessions that end.
  if (remoteAuth) {
    async function forward(request, response, path) {
      const hasBody = request.method !== 'GET';
      if (hasBody) requireType(request, ['application/json']);
      const answer = await remoteAuth.forward({
        method: request.method,
        path,
        body: hasBody ? (await readBody(request, 4096)).toString() : undefined,
        cookie: request.headers.cookie,
        device: deviceOf(request),
        secure: secureCookies,
      });
      if (answer.setCookie) response.setHeader('Set-Cookie', answer.setCookie);
      if (answer.retryAfter) response.setHeader('Retry-After', answer.retryAfter);
      send(response, answer.status, answer.body);
      return answer;
    }
    Object.assign(routes, {
      'POST /api/login': (request, response) => forward(request, response, '/api/login'),
      'POST /api/logout': async (request, response) => {
        const user = await users.session(readCookie(request.headers.cookie));
        await forward(request, response, '/api/logout');
        if (user) await closeEndedTabs(user.id);
      },
      'GET /api/session': (request, response) => forward(request, response, '/api/session'),
      'POST /api/password': async (request, response, _, session) => {
        await forward(request, response, '/api/password');
        await closeEndedTabs(session.user.id);
      },
      'GET /api/users': (request, response) => forward(request, response, '/api/users'),
      'POST /api/users': (request, response) => forward(request, response, '/api/users'),
      'PATCH /api/users': async (request, response, id) => {
        // User ids are UUIDs; the id arrives as written in the address, so it goes on as it is.
        if (!id || !/^[A-Za-z0-9-]{1,64}$/.test(id)) {
          return send(response, 404, { error: 'Not found.' });
        }
        await forward(request, response, `/api/users/${id}`);
        await closeEndedTabs(id);
      },
    });
  }

  // With the data API, it reads and saves the store's data; this service passes those routes on,
  // as they came, and still sends the live notices with the revision each save leaves.
  if (remoteData) {
    Object.assign(routes, {
      'GET /api/data': async (request, response) => {
        const answer = await remoteData.forward({
          method: 'GET',
          path: '/api/data',
          cookie: request.headers.cookie,
        });
        sendText(response, answer.status, answer.text);
      },
      'POST /api/changes': async (request, response, _, session) => {
        requireType(request, ['application/json']);
        const body = (await readBody(request, 15 * MEGABYTE)).toString();
        // What is not JSON is left for the data API to refuse.
        let changes;
        try {
          changes = JSON.parse(body)?.changes;
        } catch {}
        if (!canSave(permissionsOf(session.user), changes)) return send(response, 403, NOT_ALLOWED);
        const answer = await remoteData.forward({
          method: 'POST',
          path: '/api/changes',
          body,
          cookie: request.headers.cookie,
        });
        sendText(response, answer.status, answer.text);
        if (answer.status !== 200) return;
        const revision = revisionIn(answer.text);
        if (revision === undefined) {
          console.error('No se pudo usar la API de datos:', 'answered a save without a revision.');
          return;
        }
        for (const tab of tabs.keys()) notify(tab, revision);
      },
    });
  }

  /** The current revision, from the data API when there is one. */
  async function currentRevision(request) {
    if (!remoteData) return { revision: await database.revision() };
    const answer = await remoteData.forward({
      method: 'GET',
      path: '/api/revision',
      cookie: request.headers.cookie,
    });
    if (answer.status !== 200) return { status: answer.status, text: answer.text };
    const revision = revisionIn(answer.text);
    if (revision === undefined) throw new DataApiUnavailable('It answered without a revision.');
    return { revision };
  }

  const server = createServer(async (request, response) => {
    try {
      const { hostname, pathname } = new URL(request.url, `http://${request.headers.host}`);
      if (!allowedHost(hostname)) {
        return send(response, 403, { error: 'Not allowed.' });
      }
      const [, api, resource, id] = pathname.split('/');
      if (api !== 'api' && staticFolder && ['GET', 'HEAD'].includes(request.method ?? '')) {
        for (const [name, value] of Object.entries(PAGE_HEADERS)) response.setHeader(name, value);
        return await serveFile(staticFolder, pathname, request, response);
      }
      const name = `${request.method} /${api}/${resource}`;
      const route = routes[name];
      if (!route) return send(response, 404, { error: 'Not found.' });
      let session;
      if (!PUBLIC_ROUTES.has(name)) {
        const token = readCookie(request.headers.cookie);
        const user = await users.session(token);
        if (!user) return send(response, 401, { error: 'Sign in first.' });
        if (ADMIN_ROUTES.has(name) && user.role !== 'admin') {
          return send(response, 403, { error: 'Only an administrator can do this.' });
        }
        const needed = SECTION_ROUTES[name];
        if (needed && !can(permissionsOf(user), ...needed)) return send(response, 403, NOT_ALLOWED);
        session = { user, token };
      }
      await route(request, response, id, session);
    } catch (error) {
      if (response.headersSent) return response.destroy();
      if (error instanceof InvalidData) return send(response, 400, { error: error.message });
      if (error instanceof UserError) {
        return send(response, 400, { error: error.message, code: error.code });
      }
      if (error instanceof FilesApiUnavailable) {
        console.error('No se pudo usar la API de fotos:', error.message);
        return send(response, 503, { error: 'The files API could not be used.' });
      }
      if (error instanceof DataApiUnavailable) {
        console.error('No se pudo usar la API de datos:', error.message);
        return send(response, 503, { error: 'The data API could not be used.' });
      }
      if (error instanceof AuthApiUnavailable) {
        console.error('No se pudo usar la API de inicio de sesión:', error.message);
        return send(response, 503, { error: 'The sign-in API could not be used.' });
      }
      if (error instanceof BackupsApiUnavailable) {
        console.error('No se pudo usar la API de respaldos:', error.message);
        return send(response, 503, { error: 'The backups API could not be used.' });
      }
      console.error('Error en la base de datos:', error.message);
      send(response, 503, { error: 'The database could not be used.' });
    }
  });

  // Keeps the event connections open, and closes those whose session ended on its own.
  const heartbeat = setInterval(() => {
    for (const tab of tabs.keys()) tab.write(':\n\n');
    closeEndedTabs().catch(() => {});
  }, 30_000);

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      // With the files API, that API deletes the unused photos, every day; here only without it.
      (files ? Promise.resolve() : database.cleanUpFiles())
        .then(() => users.prepare())
        .then(() => console.log('Conectado a MongoDB.'))
        .catch((e) => console.error('No se pudo conectar a MongoDB:', e.message));
      backups?.start();
      resolve({
        async close() {
          clearInterval(heartbeat);
          for (const tab of tabs.keys()) tab.end();
          server.close();
          await backups?.stop();
          await database.close();
        },
      });
    });
  });
}

/** The revision in an answer of the data API, if it has a valid one. */
function revisionIn(text) {
  try {
    const { revision } = JSON.parse(text);
    return Number.isSafeInteger(revision) && revision >= 0 ? revision : undefined;
  } catch {
    return undefined;
  }
}

function notify(tab, revision) {
  tab.write(`data: ${revision}\n\n`);
}

function send(response, status, content) {
  sendText(response, status, JSON.stringify(content));
}

/** A JSON answer already written, such as one that came from another API. */
function sendText(response, status, text) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(text);
}

/**
 * Other web pages cannot send these types without permission, and the service does not grant it.
 */
function requireType(request, allowed) {
  const type = (request.headers['content-type'] ?? '').split(';')[0].trim();
  if (!allowed.includes(type)) throw new InvalidData('The content type is not valid.');
  return type;
}

async function readBody(request, max) {
  const parts = [];
  let total = 0;
  for await (const part of request) {
    total += part.length;
    if (total > max) throw new InvalidData('The content is too large.');
    parts.push(part);
  }
  return Buffer.concat(parts);
}

function parseBody(body) {
  try {
    return JSON.parse(body.toString()) ?? {};
  } catch {
    throw new InvalidData('The content is not JSON.');
  }
}
