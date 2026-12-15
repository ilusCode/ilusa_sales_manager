import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID, signal, viewChild } from '@angular/core';
import { Dialog } from '../../ui/dialog';
import { BackLink } from '../../ui/back-link';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { CategoriesService } from '../../categories/categories.service';
import { CustomersService } from '../../customers/customers.service';
import { Submission } from '../../data/submission';
import { Ticket } from '../../downloads/ticket';
import { Receipt } from '../../downloads/receipt/receipt';
import { Icon, IconName } from '../../icon';
import { ProductImage } from '../../images/product-image/product-image';
import { ImagesService } from '../../images/images.service';
import { InventoryService } from '../../inventory/inventory.service';
import { ProductName } from '../../product-name';
import { RowLink } from '../../row-link';
import { DueBadge } from '../due-badge';
import { DueDate } from '../due-date/due-date';
import { ReminderLink } from '../reminder-link';
import { saleTicket } from '../sale-ticket';
import { Installment, installments, nextInstallment } from '../installments';
import { EditProducts } from '../edit-products/edit-products';
import { RecordPayment } from '../record-payment/record-payment';
import {
  discountText,
  countItems,
  PAYMENT_METHODS,
  amount,
  Payment,
  amountPaid,
  subtract,
  balance,
  NO_CUSTOMER,
  amountReturned,
  canReturn,
  netSale,
  returnableQuantity,
  returnedQuantity,
  SaleReturn,
  paymentText,
  Sale,
  toCents,
  unitPrice,
} from '../sale';
import { Today } from '../../today.service';
import { ReturnProducts } from '../return-products/return-products';
import { SalesService } from '../sales.service';
import { Can } from '../../users/access';

@Component({
  selector: 'app-sale-detail',
  imports: [
    Can,
    Dialog,
    BackLink,
    IconButton,
    Receipt,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    Icon,
    ProductImage,
    ProductName,
    DueBadge,
    DueDate,
    EditProducts,
    RecordPayment,
    ReminderLink,
    ReturnProducts,
    RouterLink,
    RowLink,
  ],
  templateUrl: './detail.html',
  styleUrl: './detail.scss',
})
export class SaleDetail {
  protected readonly unitPrice = unitPrice;
  protected readonly discountText = discountText;
  private readonly locale = inject(LOCALE_ID);
  private readonly sales = inject(SalesService);
  private readonly categories = inject(CategoriesService);
  private readonly customers = inject(CustomersService);
  private readonly inventory = inject(InventoryService);
  private readonly dialog = viewChild.required<Dialog>('dialog');
  private readonly paymentDialog = viewChild.required<Dialog>('paymentDialog');

  protected readonly images = inject(ImagesService);
  private readonly today = inject(Today).day;

  readonly id = input.required<string>();
  protected readonly sale = computed(() => this.sales.get(this.id()));
  /** The sale whose products are being changed; only while it is pending. */
  protected readonly editingId = signal('');
  protected readonly editing = computed(() => {
    const sale = this.sale();
    return !!sale && sale.id === this.editingId() && balance(sale) > 0;
  });
  protected readonly paymentNames = PAYMENT_METHODS;
  protected readonly paymentText = paymentText;
  protected readonly amountPaid = amountPaid;
  protected readonly installments = installments;
  protected readonly nextInstallment = nextInstallment;
  protected readonly balance = balance;
  protected readonly noCustomer = NO_CUSTOMER;
  protected readonly amount = amount;
  protected readonly amountReturned = amountReturned;
  protected readonly canReturn = canReturn;
  protected readonly netSale = netSale;
  protected readonly returnedQuantity = returnedQuantity;
  protected readonly subtract = subtract;
  protected readonly countItems = countItems;
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;
  protected readonly paymentToRemove = signal<Payment | undefined>(undefined);

  protected allReturned(sale: Sale): boolean {
    return sale.lines.every((l) => returnableQuantity(sale, l.productId) === 0);
  }

  /** The products of a return, with their names. */
  protected returnedLines(sale: Sale, { lines }: SaleReturn) {
    return lines.map((l) => ({
      ...l,
      name: sale.lines.find((s) => s.productId === l.productId)?.name ?? '',
    }));
  }

  /** Its category's icon, in case it has no image. */
  protected icon(productId: string): IconName {
    const product = this.inventory.get(productId);
    return product ? this.categories.icon(product.category) : 'tag';
  }

  protected ticket(sale: Sale): Ticket {
    return saleTicket(sale, this.locale);
  }

  protected exists(productId: string): boolean {
    return !!this.inventory.get(productId);
  }

  protected customerExists(id: string): boolean {
    return !!this.customers.get(id);
  }

  protected confirm(): void {
    this.error.set('');
    this.dialog().open();
  }

  protected close(): void {
    this.dialog().close();
  }

  protected confirmRemove(payment: Payment): void {
    this.paymentToRemove.set(payment);
    this.error.set('');
    this.paymentDialog().open();
  }

  protected closePaymentDialog(): void {
    this.paymentDialog().close();
  }

  protected async removePayment(): Promise<void> {
    const payment = this.paymentToRemove();
    if (!payment) return;
    const action = () => this.sales.removePayment(this.id(), payment.id);
    if (await this.submission.run(action, 'quitar')) this.closePaymentDialog();
  }

  /** `Pagado`, `Vencido`, `Pagado en parte`… */
  protected installmentStatus(sale: Sale, { date, amount, paid }: Installment): string {
    if (toCents(paid) >= toCents(amount)) return 'Pagado';
    if (sale.canceledAt) return 'Cancelado';
    if (date < this.today()) return 'Vencido';
    return paid > 0 ? 'Pagado en parte' : 'Por pagar';
  }

  protected async cancel(): Promise<void> {
    const action = () => this.sales.cancel(this.id());
    if (await this.submission.run(action, 'cancelar')) this.close();
  }
}
