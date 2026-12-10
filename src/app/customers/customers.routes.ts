import { Routes } from '@angular/router';

export const CUSTOMERS_ROUTES: Routes = [
  {
    path: '',
    title: 'Clientes | Ilusia Ventas',
    loadComponent: () => import('./list/list').then((m) => m.CustomerList),
  },
  {
    path: 'new',
    title: 'Agregar cliente | Ilusia Ventas',
    loadComponent: () => import('./form/form').then((m) => m.CustomerForm),
  },
  {
    path: ':id',
    title: 'Detalle del cliente | Ilusia Ventas',
    loadComponent: () => import('./detail/detail').then((m) => m.CustomerDetail),
  },
  {
    path: ':id/edit',
    title: 'Modificar cliente | Ilusia Ventas',
    loadComponent: () => import('./form/form').then((m) => m.CustomerForm),
  },
];
