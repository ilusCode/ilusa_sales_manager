import { Routes } from '@angular/router';

export const VENTAS_ROUTES: Routes = [
  {
    path: '',
    title: 'Ventas | Ilusia Ventas',
    loadComponent: () => import('./lista/lista').then((m) => m.ListaVentas),
  },
  {
    path: 'nueva',
    title: 'Nueva venta | Ilusia Ventas',
    loadComponent: () => import('./nueva/nueva').then((m) => m.NuevaVenta),
  },
  {
    path: 'pendientes',
    title: 'Pendientes de pago | Ilusia Ventas',
    loadComponent: () => import('./pendientes/pendientes').then((m) => m.VentasPendientes),
  },
  {
    path: ':id',
    title: 'Detalle de la venta | Ilusia Ventas',
    loadComponent: () => import('./detalle/detalle').then((m) => m.DetalleVenta),
  },
];
