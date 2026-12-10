import { Routes } from '@angular/router';

export const DISCOUNTS_ROUTES: Routes = [
  {
    path: '',
    title: 'Descuentos | Ilusia Ventas',
    loadComponent: () => import('./list/list').then((m) => m.DiscountList),
  },
  {
    path: 'new',
    title: 'Agregar descuento | Ilusia Ventas',
    loadComponent: () => import('./form/form').then((m) => m.DiscountForm),
  },
  {
    path: ':id/edit',
    title: 'Modificar descuento | Ilusia Ventas',
    loadComponent: () => import('./form/form').then((m) => m.DiscountForm),
  },
];
