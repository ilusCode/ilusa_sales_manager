import { CurrencyPipe, DatePipe, DecimalPipe, formatDate } from '@angular/common';
import { Component, computed, inject, LOCALE_ID, signal } from '@angular/core';
import { SummaryItem } from '../../ui/summary-item';
import { EmptyState } from '../../ui/empty-state';
import { SearchInput } from '../../ui/search-input';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { Ticket } from '../../downloads/ticket';
import { Receipt } from '../../downloads/receipt/receipt';
import { Icon } from '../../icon';
import { ProductName } from '../../product-name';
import { Pagination } from '../../pagination/pagination';
import { Paginator } from '../../pagination/paginator';
import { RowLink } from '../../row-link';
import { normalize, truncate } from '../../text';
import { saleTicket } from '../sale-ticket';
import { SalesTabs } from '../tabs/tabs';
import {
  discountText,
  SALE_PAYMENT_METHODS,
  SalePaymentMethod,
  amountReturned,
  netSale,
  balance,
  NO_CUSTOMER,
  sumSales,
  paidWith,
  Sale,
} from '../sale';
import { SalesService } from '../sales.service';
import { Can } from '../../users/access';

@Component({
  selector: 'app-sale-list',
  imports: [
    Can,
    SummaryItem,
    EmptyState,
    SearchInput,
    IconButton,
    Receipt,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    Icon,
    ProductName,
    Pagination,
    SalesTabs,
    RouterLink,
    RowLink,
  ],
  templateUrl: './list.html',
  styleUrl: './list.scss',
})
export class SaleList {
  protected readonly discountText = discountText;
  private readonly locale = inject(LOCALE_ID);
  protected readonly sales = inject(SalesService).sales;
  protected readonly paidWith = paidWith;
  protected readonly netSale = netSale;
  protected readonly amountReturned = amountReturned;
  protected readonly paymentNames = SALE_PAYMENT_METHODS;
  protected readonly truncate = truncate;
  protected readonly maxNameLength = 50;
  protected readonly noCustomer = NO_CUSTOMER;
  protected readonly paymentMethods = Object.entries(SALE_PAYMENT_METHODS) as [
    SalePaymentMethod,
    string,
  ][];

  protected readonly search = signal('');
  protected readonly paymentMethod = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');

  protected readonly filtered = computed(() => {
    const text = normalize(this.search());
    const paymentMethod = this.paymentMethod();
    const from = this.from();
    const to = this.to();
    return this.sales()
      .filter((v) => {
        const day = this.day(v.date);
        const content = [
          v.folio,
          v.customer?.name ?? NO_CUSTOMER,
          ...v.lines.map((l) => `${l.name} ${l.sku}`),
        ].join(' ');
        return (
          (!text || normalize(content).includes(text)) &&
          (!paymentMethod || wasPaidWith(v, paymentMethod)) &&
          (!from || day >= from) &&
          (!to || day <= to)
        );
      })
      .reverse();
  });

  protected readonly paginator = new Paginator(this.filtered, () => [
    this.search(),
    this.paymentMethod(),
    this.from(),
    this.to(),
  ]);

  protected readonly summary = computed(() => {
    const today = this.day(new Date());
    const sales = this.sales();
    return [
      { name: 'Hoy', ...sumSales(sales.filter((v) => this.day(v.date) === today)) },
      {
        name: 'Este mes',
        ...sumSales(sales.filter((v) => this.day(v.date).startsWith(today.slice(0, 7)))),
      },
      { name: 'En esta lista', ...sumSales(this.filtered()) },
    ];
  });

  protected ticket(sale: Sale): Ticket {
    return saleTicket(sale, this.locale);
  }

  protected clearFilters(): void {
    this.search.set('');
    this.paymentMethod.set('');
    this.from.set('');
    this.to.set('');
  }

  private day(date: string | Date): string {
    return formatDate(date, 'yyyy-MM-dd', this.locale);
  }
}

/** `pending` are the ones still owed. */
function wasPaidWith(sale: Sale, method: string): boolean {
  if (method === 'pending') return balance(sale) > 0;
  return sale.paymentMethod === method || !!sale.payments?.some((p) => p.paymentMethod === method);
}
