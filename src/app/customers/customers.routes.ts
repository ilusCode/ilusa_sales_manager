import { Routes } from '@angular/router';

export const CUSTOMERS_ROUTES: Routes = [
  {
    path: '',
    title: 'Clientes | Ilusia',
    loadComponent: () => import('./list/list').then((m) => m.CustomerList),
  },
  {
    path: 'new',
    title: 'Agregar cliente | Ilusia',
    loadComponent: () => import('./form/form').then((m) => m.CustomerForm),
  },
  {
    path: ':id',
    title: 'Detalle del cliente | Ilusia',
    loadComponent: () => import('./detail/detail').then((m) => m.CustomerDetail),
  },
  {
    path: ':id/edit',
    title: 'Modificar cliente | Ilusia',
    loadComponent: () => import('./form/form').then((m) => m.CustomerForm),
  },
];
