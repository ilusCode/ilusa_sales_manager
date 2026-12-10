import { Routes } from '@angular/router';

export const DESCUENTOS_ROUTES: Routes = [
  {
    path: '',
    title: 'Descuentos | Ilusia Ventas',
    loadComponent: () => import('./lista/lista').then((m) => m.ListaDescuentos),
  },
  {
    path: 'nuevo',
    title: 'Agregar descuento | Ilusia Ventas',
    loadComponent: () => import('./formulario/formulario').then((m) => m.FormularioDescuento),
  },
  {
    path: ':id/editar',
    title: 'Modificar descuento | Ilusia Ventas',
    loadComponent: () => import('./formulario/formulario').then((m) => m.FormularioDescuento),
  },
];
