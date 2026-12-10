import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Movement, movementsOf } from '../../cash/cash-cut';
import { Icon } from '../../icon';
import { Pagination } from '../../pagination/pagination';
import { Paginator } from '../../pagination/paginator';
import { ProductName } from '../../product-name';
import { RowLink } from '../../row-link';
import { byDueDate } from '../../sales/due';
import { DueBadge } from '../../sales/due-badge';
import { RecordPayment } from '../../sales/record-payment/record-payment';
import { ReminderLink } from '../../sales/reminder-link';
import { amountReturned, balance, netSale, PAYMENT_METHODS, sum } from '../../sales/sale';
import { SalesService } from '../../sales/sales.service';
import { truncate } from '../../text';
import { phoneText } from '../customer';
import { CustomersService } from '../customers.service';

const CONCEPTS: Record<Movement['type'], string> = {
  sales: 'Venta',
  payments: 'Abono',
  refunds: 'Devolución',
};

/** Everything a customer has bought and paid, and what they owe. */
@Component({
  selector: 'app-customer-detail',
  imports: [
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    DueBadge,
    Icon,
    Pagination,
    ProductName,
    RecordPayment,
    ReminderLink,
    RouterLink,
    RowLink,
  ],
  templateUrl: './detail.html',
  styleUrl: './detail.scss',
})
export class CustomerDetail {
  private readonly service = inject(CustomersService);
  private readonly allSales = inject(SalesService).sales;

  readonly id = input.required<string>();
  protected readonly customer = computed(() => this.service.get(this.id()));
  /** From newest to oldest. */
  protected readonly sales = computed(() =>
    this.allSales()
      .filter((s) => s.customer?.id === this.id())
      .reverse(),
  );
  protected readonly pending = computed(() =>
    this.sales()
      .filter((s) => balance(s) > 0)
      .sort(byDueDate),
  );
  protected readonly owed = computed(() => sum(this.pending().map(balance)));
  /** Canceled ones do not count. */
  private readonly valid = computed(() => this.sales().filter((s) => !s.canceledAt));
  protected readonly bought = computed(() => sum(this.valid().map(netSale)));
  protected readonly count = computed(() => this.valid().length);
  protected readonly lastPurchase = computed(() => this.valid()[0]?.date);

  /** What was paid, and returned, from newest to oldest. */
  protected readonly payments = computed(() =>
    this.sales()
      .flatMap((sale) =>
        movementsOf(sale).map(({ date, type, paymentMethod, amount }) => ({
          date,
          sale,
          concept: CONCEPTS[type],
          paymentMethod,
          amount: type === 'refunds' ? -amount : amount,
        })),
      )
      .sort((a, b) => (a.date < b.date ? 1 : -1)),
  );
  protected readonly salesPaginator = new Paginator(this.sales, () => this.id());
  protected readonly paymentsPaginator = new Paginator(this.payments, () => this.id());

  protected readonly balance = balance;
  protected readonly netSale = netSale;
  protected readonly amountReturned = amountReturned;
  protected readonly paymentNames = PAYMENT_METHODS;
  protected readonly phoneText = phoneText;
  protected readonly truncate = truncate;
  protected readonly maxNameLength = 50;
}
