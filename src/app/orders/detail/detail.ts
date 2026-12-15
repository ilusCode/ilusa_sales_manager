import { ReservationsService } from '../reservations.service';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID, signal, viewChild } from '@angular/core';
import { Dialog } from '../../ui/dialog';
import { BackLink } from '../../ui/back-link';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { CategoriesService } from '../../categories/categories.service';
import { CustomersService } from '../../customers/customers.service';
import { Submission } from '../../data/submission';
import { Receipt } from '../../downloads/receipt/receipt';
import { Ticket } from '../../downloads/ticket';
import { Icon, IconName } from '../../icon';
import { ImagesService } from '../../images/images.service';
import { ProductImage } from '../../images/product-image/product-image';
import { InventoryService } from '../../inventory/inventory.service';
import { ProductName } from '../../product-name';
import { RowLink } from '../../row-link';
import { RecordPayment } from '../../sales/record-payment/record-payment';
import {
  discountText,
  amount,
  countItems,
  Payment,
  PAYMENT_METHODS,
  subtract,
  unitPrice,
} from '../../sales/sale';
import { Today } from '../../today.service';
import { DeliverOrder } from '../deliver-order/deliver-order';
import { momentText, nextReminder, unanswered } from '../contact';
import { needsReminder } from '../delivery';
import { DeliveryBadge } from '../delivery-badge';
import {
  amountLeftDeposited,
  deliveredAmount,
  deliveredQuantity,
  depositsLeft,
  isOpen,
  Order,
  orderBalance,
  OrderDelivery,
  pendingTotal,
} from '../order';
import { OrderMessageLink } from '../order-message-link';
import { orderTicket } from '../order-ticket';
import { OrdersService } from '../orders.service';
import { RecordContact } from '../record-contact/record-contact';
import { Can } from '../../users/access';

@Component({
  selector: 'app-order-detail',
  imports: [
    Can,
    Dialog,
    BackLink,
    IconButton,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    DeliverOrder,
    DeliveryBadge,
    Icon,
    OrderMessageLink,
    ProductImage,
    ProductName,
    Receipt,
    RecordContact,
    RecordPayment,
    RouterLink,
    RowLink,
  ],
  templateUrl: './detail.html',
  styleUrls: ['../../sales/detail/detail.scss', './detail.scss'],
})
export class OrderDetail {
  protected readonly unitPrice = unitPrice;
  protected readonly discountText = discountText;
  private readonly locale = inject(LOCALE_ID);
  private readonly now = inject(Today).now;
  private readonly service = inject(OrdersService);
  private readonly reservations = inject(ReservationsService);
  private readonly categories = inject(CategoriesService);
  private readonly customers = inject(CustomersService);
  private readonly inventory = inject(InventoryService);
  private readonly dialog = viewChild.required<Dialog>('dialog');
  private readonly depositDialog = viewChild.required<Dialog>('depositDialog');
  protected readonly images = inject(ImagesService);

  readonly id = input.required<string>();
  protected readonly order = computed(() => this.service.get(this.id()));
  /** How many of each product cannot be delivered yet. */
  protected readonly missing = computed(() => {
    const order = this.order();
    const missing = order && isOpen(order) ? this.reservations.shortages(order) : [];
    return new Map(missing.map((m) => [m.productId, m]));
  });

  protected readonly amount = amount;
  protected readonly amountLeftDeposited = amountLeftDeposited;
  protected readonly deliveredAmount = deliveredAmount;
  protected readonly deliveredQuantity = deliveredQuantity;
  protected readonly pendingTotal = pendingTotal;
  protected readonly countItems = countItems;
  protected readonly isOpen = isOpen;
  protected readonly orderBalance = orderBalance;
  protected readonly paymentNames = PAYMENT_METHODS;
  protected readonly subtract = subtract;

  protected readonly needsReminder = computed(() => {
    const order = this.order();
    return !!order && needsReminder(order, this.now());
  });

  /** When the next reminder to contact who did not answer is; empty if there is none. */
  protected readonly nextReminder = computed(() => {
    const order = this.order();
    const attempt = order && unanswered(order);
    return attempt ? momentText(nextReminder(attempt, this.now()), this.now(), this.locale) : '';
  });

  protected readonly readySubmission = new Submission();
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;
  protected readonly depositToRemove = signal<Payment | undefined>(undefined);
  /** Whether the deposits are given back when it is canceled. */
  protected readonly refund = signal(true);

  /** Its category's icon, in case it has no image. */
  protected icon(productId: string): IconName {
    const product = this.inventory.get(productId);
    return product ? this.categories.icon(product.category) : 'tag';
  }

  protected countDelivered(order: Order): number {
    return order.lines.reduce((total, l) => total + deliveredQuantity(order, l.productId), 0);
  }

  /** `6 × Taza, 2 × Plato` */
  protected deliveredText(order: Order, delivery: OrderDelivery): string {
    return delivery.lines
      .map(({ productId, quantity }) => {
        const name = order.lines.find((l) => l.productId === productId)?.name ?? '';
        return `${quantity} × ${name}`;
      })
      .join(', ');
  }

  /** Only a deposit that has not gone to the sale of a delivery. */
  protected canRemove(order: Order, deposit: Payment): boolean {
    return depositsLeft(order).find((d) => d.id === deposit.id)?.amount === deposit.amount;
  }

  protected exists(productId: string): boolean {
    return !!this.inventory.get(productId);
  }

  protected customerExists(id: string): boolean {
    return !!this.customers.get(id);
  }

  protected ticket(order: Order): Ticket {
    return orderTicket(order, this.locale);
  }

  protected setReady(order: Order): void {
    void this.readySubmission.run(() => this.service.setReady(order.id, !order.readyAt));
  }

  protected undoContact(order: Order): void {
    void this.readySubmission.run(() => this.service.undoContact(order.id));
  }

  protected confirm(): void {
    this.refund.set(true);
    this.error.set('');
    this.dialog().open();
  }

  protected close(): void {
    this.dialog().close();
  }

  protected async cancel(): Promise<void> {
    const action = () => this.service.cancel(this.id(), this.refund());
    if (await this.submission.run(action, 'cancelar')) this.close();
  }

  protected confirmRemove(deposit: Payment): void {
    this.depositToRemove.set(deposit);
    this.error.set('');
    this.depositDialog().open();
  }

  protected closeDepositDialog(): void {
    this.depositDialog().close();
  }

  protected async removeDeposit(): Promise<void> {
    const deposit = this.depositToRemove();
    if (!deposit) return;
    const action = () => this.service.removeDeposit(this.id(), deposit.id);
    if (await this.submission.run(action, 'quitar')) this.closeDepositDialog();
  }
}
