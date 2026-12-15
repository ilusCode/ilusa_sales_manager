import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { SummaryItem } from '../../ui/summary-item';
import { EmptyState } from '../../ui/empty-state';
import { SearchInput } from '../../ui/search-input';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { dayOf } from '../../day';
import { InventoryTabs } from '../../inventory/tabs/tabs';
import { Pagination } from '../../pagination/pagination';
import { Paginator } from '../../pagination/paginator';
import { ProductName } from '../../product-name';
import { RowLink } from '../../row-link';
import { countItems, sum } from '../../sales/sale';
import { normalize, truncate } from '../../text';
import { Today } from '../../today.service';
import { Purchase } from '../purchase';
import { PurchasesService } from '../purchases.service';
import { Can } from '../../users/access';

@Component({
  selector: 'app-purchase-list',
  imports: [
    Can,
    SummaryItem,
    EmptyState,
    SearchInput,
    IconButton,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    InventoryTabs,
    Pagination,
    ProductName,
    RouterLink,
    RowLink,
  ],
  templateUrl: './list.html',
  styleUrl: '../../sales/list/list.scss',
})
export class PurchaseList {
  private readonly today = inject(Today).day;
  protected readonly purchases = inject(PurchasesService).purchases;
  protected readonly countItems = countItems;
  protected readonly truncate = truncate;
  protected readonly maxNameLength = 50;

  protected readonly search = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly filtered = computed(() => {
    const text = normalize(this.search());
    const from = this.from();
    const to = this.to();
    return this.purchases()
      .filter((p) => {
        const day = dayOf(p.date);
        const products = p.lines.map((l) => `${l.name} ${l.sku}`);
        return (
          (!text || normalize([p.folio, p.supplier, ...products].join(' ')).includes(text)) &&
          (!from || day >= from) &&
          (!to || day <= to)
        );
      })
      .reverse();
  });
  protected readonly paginator = new Paginator(this.filtered, () => [
    this.search(),
    this.from(),
    this.to(),
  ]);

  protected readonly summary = computed(() => {
    const today = this.today();
    const purchases = this.purchases();
    return [
      { name: 'Hoy', ...sumPurchases(purchases.filter((p) => dayOf(p.date) === today)) },
      {
        name: 'Este mes',
        ...sumPurchases(purchases.filter((p) => dayOf(p.date).startsWith(today.slice(0, 7)))),
      },
      { name: 'En esta lista', ...sumPurchases(this.filtered()) },
    ];
  });

  protected clearFilters(): void {
    this.search.set('');
    this.from.set('');
    this.to.set('');
  }
}

/** Canceled ones do not count. */
function sumPurchases(purchases: Purchase[]): { quantity: number; total: number } {
  const valid = purchases.filter((p) => !p.canceledAt);
  return { quantity: valid.length, total: sum(valid.map((p) => p.total)) };
}
