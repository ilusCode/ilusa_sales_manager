import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { SummaryItem } from '../../ui/summary-item';
import { EmptyState } from '../../ui/empty-state';
import { SearchInput } from '../../ui/search-input';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { phoneText } from '../../customers/customer';
import { CustomersService } from '../../customers/customers.service';
import { Pagination } from '../../pagination/pagination';
import { Paginator } from '../../pagination/paginator';
import { RowLink } from '../../row-link';
import { normalize } from '../../text';
import { Today } from '../../today.service';
import { byDueDate, dueStatus } from '../due';
import { DueBadge } from '../due-badge';
import { DueDate } from '../due-date/due-date';
import { ReminderLink } from '../reminder-link';
import { SalesTabs } from '../tabs/tabs';
import { RecordPayment } from '../record-payment/record-payment';
import { amountPaid, balance, sum, Sale } from '../sale';
import { dueDay, nextInstallment } from '../installments';
import { SalesService } from '../sales.service';
import { Can } from '../../users/access';

@Component({
  selector: 'app-pending-sales',
  imports: [
    Can,
    SummaryItem,
    EmptyState,
    SearchInput,
    IconButton,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    DueBadge,
    DueDate,
    Pagination,
    SalesTabs,
    RecordPayment,
    ReminderLink,
    RouterLink,
    RowLink,
  ],
  templateUrl: './pending.html',
  styleUrl: './pending.scss',
})
export class PendingSales {
  private readonly customers = inject(CustomersService);
  private readonly sales = inject(SalesService).sales;

  private readonly today = inject(Today).day;

  /** The most urgent ones to collect go first. */
  protected readonly pending = computed(() =>
    this.sales()
      .filter((v) => balance(v) > 0)
      .sort(byDueDate),
  );
  private readonly overdue = computed(() =>
    this.pending().filter((v) => dueStatus(v, this.today()) === 'overdue'),
  );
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
    { name: 'Vencido', ...sumBalances(this.overdue()) },
    { name: 'En esta lista', ...sumBalances(this.filtered()) },
  ]);

  protected readonly amountPaid = amountPaid;
  protected readonly dueDay = dueDay;
  protected readonly nextInstallment = nextInstallment;
  protected readonly balance = balance;
  protected readonly phoneText = phoneText;

  protected phone(sale: Sale): string | undefined {
    return sale.customer && this.customers.get(sale.customer.id)?.phone;
  }
}

function sumBalances(sales: Sale[]): { quantity: number; total: number } {
  return { quantity: sales.length, total: sum(sales.map(balance)) };
}
