/**
 * What each employee may do in each section of the app. An administrator may do everything.
 *
 * Each section has levels, from least to most: `none` (the section is not shown), `view` (it is
 * shown, but nothing in it can be changed) and `edit` (everything in it can be done). Reports and
 * the history can only be seen; for the backups, `edit` means making them, while restoring stays
 * for administrators. A user without permissions saved, as every one before they existed, may do
 * everything in every section, as employees could. Saved permissions that are not valid give
 * nothing at all: a mistake never opens every section.
 *
 * The same lists are in src/app/users/permissions.ts, for the screens, and in the sign-in API.
 */

/** The sections and their levels, from least to most. */
export const SECTIONS = {
  sales: ['none', 'view', 'edit'],
  orders: ['none', 'view', 'edit'],
  inventory: ['none', 'view', 'edit'],
  customers: ['none', 'view', 'edit'],
  discounts: ['none', 'view', 'edit'],
  cash: ['none', 'view', 'edit'],
  reports: ['none', 'view'],
  history: ['none', 'view'],
  backups: ['none', 'view', 'edit'],
};

/**
 * The sections whose work changes each collection of the data: a sale also takes the products it
 * sells out of the stock, and an order makes its sale when delivered. A save may change a
 * collection only if the user may change one of its sections. The history grows with any of them.
 */
export const WRITERS = {
  products: ['inventory', 'sales', 'orders'],
  categories: ['inventory'],
  images: ['inventory'],
  purchases: ['inventory'],
  sales: ['sales', 'orders'],
  orders: ['orders'],
  customers: ['customers'],
  discounts: ['discounts'],
  expenses: ['cash'],
  cashCuts: ['cash'],
};

/** The sections whose work changes the data. */
const DATA_SECTIONS = [...new Set(Object.values(WRITERS).flat())];

const highest = (levels) => levels.at(-1);

/** Every section at its highest level: what an administrator, or a user from before, may do. */
export function allPermissions() {
  return Object.fromEntries(Object.entries(SECTIONS).map(([s, levels]) => [s, highest(levels)]));
}

/** Every section at its lowest level, `none`. */
export function noPermissions() {
  return Object.fromEntries(Object.entries(SECTIONS).map(([s, levels]) => [s, levels[0]]));
}

/**
 * The permissions to save, from what the screen sent: only known sections and levels. Sections
 * left out keep their level in `current`, or the highest one. `undefined` if not valid.
 */
export function checkedPermissions(value, current = allPermissions()) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const result = { ...allPermissions(), ...current };
  for (const [section, level] of Object.entries(value)) {
    if (!Object.hasOwn(SECTIONS, section) || !SECTIONS[section].includes(level)) return undefined;
    result[section] = level;
  }
  return result;
}

/**
 * What a user may do: everything for an administrator, or for an employee without permissions
 * saved; for any other employee, what was saved, or nothing if it is not valid.
 */
export function permissionsOf(user) {
  if (user.role === 'admin' || user.permissions == null) return allPermissions();
  return checkedPermissions(user.permissions) ?? noPermissions();
}

/** Whether a user's permissions reach `level` in `section`. */
export function can(permissions, section, level) {
  const levels = SECTIONS[section];
  if (!levels?.includes(level)) return false;
  return levels.indexOf(permissions?.[section]) >= levels.indexOf(level);
}

/**
 * Whether the user may make a save: every collection it changes belongs to a section they may
 * change. Changes that are not valid are left to the save's own checks.
 */
export function canSave(permissions, changes) {
  if (typeof changes !== 'object' || changes === null || Array.isArray(changes)) return true;
  return Object.keys(changes).every((name) => {
    if (name === 'history') return DATA_SECTIONS.some((s) => can(permissions, s, 'edit'));
    if (!Object.hasOwn(WRITERS, name)) return true;
    return WRITERS[name].some((section) => can(permissions, section, 'edit'));
  });
}
