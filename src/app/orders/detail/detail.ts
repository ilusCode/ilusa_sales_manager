import { ReservationsService } from '../reservations.service';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  LOCALE_ID,
  signal,
  viewChild,
} from '@angular/core';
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
} from '../../sales/sale';
import { Today } from '../../today.service';
import { DeliverOrder } from '../deliver-order/deliver-order';
import { needsReminder } from '../delivery';
import { DeliveryBadge } from '../delivery-badge';
import { amountDeposited, isOpen, Order, orderBalance } from '../order';
import { OrderMessageLink } from '../order-message-link';
import { orderTicket } from '../order-ticket';
import { OrdersService } from '../orders.service';

@Component({
  selector: 'app-order-detail',
  imports: [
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
    RecordPayment,
    RouterLink,
    RowLink,
  ],
  templateUrl: './detail.html',
  styleUrls: ['../../sales/detail/detail.scss', './detail.scss'],
})
export class OrderDetail {
  protected readonly discountText = discountText;
  private readonly locale = inject(LOCALE_ID);
  private readonly now = inject(Today).now;
  private readonly service = inject(OrdersService);
  private readonly reservations = inject(ReservationsService);
  private readonly categories = inject(CategoriesService);
  private readonly customers = inject(CustomersService);
  private readonly inventory = inject(InventoryService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly depositDialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('depositDialog');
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
  protected readonly amountDeposited = amountDeposited;
  protected readonly countItems = countItems;
  protected readonly isOpen = isOpen;
  protected readonly orderBalance = orderBalance;
  protected readonly paymentNames = PAYMENT_METHODS;
  protected readonly subtract = subtract;

  protected readonly needsReminder = computed(() => {
    const order = this.order();
    return !!order && needsReminder(order, this.now());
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
    this.readySubmission.run(() => this.service.setReady(order.id, !order.readyAt));
  }

  protected setContacted(order: Order, contacted: boolean): void {
    this.readySubmission.run(() => this.service.setContacted(order.id, contacted));
  }

  protected confirm(): void {
    this.refund.set(true);
    this.error.set('');
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected async cancel(): Promise<void> {
    const action = () => this.service.cancel(this.id(), this.refund());
    if (await this.submission.run(action, 'cancelar')) this.close();
  }

  protected confirmRemove(deposit: Payment): void {
    this.depositToRemove.set(deposit);
    this.error.set('');
    this.depositDialog().nativeElement.showModal();
  }

  protected closeDepositDialog(): void {
    this.depositDialog().nativeElement.close();
  }

  protected async removeDeposit(): Promise<void> {
    const deposit = this.depositToRemove();
    if (!deposit) return;
    const action = () => this.service.removeDeposit(this.id(), deposit.id);
    if (await this.submission.run(action, 'quitar')) this.closeDepositDialog();
  }
}
