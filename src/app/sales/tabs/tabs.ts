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
  styleUrl: '../../tabs.scss',
})
export class SalesTabs {
  private readonly sales = inject(SalesService).sales;
  protected readonly pending = computed(() => this.sales().filter((v) => balance(v) > 0).length);
}
