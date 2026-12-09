import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'inventario' },
  {
    path: 'inventario',
    loadChildren: () => import('./inventario/inventario.routes').then((m) => m.INVENTARIO_ROUTES),
  },
  { path: '**', redirectTo: 'inventario' },
];
