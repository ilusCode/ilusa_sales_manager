import { Routes } from '@angular/router';
import { allowed } from '../users/access';

export const DISCOUNTS_ROUTES: Routes = [
  {
    path: '',
    title: 'Descuentos | Ilusia',
    loadComponent: () => import('./list/list').then((m) => m.DiscountList),
  },
  {
    path: 'new',
    canMatch: [allowed('discounts', 'edit')],
    title: 'Agregar descuento | Ilusia',
    loadComponent: () => import('./form/form').then((m) => m.DiscountForm),
  },
  {
    path: ':id/edit',
    canMatch: [allowed('discounts', 'edit')],
    title: 'Modificar descuento | Ilusia',
    loadComponent: () => import('./form/form').then((m) => m.DiscountForm),
  },
];
