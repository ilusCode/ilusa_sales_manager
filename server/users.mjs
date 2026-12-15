/**
 * The people who use the app, and their sessions, in MongoDB's `users` and `sessions` collections.
 * Neither is part of the app's data: they are not sent to the screens, nor saved in the backups, so
 * restoring a backup never changes who can sign in.
 *
 * - An administrator can do everything, including managing the users and restoring backups.
 * - An employee can do what their permissions allow in each section (see permissions.mjs); without
 *   permissions saved, everything else.
 */
import { randomUUID } from 'node:crypto';
import {
  hashPassword,
  newToken,
  NO_PASSWORD,
  SESSION_MS,
  tokenHash,
  validPassword,
  verifyPassword,
} from './auth.mjs';
import { checkedPermissions, permissionsOf } from './permissions.mjs';

export const ROLES = ['admin', 'employee'];
const USERNAME = /^[a-z0-9._-]{3,32}$/;
const MAX_NAME = 60;
const DUPLICATE_KEY = 11000;

/** Something asked of the users is not valid; `code` says what, for the screens. */
export class UserError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** The user name as it is stored: without spaces and in lower case. */
export function normalizeUsername(username) {
  return typeof username === 'string' ? username.trim().toLowerCase() : '';
}

function checkName(name) {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (!trimmed || trimmed.length > MAX_NAME) {
    throw new UserError('invalid-name', 'The name must have between 1 and 60 characters.');
  }
  return trimmed;
}

function checkRole(role) {
  if (!ROLES.includes(role)) throw new UserError('invalid-role', 'The role is not valid.');
  return role;
}

function checkPermissions(permissions, current) {
  const checked = checkedPermissions(permissions, current);
  if (!checked) throw new UserError('invalid-permissions', 'The permissions are not valid.');
  return checked;
}

async function checkedHash(password) {
  if (!validPassword(password)) {
    throw new UserError('invalid-password', 'The password must have at least 8 characters.');
  }
  return hashPassword(password);
}

/** What the screens get of a user: never the password hash. */
export function publicUser(user) {
  return {
    id: user._id,
    username: user.username,
    name: user.name,
    role: user.role,
    active: user.active,
    permissions: permissionsOf(user),
  };
}

/**
 * Whether a change leaves the store without any active administrator, which would leave no one
 * able to manage the users.
 */
export function leavesNoAdmin(users, id, changes) {
  const after = users.map((u) => (u._id === id ? { ...u, ...changes } : u));
  return !after.some((u) => u.role === 'admin' && u.active);
}

