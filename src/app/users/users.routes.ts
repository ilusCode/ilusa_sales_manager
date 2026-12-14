import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { Api } from '../data/api';

/**
 * Only administrators manage the users; anyone else goes to the home page. On opening the app at
 * that address it waits to know who is signed in.
 */
export const onlyAdmins = async () => {
  const api = inject(Api);
  const home = inject(Router).parseUrl('/');
  const user = api.user() === undefined ? await api.session().catch(() => null) : api.user();
  return user?.role === 'admin' || home;
};

export const USERS_ROUTES: Routes = [
  {
    path: '',
    title: 'Usuarios | Ilusia',
    loadComponent: () => import('./list/list').then((m) => m.UserList),
  },
  {
    path: 'new',
    title: 'Nuevo usuario | Ilusia',
    loadComponent: () => import('./form/form').then((m) => m.UserForm),
  },
  {
    path: ':id/edit',
    title: 'Modificar usuario | Ilusia',
    loadComponent: () => import('./form/form').then((m) => m.UserForm),
  },
];
