import { Routes } from '@angular/router';

export const INVENTORY_ROUTES: Routes = [
  {
    path: '',
    title: 'Inventario | Ilusia',
    loadComponent: () => import('./list/list').then((m) => m.ProductList),
  },
  {
    path: 'new',
    title: 'Agregar producto | Ilusia',
    loadComponent: () => import('./form/form').then((m) => m.ProductForm),
  },
  {
    path: 'purchases',
    loadChildren: () => import('../purchases/purchases.routes').then((m) => m.PURCHASES_ROUTES),
  },
  {
    path: 'shopping-list',
    title: 'Lista de compras | Ilusia',
    loadComponent: () =>
      import('../purchases/shopping-list/shopping-list').then((m) => m.ShoppingListPage),
  },
  {
    path: ':id',
    title: 'Detalle del producto | Ilusia',
    loadComponent: () => import('./detail/detail').then((m) => m.ProductDetail),
  },
  {
    path: ':id/edit',
    title: 'Modificar producto | Ilusia',
    loadComponent: () => import('./form/form').then((m) => m.ProductForm),
  },
];
