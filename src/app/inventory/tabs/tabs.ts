import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** To switch between the products and the merchandise received. */
@Component({
  selector: 'app-inventory-tabs',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav aria-label="Inventario">
      <a
        routerLink="/inventory"
        routerLinkActive="active"
        ariaCurrentWhenActive="page"
        [routerLinkActiveOptions]="{ exact: true }"
        >Productos</a
      >
      <a routerLink="/inventory/purchases" routerLinkActive="active" ariaCurrentWhenActive="page"
        >Entradas de mercancía</a
      >
    </nav>
  `,
  styleUrl: '../../tabs.scss',
})
export class InventoryTabs {}
