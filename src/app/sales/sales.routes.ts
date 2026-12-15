import { Routes } from '@angular/router';
import { allowed } from '../users/access';

export const SALES_ROUTES: Routes = [
  {
    path: '',
    title: 'Ventas | Ilusia',
    loadComponent: () => import('./list/list').then((m) => m.SaleList),
  },
  {
    path: 'new',
    canMatch: [allowed('sales', 'edit')],
    title: 'Nueva venta | Ilusia',
    loadComponent: () => import('./new-sale/new-sale').then((m) => m.NewSale),
  },
  {
    path: 'pending',
    title: 'Pendientes de pago | Ilusia',
    loadComponent: () => import('./pending/pending').then((m) => m.PendingSales),
  },
  {
    path: ':id',
    title: 'Detalle de la venta | Ilusia',
    loadComponent: () => import('./detail/detail').then((m) => m.SaleDetail),
  },
];
