import { Routes } from '@angular/router';

export const INVENTORY_ROUTES: Routes = [
  {
    path: '',
    title: 'Inventario | Ilusia Ventas',
    loadComponent: () => import('./list/list').then((m) => m.ProductList),
  },
  {
    path: 'new',
    title: 'Agregar producto | Ilusia Ventas',
    loadComponent: () => import('./form/form').then((m) => m.ProductForm),
  },
  {
    path: 'purchases',
    loadChildren: () => import('../purchases/purchases.routes').then((m) => m.PURCHASES_ROUTES),
  },
  {
    path: ':id',
    title: 'Detalle del producto | Ilusia Ventas',
    loadComponent: () => import('./detail/detail').then((m) => m.ProductDetail),
  },
  {
    path: ':id/edit',
    title: 'Modificar producto | Ilusia Ventas',
    loadComponent: () => import('./form/form').then((m) => m.ProductForm),
  },
];
