import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { SummaryItem } from '../../ui/summary-item';
import { EmptyState } from '../../ui/empty-state';
import { BackLink } from '../../ui/back-link';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { Movement, movementsOf, orderMovements } from '../../cash/cash-cut';
import { Icon } from '../../icon';
import { Pagination } from '../../pagination/pagination';
import { Paginator } from '../../pagination/paginator';
import { ProductName } from '../../product-name';
import { RowLink } from '../../row-link';
import { byDeliveryDate } from '../../orders/delivery';
import { DeliveryBadge } from '../../orders/delivery-badge';
import { isOpen, orderBalance } from '../../orders/order';
import { OrdersService } from '../../orders/orders.service';
import { OrderStatusBadge } from '../../orders/status-badge';
import { byDueDate } from '../../sales/due';
import { DueBadge } from '../../sales/due-badge';
import { RecordPayment } from '../../sales/record-payment/record-payment';
import { ReminderLink } from '../../sales/reminder-link';
import { amountReturned, balance, netSale, PAYMENT_METHODS, sum } from '../../sales/sale';
import { SalesService } from '../../sales/sales.service';
import { truncate } from '../../text';
import { phoneText } from '../customer';
import { CustomersService } from '../customers.service';
import { Can } from '../../users/access';

const CONCEPTS: Record<Movement['type'], string> = {
  sales: 'Venta',
  payments: 'Abono',
  refunds: 'Devolución',
};

/** Everything a customer has bought and paid, and what they owe. */
@Component({
  selector: 'app-customer-detail',
  imports: [
    Can,
    SummaryItem,
    EmptyState,
    BackLink,
    IconButton,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    DeliveryBadge,
    DueBadge,
    Icon,
    OrderStatusBadge,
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
  private readonly allOrders = inject(OrdersService).orders;

  readonly id = input.required<string>();
  protected readonly customer = computed(() => this.service.get(this.id()));
  /** From newest to oldest. */
  protected readonly sales = computed(() =>
    this.allSales()
      .filter((s) => s.customer?.id === this.id())
      .reverse(),
  );
  private readonly orders = computed(() =>
    this.allOrders().filter((o) => o.customer.id === this.id()),
  );
  protected readonly openOrders = computed(() => this.orders().filter(isOpen).sort(byDeliveryDate));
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
    [
      ...this.sales().flatMap((sale) =>
        toPayments(sale.folio, ['/sales', sale.id], CONCEPTS, movementsOf(sale)),
      ),
      ...this.orders().flatMap((order) =>
        toPayments(
          order.folio,
          ['/orders', order.id],
          { ...CONCEPTS, payments: 'Anticipo' },
          orderMovements(order),
        ),
      ),
    ].sort((a, b) => (a.date < b.date ? 1 : -1)),
  );
  protected readonly salesPaginator = new Paginator(this.sales, () => this.id());
  protected readonly paymentsPaginator = new Paginator(this.payments, () => this.id());

  protected readonly balance = balance;
  protected readonly orderBalance = orderBalance;
  protected readonly netSale = netSale;
  protected readonly amountReturned = amountReturned;
  protected readonly paymentNames = PAYMENT_METHODS;
  protected readonly phoneText = phoneText;
  protected readonly truncate = truncate;
  protected readonly maxNameLength = 50;
}

function toPayments(
  folio: string,
  link: string[],
  concepts: Record<Movement['type'], string>,
  movements: Movement[],
) {
  return movements.map(({ date, type, paymentMethod, amount }) => ({
    date,
    folio,
    link,
    concept: concepts[type],
    paymentMethod,
    amount: type === 'refunds' ? -amount : amount,
  }));
}
