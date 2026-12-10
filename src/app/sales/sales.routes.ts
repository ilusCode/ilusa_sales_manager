import { Routes } from '@angular/router';

export const SALES_ROUTES: Routes = [
  {
    path: '',
    title: 'Ventas | Ilusia Ventas',
    loadComponent: () => import('./list/list').then((m) => m.SaleList),
  },
  {
    path: 'new',
    title: 'Nueva venta | Ilusia Ventas',
    loadComponent: () => import('./new-sale/new-sale').then((m) => m.NewSale),
  },
  {
    path: 'pending',
    title: 'Pendientes de pago | Ilusia Ventas',
    loadComponent: () => import('./pending/pending').then((m) => m.PendingSales),
  },
  {
    path: ':id',
    title: 'Detalle de la venta | Ilusia Ventas',
    loadComponent: () => import('./detail/detail').then((m) => m.SaleDetail),
  },
];
