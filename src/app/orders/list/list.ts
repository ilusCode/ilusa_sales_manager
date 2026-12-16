import { ReservationsService } from '../reservations.service';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { SummaryItem } from '../../ui/summary-item';
import { EmptyState } from '../../ui/empty-state';
import { SearchInput } from '../../ui/search-input';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { Submission } from '../../data/submission';
import { Icon } from '../../icon';
import { Pagination } from '../../pagination/pagination';
import { Paginator } from '../../pagination/paginator';
import { ProductName } from '../../product-name';
import { RowLink } from '../../row-link';
import { sum } from '../../sales/sale';
import { normalize, truncate } from '../../text';
import { Today } from '../../today.service';
import { CancelOrder } from '../cancel-order/cancel-order';
import { ContactList } from '../contact-list/contact-list';
import { DeliverOrder } from '../deliver-order/deliver-order';
import { byDeliveryDate, deliveryStatus } from '../delivery';
import { DeliveryBadge } from '../delivery-badge';
import { isOpen, Order, ORDER_STATUSES, orderBalance, orderStatus, pendingTotal } from '../order';
import { OrderMessageLink } from '../order-message-link';
import { OrdersService } from '../orders.service';
import { OrderStatusBadge } from '../status-badge';
import { Can } from '../../users/access';

const FILTERS = { open: 'Por entregar', ...ORDER_STATUSES, all: 'Todos los pedidos' } as const;

type Filter = keyof typeof FILTERS;

@Component({
  selector: 'app-order-list',
  imports: [
    Can,
    CancelOrder,
    SummaryItem,
    EmptyState,
    SearchInput,
    IconButton,
    ContactList,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    DeliverOrder,
    DeliveryBadge,
    Icon,
    OrderMessageLink,
    OrderStatusBadge,
    Pagination,
    ProductName,
    RouterLink,
    RowLink,
  ],
  templateUrl: './list.html',
  styleUrls: ['../../sales/list/list.scss', './list.scss'],
})
export class OrderList {
  private readonly service = inject(OrdersService);
  private readonly reservations = inject(ReservationsService);
  private readonly now = inject(Today).now;
  protected readonly orders = this.service.orders;

  protected readonly filters = Object.entries(FILTERS) as [Filter, string][];
  protected readonly filter = signal<string>('open');
  protected readonly search = signal('');
  private readonly open = computed(() => this.orders().filter(isOpen));
  /** The most urgent ones go first; the ones that are over, from newest to oldest. */
  protected readonly filtered = computed(() => {
    const text = normalize(this.search());
    const filter = this.filter();
    const over = this.orders().filter((o) => !isOpen(o));
    return [...this.open().sort(byDeliveryDate), ...over.reverse()].filter(
      (o) =>
        (filter === 'all' || (filter === 'open' ? isOpen(o) : orderStatus(o) === filter)) &&
        (!text ||
          normalize(
            [o.folio, o.customer.name, ...o.lines.map((l) => `${l.name} ${l.sku}`)].join(' '),
          ).includes(text)),
    );
  });
  protected readonly paginator = new Paginator(this.filtered, () => [this.search(), this.filter()]);

  protected readonly summary = computed(() => {
    const open = this.open();
    const late = open.filter((o) => deliveryStatus(o, this.now()) === 'overdue');
    return [
      { name: 'Por entregar', ...sumOrders(open, pendingTotal) },
      { name: 'Atrasados', ...sumOrders(late, pendingTotal) },
      { name: 'Falta por cobrar', ...sumOrders(open, orderBalance) },
    ];
  });

  protected readonly submission = new Submission();
  protected readonly isOpen = isOpen;
  protected readonly orderBalance = orderBalance;
  protected readonly truncate = truncate;
  protected readonly maxNameLength = 50;

  /** `Falta mercancía: Taza (3), Plato (1)`; empty if there is enough. */
  protected missingText(order: Order): string {
    if (!isOpen(order)) return '';
    const missing = this.reservations.shortages(order).map((m) => `${m.name} (${m.quantity})`);
    return missing.length ? `Falta mercancía: ${missing.join(', ')}` : '';
  }

  protected setReady(order: Order): void {
    void this.submission.run(() => this.service.setReady(order.id, !order.readyAt));
  }

  protected clearFilters(): void {
    this.search.set('');
    this.filter.set('all');
  }
}

function sumOrders(
  orders: Order[],
  amount: (order: Order) => number,
): { quantity: number; total: number } {
  const amounts = orders.map(amount).filter((a) => a > 0);
  return { quantity: amounts.length, total: sum(amounts) };
}
