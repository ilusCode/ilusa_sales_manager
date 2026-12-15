import { Routes } from '@angular/router';
import { allowed } from './users/access';
import { onlyAdmins } from './users/users.routes';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Ilusia',
    loadComponent: () => import('./home/home').then((m) => m.Home),
  },
  {
    path: 'inventory',
    canMatch: [allowed('inventory')],
    loadChildren: () => import('./inventory/inventory.routes').then((m) => m.INVENTORY_ROUTES),
  },
  {
    path: 'sales',
    canMatch: [allowed('sales')],
    loadChildren: () => import('./sales/sales.routes').then((m) => m.SALES_ROUTES),
  },
  {
    path: 'orders',
    canMatch: [allowed('orders')],
    loadChildren: () => import('./orders/orders.routes').then((m) => m.ORDERS_ROUTES),
  },
  {
    path: 'discounts',
    canMatch: [allowed('discounts')],
    loadChildren: () => import('./discounts/discounts.routes').then((m) => m.DISCOUNTS_ROUTES),
  },
  {
    path: 'customers',
    canMatch: [allowed('customers')],
    loadChildren: () => import('./customers/customers.routes').then((m) => m.CUSTOMERS_ROUTES),
  },
  {
    path: 'cash',
    canMatch: [allowed('cash')],
    loadChildren: () => import('./cash/cash.routes').then((m) => m.CASH_ROUTES),
  },
  {
    path: 'reports',
    canMatch: [allowed('reports')],
    title: 'Reportes | Ilusia',
    loadComponent: () => import('./reports/reports').then((m) => m.ReportsPage),
  },
  {
    path: 'history',
    canMatch: [allowed('history')],
    title: 'Historial | Ilusia',
    loadComponent: () => import('./history/history').then((m) => m.HistoryPage),
  },
  {
    path: 'backups',
    canMatch: [allowed('backups')],
    title: 'Respaldos | Ilusia',
    loadComponent: () => import('./backups/backups').then((m) => m.BackupsPage),
  },
  {
    path: 'users',
    canMatch: [onlyAdmins],
    loadChildren: () => import('./users/users.routes').then((m) => m.USERS_ROUTES),
  },
  // Without access to the inventory, the guard sends them to the home page.
  { path: '**', redirectTo: 'inventory' },
];
