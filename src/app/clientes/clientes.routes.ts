import { Routes } from '@angular/router';

export const CLIENTES_ROUTES: Routes = [
  {
    path: '',
    title: 'Clientes | Ilusia Ventas',
    loadComponent: () => import('./lista/lista').then((m) => m.ListaClientes),
  },
  {
    path: 'nuevo',
    title: 'Agregar cliente | Ilusia Ventas',
    loadComponent: () => import('./formulario/formulario').then((m) => m.FormularioCliente),
  },
  {
    path: ':id/editar',
    title: 'Modificar cliente | Ilusia Ventas',
    loadComponent: () => import('./formulario/formulario').then((m) => m.FormularioCliente),
  },
];
