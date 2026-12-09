import { Routes } from '@angular/router';

export const INVENTARIO_ROUTES: Routes = [
  {
    path: '',
    title: 'Inventario | Ilusia Ventas',
    loadComponent: () => import('./lista/lista').then((m) => m.Lista),
  },
  {
    path: 'nuevo',
    title: 'Agregar producto | Ilusia Ventas',
    loadComponent: () => import('./formulario/formulario').then((m) => m.Formulario),
  },
  {
    path: ':id',
    title: 'Detalle del producto | Ilusia Ventas',
    loadComponent: () => import('./detalle/detalle').then((m) => m.Detalle),
  },
  {
    path: ':id/editar',
    title: 'Modificar producto | Ilusia Ventas',
    loadComponent: () => import('./formulario/formulario').then((m) => m.Formulario),
  },
];