export function createUsers(collection, now = () => new Date()) {
  const users = () => collection('users');
  const sessions = () => collection('sessions');

  const activeAdmins = () => users().countDocuments({ role: 'admin', active: true });

  async function endSessions(userId, exceptToken) {
    const filter = { userId };
    if (exceptToken) filter._id = { $ne: tokenHash(exceptToken) };
    await sessions().deleteMany(filter);
  }

  return {
    /** Unique user names, and sessions that MongoDB deletes on their own once expired. */
    async prepare() {
      await users().createIndex({ username: 1 }, { unique: true });
      await sessions().createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
      await sessions().createIndex({ userId: 1 });
    },

    /** Whether anyone can sign in; until then the first administrator must be created. */
    async exist() {
      return (await users().countDocuments({ active: true }, { limit: 1 })) > 0;
    },

    async list() {
      const all = await users().find().sort({ name: 1 }).toArray();
      return all.map(publicUser);
    },

    async create({ username, name, role, password, permissions }) {
      const user = {
        _id: randomUUID(),
        username: normalizeUsername(username),
        name: checkName(name),
        role: checkRole(role),
        active: true,
        permissions: checkPermissions(permissions ?? {}),
        passwordHash: undefined,
        createdAt: now(),
      };
      if (!USERNAME.test(user.username)) {
        throw new UserError(
          'invalid-username',
          'The user name must have 3 to 32 letters, digits, dots, hyphens or underscores.',
        );
      }
      user.passwordHash = await checkedHash(password);
      try {
        await users().insertOne(user);
      } catch (error) {
        if (error?.code === DUPLICATE_KEY) {
          throw new UserError('taken', 'There is already a user with that name.');
        }
        throw error;
      }
      return publicUser(user);
    },

    /**
     * Changes the name, role, permissions, whether it is active, or the password of a user.
     * Changing the role, deactivating it or giving it a new password signs it out everywhere.
     * Administrators cannot change their own role or deactivate themselves, and there is always an
     * active administrator. New permissions apply at once, without signing it out.
     */
    async update(id, changes, actor) {
      const current = await users().findOne({ _id: id });
      if (!current) throw new UserError('not-found', 'The user does not exist.');
      const update = {};
      if (changes.name !== undefined) update.name = checkName(changes.name);
      if (changes.role !== undefined && changes.role !== current.role) {
        update.role = checkRole(changes.role);
      }
      if (changes.active !== undefined && changes.active !== current.active) {
        if (typeof changes.active !== 'boolean') {
          throw new UserError('invalid-active', 'The state is not valid.');
        }
        update.active = changes.active;
      }
      if (changes.permissions !== undefined) {
        update.permissions = checkPermissions(changes.permissions, current.permissions);
      }
      if (changes.password !== undefined) update.passwordHash = await checkedHash(changes.password);
      if (id === actor.id && ('role' in update || 'active' in update)) {
        throw new UserError('self', 'You cannot change your own role or deactivate yourself.');
      }
      if ('role' in update || 'active' in update) {
        const all = await users()
          .find({}, { projection: { role: 1, active: 1 } })
          .toArray();
        if (leavesNoAdmin(all, id, update)) {
          throw new UserError('last-admin', 'There must be at least one active administrator.');
        }
      }
      if (!Object.keys(update).length) return publicUser(current);
      update.updatedAt = now();
      await users().updateOne({ _id: id }, { $set: update });
      // Checked again after saving: two administrators turning each other off at the same time
      // both pass the check above. Then both changes are undone.
      if (('role' in update || 'active' in update) && !(await activeAdmins())) {
        await users().updateOne(
          { _id: id },
          { $set: { role: current.role, active: current.active } },
        );
        throw new UserError('last-admin', 'There must be at least one active administrator.');
      }
      if ('role' in update || 'active' in update || 'passwordHash' in update) {
        await endSessions(id);
      }
      return publicUser({ ...current, ...update });
    },

    /** The user with that name and password, if it is active; `null` otherwise. */
    async check(username, password) {
      const user = await users().findOne({ username: normalizeUsername(username) });
      // The same work whether the user exists or not, so the time does not tell.
      const right = await verifyPassword(password, user?.passwordHash ?? NO_PASSWORD);
      return right && user?.active ? publicUser(user) : null;
    },

    /** Starts a session and returns its token. */
    async signIn(userId) {
      const token = newToken();
      const createdAt = now();
      await sessions().insertOne({
        _id: tokenHash(token),
        userId,
        createdAt,
        expiresAt: new Date(createdAt.getTime() + SESSION_MS),
      });
      return token;
    },

    async signOut(token) {
      if (token) await sessions().deleteOne({ _id: tokenHash(token) });
    },

    /** The user of a session, if it has not expired and the user is still active. */
    async session(token) {
      if (!token) return null;
      const session = await sessions().findOne({ _id: tokenHash(token) });
      if (!session || session.expiresAt <= now()) return null;
      const user = await users().findOne({ _id: session.userId, active: true });
      return user ? publicUser(user) : null;
    },

    /** Changes one's own password; the other sessions of that user end. */
    async changePassword(user, current, password, token) {
      const stored = await users().findOne({ _id: user.id });
      if (!stored || !(await verifyPassword(current, stored.passwordHash))) {
        throw new UserError('wrong-password', 'The current password is not right.');
      }
      const passwordHash = await checkedHash(password);
      await users().updateOne({ _id: user.id }, { $set: { passwordHash, updatedAt: now() } });
      await endSessions(user.id, token);
    },

    /** For the command line: finds a user by name. */
    find: (username) => users().findOne({ username: normalizeUsername(username) }),
  };
}

/**
 * Prepares the history entries of a save: the history only grows. New entries get who saved them,
 * by name and user name, whatever the screen sent; entries that already exist are left as they
 * are, and none is removed. So nobody can change or erase what was recorded.
 */
export function stampHistory(changes, user, existing) {
  const history = changes?.history;
  if (!history || !Array.isArray(history.save)) return changes;
  const save = [];
  const orders = [];
  history.save.forEach((entry, i) => {
    if (typeof entry !== 'object' || entry === null || typeof entry.id !== 'string') {
      save.push(entry);
      orders.push(history.orders?.[i]);
      return;
    }
    if (existing.has(entry.id)) return;
    const { user: _user, username: _username, ...rest } = entry;
    save.push({ ...rest, user: user.name, username: user.username });
    orders.push(history.orders?.[i]);
  });
  const stamped = { ...history, save, remove: [] };
  if (history.orders) stamped.orders = orders;
  else delete stamped.orders;
  return { ...changes, history: stamped };
}
