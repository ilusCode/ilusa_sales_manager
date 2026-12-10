import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { balance } from '../sale';
import { SalesService } from '../sales.service';

/** To switch between all sales and the ones pending payment. */
@Component({
  selector: 'app-sales-tabs',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav aria-label="Ventas">
      <a
        routerLink="/sales"
        routerLinkActive="active"
        ariaCurrentWhenActive="page"
        [routerLinkActiveOptions]="{ exact: true }"
        >Todas</a
      >
      <a routerLink="/sales/pending" routerLinkActive="active" ariaCurrentWhenActive="page"
        >Pendientes de pago ({{ pending() }})</a
      >
    </nav>
  `,
  styles: `
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-bottom: 1.5rem;
    }

    a {
      padding: 0.5rem 1rem;
      border: 1px solid var(--border);
      border-radius: 6px;
      background: var(--surface);
      color: var(--text);
      text-decoration: none;

      &.active {
        border-color: var(--accent);
        background: color-mix(in srgb, var(--accent) 12%, transparent);
        color: var(--accent);
        box-shadow: inset 0 0 0 1px var(--accent);
      }
    }
  `,
})
export class SalesTabs {
  private readonly sales = inject(SalesService).sales;
  protected readonly pending = computed(() => this.sales().filter((v) => balance(v) > 0).length);
}
