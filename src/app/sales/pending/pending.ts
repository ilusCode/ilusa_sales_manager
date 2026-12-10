import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { phoneText } from '../../customers/customer';
import { CustomersService } from '../../customers/customers.service';
import { Icon } from '../../icon';
import { Pagination } from '../../pagination/pagination';
import { Paginator } from '../../pagination/paginator';
import { RowLink } from '../../row-link';
import { normalize } from '../../text';
import { SalesTabs } from '../tabs/tabs';
import { RecordPayment } from '../record-payment/record-payment';
import { amountPaid, balance, sum, Sale } from '../sale';
import { SalesService } from '../sales.service';

@Component({
  selector: 'app-pending-sales',
  imports: [
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    Icon,
    Pagination,
    SalesTabs,
    RecordPayment,
    RouterLink,
    RowLink,
  ],
  templateUrl: './pending.html',
  styleUrl: './pending.scss',
})
export class PendingSales {
  private readonly customers = inject(CustomersService);
  private readonly sales = inject(SalesService).sales;

  /** Oldest first, since they are the most urgent to collect. */
  protected readonly pending = computed(() => this.sales().filter((v) => balance(v) > 0));
  protected readonly search = signal('');
  protected readonly filtered = computed(() => {
    const text = normalize(this.search());
    return this.pending().filter(
      (v) => !text || normalize(`${v.folio} ${v.customer?.name ?? ''}`).includes(text),
    );
  });
  protected readonly paginator = new Paginator(this.filtered, () => this.search());

  protected readonly summary = computed(() => [
    { name: 'Total por cobrar', ...sumBalances(this.pending()) },
    { name: 'En esta lista', ...sumBalances(this.filtered()) },
  ]);

  protected readonly amountPaid = amountPaid;
  protected readonly balance = balance;
  protected readonly phoneText = phoneText;

  protected phone(sale: Sale): string | undefined {
    return sale.customer && this.customers.get(sale.customer.id)?.phone;
  }
}

function sumBalances(sales: Sale[]): { quantity: number; total: number } {
  return { quantity: sales.length, total: sum(sales.map(balance)) };
}
