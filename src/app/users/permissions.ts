/**
 * What each employee may do in each section. The same lists are in server/permissions.mjs, which
 * refuses on the service what is not allowed; here they only decide what the screens show.
 *
 * Each section has levels, from least to most: `none` (the section is not shown), `view` (it is
 * shown, but nothing in it can be changed) and `edit` (everything in it can be done). An
 * administrator may do everything, and so may a user without permissions saved. Saved permissions
 * that are not valid give nothing at all, as on the service.
 */
export type Level = 'none' | 'view' | 'edit';

export type Section =
  | 'sales'
  | 'orders'
  | 'inventory'
  | 'customers'
  | 'discounts'
  | 'cash'
  | 'reports'
  | 'history'
  | 'backups';

export type Permissions = Record<Section, Level>;

interface SectionInfo {
  /** As in the menu. */
  name: string;
  /** Where it is in the app. */
  path: string;
  /** From least to most. */
  levels: readonly Level[];
  /** How the highest level is called in this section, if not «Modificar». */
  editName?: string;
}

/** In the order of the menu. */
export const SECTIONS: Record<Section, SectionInfo> = {
  sales: { name: 'Ventas', path: '/sales', levels: ['none', 'view', 'edit'] },
  orders: { name: 'Pedidos', path: '/orders', levels: ['none', 'view', 'edit'] },
  inventory: { name: 'Inventario', path: '/inventory', levels: ['none', 'view', 'edit'] },
  customers: { name: 'Clientes', path: '/customers', levels: ['none', 'view', 'edit'] },
  discounts: { name: 'Descuentos', path: '/discounts', levels: ['none', 'view', 'edit'] },
  cash: { name: 'Caja', path: '/cash', levels: ['none', 'view', 'edit'] },
  reports: { name: 'Reportes', path: '/reports', levels: ['none', 'view'] },
  history: { name: 'Historial', path: '/history', levels: ['none', 'view'] },
  backups: {
    name: 'Respaldos',
    path: '/backups',
    levels: ['none', 'view', 'edit'],
    editName: 'Crear',
  },
};

export const LEVELS: Record<Level, string> = {
  none: 'Sin acceso',
  view: 'Ver',
  edit: 'Modificar',
};

/** How a level is called in a section. */
export function levelName(section: Section, level: Level): string {
  return level === 'edit' ? (SECTIONS[section].editName ?? LEVELS.edit) : LEVELS[level];
}

/** Every section at its highest level. */
export function allPermissions(): Permissions {
  return Object.fromEntries(
    Object.entries(SECTIONS).map(([section, { levels }]) => [section, levels.at(-1)]),
  ) as Permissions;
}

/** Every section at its lowest level, `none`. */
export function noPermissions(): Permissions {
  return Object.fromEntries(
    Object.entries(SECTIONS).map(([section, { levels }]) => [section, levels[0]]),
  ) as Permissions;
}

/**
 * What a user may do: everything for an administrator; for an employee, what the service sent,
 * and the highest level of the sections it did not send, as before the permissions existed.
 * Anything not valid, such as an unknown section or level, gives nothing.
 */
export function permissionsOf(
  user: { role: string; permissions?: Partial<Permissions> } | null | undefined,
): Permissions {
  const all = allPermissions();
  if (!user || user.role === 'admin' || user.permissions == null) return all;
  const saved: unknown = user.permissions;
  if (typeof saved !== 'object' || Array.isArray(saved)) return noPermissions();
  for (const [section, level] of Object.entries(saved as Record<string, unknown>)) {
    const levels: readonly Level[] | undefined = SECTIONS[section as Section]?.levels;
    if (!Object.hasOwn(SECTIONS, section) || !levels?.includes(level as Level)) {
      return noPermissions();
    }
    all[section as Section] = level as Level;
  }
  return all;
}

/** Whether the permissions reach `level` in `section`. */
export function can(permissions: Permissions, section: Section, level: Level): boolean {
  const { levels } = SECTIONS[section];
  return levels.indexOf(permissions[section]) >= levels.indexOf(level) && levels.includes(level);
}
