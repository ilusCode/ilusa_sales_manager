import { Routes } from '@angular/router';
import { allowed } from '../users/access';
import { OrderDraft } from './order-draft.service';

export const ORDERS_ROUTES: Routes = [
  {
    path: '',
    title: 'Pedidos | Ilusia',
    loadComponent: () => import('./list/list').then((m) => m.OrderList),
  },
  {
    path: 'new',
    canMatch: [allowed('orders', 'edit')],
    title: 'Nuevo pedido | Ilusia',
    loadComponent: () => import('./form/form').then((m) => m.OrderForm),
  },
  {
    path: ':id',
    title: 'Detalle del pedido | Ilusia',
    loadComponent: () => import('./detail/detail').then((m) => m.OrderDetail),
  },
  {
    path: ':id/edit',
    canMatch: [allowed('orders', 'edit')],
    title: 'Modificar pedido | Ilusia',
    // Its own draft, so the new order being put together is not lost.
    providers: [OrderDraft],
    loadComponent: () => import('./form/form').then((m) => m.OrderForm),
  },
];
