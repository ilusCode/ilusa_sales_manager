import { Permissions } from './permissions';

/** Someone who can sign in. The password is never sent to the screens. */
export interface User {
  id: string;
  /** What they type to sign in: lower case, without spaces. */
  username: string;
  /** How they are shown, such as in the history. */
  name: string;
  role: Role;
  active: boolean;
  /**
   * What they may do in each section (see permissions.ts). Missing from a service that does not
   * know about them yet: then they may do everything.
   */
  permissions?: Permissions;
}

/**
 * An administrator can do everything; an employee, what their permissions allow, and never manage
 * users or restore backups.
 */
export type Role = 'admin' | 'employee';

export const ROLES: Record<Role, string> = {
  admin: 'Administrador',
  employee: 'Empleado',
};

export const MIN_PASSWORD = 8;
export const USERNAME = /^[a-z0-9._-]{3,32}$/;

export interface NewUser {
  username: string;
  name: string;
  role: Role;
  password: string;
  permissions?: Permissions;
}

export type UserChanges = Partial<Pick<User, 'name' | 'role' | 'active' | 'permissions'>> & {
  password?: string;
};

const ERRORS: Record<string, string> = {
  'invalid-username':
    'El usuario debe tener de 3 a 32 letras minúsculas, números, puntos, guiones o guiones bajos.',
  'invalid-name': 'Escribe el nombre, de hasta 60 caracteres.',
  'invalid-password': `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`,
  'invalid-role': 'Elige si es administrador o empleado.',
  'invalid-permissions': 'Elige qué puede hacer en cada sección.',
  taken: 'Ya hay un usuario con ese nombre. Elige otro.',
  'last-admin': 'Debe quedar al menos un administrador activo.',
  self: 'No puedes cambiar tu propio rol ni desactivarte.',
  'not-found': 'Ese usuario ya no existe.',
  'wrong-password': 'La contraseña actual no es correcta.',
};

/** What to tell the person when the service refuses a change to the users. */
export function userError(code: string): string {
  return ERRORS[code] ?? 'No se pudo guardar. Revisa los datos e inténtalo de nuevo.';
}
