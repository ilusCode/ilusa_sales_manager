import { Routes } from '@angular/router';

export const CASH_ROUTES: Routes = [
  {
    path: '',
    title: 'Corte de caja | Ilusia Ventas',
    loadComponent: () => import('./list/list').then((m) => m.CashCutList),
  },
  {
    path: ':day',
    title: 'Detalle del corte | Ilusia Ventas',
    loadComponent: () => import('./detail/detail').then((m) => m.CashCutDetail),
  },
];
