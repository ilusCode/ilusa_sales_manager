import { Routes } from '@angular/router';

export const CASH_ROUTES: Routes = [
  {
    path: '',
    title: 'Corte de caja | Ilusia',
    loadComponent: () => import('./list/list').then((m) => m.CashCutList),
  },
  {
    path: ':day',
    title: 'Detalle del corte | Ilusia',
    loadComponent: () => import('./detail/detail').then((m) => m.CashCutDetail),
  },
];
