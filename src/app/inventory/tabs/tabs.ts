import { Component, computed, inject } from '@angular/core';
import { ShoppingList } from '../../purchases/shopping-list.service';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** To switch between the products, the merchandise received and what is to be bought. */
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
      <a
        routerLink="/inventory/shopping-list"
        routerLinkActive="active"
        ariaCurrentWhenActive="page"
        >Lista de compras ({{ count() }})</a
      >
    </nav>
  `,
  styleUrl: '../../tabs.scss',
})
export class InventoryTabs {
  private readonly shoppingList = inject(ShoppingList).items;
  protected readonly count = computed(() => this.shoppingList().length);
}
