import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inventario' },
  {
    path: 'inventario',
    loadChildren: () => import('./inventario/inventario.routes').then((m) => m.INVENTARIO_ROUTES),
  },
  {
    path: 'ventas',
    loadChildren: () => import('./ventas/ventas.routes').then((m) => m.VENTAS_ROUTES),
  },
  {
    path: 'descuentos',
    loadChildren: () => import('./descuentos/descuentos.routes').then((m) => m.DESCUENTOS_ROUTES),
  },
  {
    path: 'clientes',
    loadChildren: () => import('./clientes/clientes.routes').then((m) => m.CLIENTES_ROUTES),
  },
  {
    path: 'historial',
    title: 'Historial | Ilusia Ventas',
    loadComponent: () => import('./historial/historial').then((m) => m.Historial),
  },
  { path: '**', redirectTo: 'inventario' },
];
