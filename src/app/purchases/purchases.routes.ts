import { Routes } from '@angular/router';
import { allowed } from '../users/access';

export const PURCHASES_ROUTES: Routes = [
  {
    path: '',
    title: 'Entradas de mercancía | Ilusia',
    loadComponent: () => import('./list/list').then((m) => m.PurchaseList),
  },
  {
    path: 'new',
    canMatch: [allowed('inventory', 'edit')],
    title: 'Nueva entrada | Ilusia',
    loadComponent: () => import('./new-purchase/new-purchase').then((m) => m.NewPurchase),
  },
  {
    path: ':id',
    title: 'Detalle de la entrada | Ilusia',
    loadComponent: () => import('./detail/detail').then((m) => m.PurchaseDetail),
  },
];
