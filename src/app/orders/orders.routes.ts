import { Routes } from '@angular/router';
import { OrderDraft } from './order-draft.service';

export const ORDERS_ROUTES: Routes = [
  {
    path: '',
    title: 'Pedidos | Ilusia Ventas',
    loadComponent: () => import('./list/list').then((m) => m.OrderList),
  },
  {
    path: 'new',
    title: 'Nuevo pedido | Ilusia Ventas',
    loadComponent: () => import('./form/form').then((m) => m.OrderForm),
  },
  {
    path: ':id',
    title: 'Detalle del pedido | Ilusia Ventas',
    loadComponent: () => import('./detail/detail').then((m) => m.OrderDetail),
  },
  {
    path: ':id/edit',
    title: 'Modificar pedido | Ilusia Ventas',
    // Its own draft, so the new order being put together is not lost.
    providers: [OrderDraft],
    loadComponent: () => import('./form/form').then((m) => m.OrderForm),
  },
];
