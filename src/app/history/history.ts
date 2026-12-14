import {
  DatePipe,
  formatCurrency,
  formatDate,
  formatNumber,
  NgTemplateOutlet,
} from '@angular/common';
import { Component, computed, inject, LOCALE_ID, signal } from '@angular/core';
import { EmptyState } from '../ui/empty-state';
import { SearchInput } from '../ui/search-input';
import { RouterLink } from '@angular/router';
import { InventoryService } from '../inventory/inventory.service';
import { ProductName } from '../product-name';
import { Pagination } from '../pagination/pagination';
import { Paginator } from '../pagination/paginator';
import { normalize } from '../text';
import { OrdersService } from '../orders/orders.service';
import { SalesService } from '../sales/sales.service';
import { HistoryService } from './history.service';
import { Change, PRODUCT_FIELDS, EntryType, ENTRY_TYPES } from './history-entry';

@Component({
  selector: 'app-history',
  imports: [
    EmptyState,
    SearchInput,
    DatePipe,
    NgTemplateOutlet,
    ProductName,
    Pagination,
    RouterLink,
  ],
  templateUrl: './history.html',
  styleUrl: './history.scss',
})
export class HistoryPage {
  private readonly inventory = inject(InventoryService);
  private readonly sales = inject(SalesService);
  private readonly orders = inject(OrdersService);
  private readonly locale = inject(LOCALE_ID);

  protected readonly entries = inject(HistoryService).entries;
  protected readonly types = Object.entries(ENTRY_TYPES) as [EntryType, string][];
  protected readonly typeNames = ENTRY_TYPES;

  protected readonly search = signal('');
  protected readonly type = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');

  protected readonly filtered = computed(() => {
    const text = normalize(this.search());
    const type = this.type();
    const from = this.from();
    const to = this.to();
    return this.entries()
      .filter((m) => {
        const day = formatDate(m.date, 'yyyy-MM-dd', this.locale);
        return (
          (!text ||
            normalize(
              [m.name, m.sku, m.code, m.sale?.folio, m.order?.folio, m.detail, m.user, m.username]
                .filter(Boolean)
                .join(' '),
            ).includes(text)) &&
          (!type || m.type === type) &&
          (!from || day >= from) &&
          (!to || day <= to)
        );
      })
      .reverse();
  });

  protected readonly paginator = new Paginator(this.filtered, () => [
    this.search(),
    this.type(),
    this.from(),
    this.to(),
  ]);

  protected exists(productId: string | undefined): boolean {
    return !!productId && !!this.inventory.get(productId);
  }

  protected saleExists(id: string | undefined): boolean {
    return !!id && !!this.sales.get(id);
  }

  protected orderExists(id: string | undefined): boolean {
    return !!id && !!this.orders.get(id);
  }

  protected fieldName(field: Change['field']): string {
    return field === 'images' ? 'Imágenes' : PRODUCT_FIELDS[field];
  }

  protected value(field: Change['field'], value: string | number): string {
    if (value === '') return 'vacío';
    if (typeof value === 'string') return value;
    return field === 'cost' || field === 'price'
      ? formatCurrency(value, this.locale, '$', 'MXN')
      : formatNumber(value, this.locale);
  }

  protected clearFilters(): void {
    this.search.set('');
    this.type.set('');
    this.from.set('');
    this.to.set('');
  }
}
