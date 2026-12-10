import { Routes } from '@angular/router';

export const PURCHASES_ROUTES: Routes = [
  {
    path: '',
    title: 'Entradas de mercancía | Ilusia Ventas',
    loadComponent: () => import('./list/list').then((m) => m.PurchaseList),
  },
  {
    path: 'new',
    title: 'Nueva entrada | Ilusia Ventas',
    loadComponent: () => import('./new-purchase/new-purchase').then((m) => m.NewPurchase),
  },
  {
    path: ':id',
    title: 'Detalle de la entrada | Ilusia Ventas',
    loadComponent: () => import('./detail/detail').then((m) => m.PurchaseDetail),
  },
];
