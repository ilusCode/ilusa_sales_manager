import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Dialog } from '../../ui/dialog';
import { Submission } from '../../data/submission';
import { toCents, PaymentMethod, PAYMENT_METHODS, balance, Sale, subtract } from '../sale';
import { amountDeposited, Order, orderBalance } from '../../orders/order';
import { OrdersService } from '../../orders/orders.service';
import { SalesService } from '../sales.service';
import { nextInstallment } from '../installments';

/** Dialog to record a payment for a pending sale, or a deposit for an order. */
@Component({
  selector: 'app-record-payment',
  imports: [Dialog, CurrencyPipe, DatePipe],
  templateUrl: './record-payment.html',
  styleUrl: './record-payment.scss',
})
export class RecordPayment {
  private readonly sales = inject(SalesService);
  private readonly orders = inject(OrdersService);
  private readonly dialog = viewChild.required<Dialog>('dialog');
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  private readonly id = signal('');
  protected readonly isOrder = signal(false);
  private readonly sale = computed(() => this.sales.get(this.id()));
  private readonly order = computed(() => this.orders.get(this.id()));
  protected readonly target = computed(() => (this.isOrder() ? this.order() : this.sale()));
  protected readonly title = computed(() =>
    this.isOrder() ? 'Registrar anticipo' : 'Registrar pago',
  );
  protected readonly balance = computed(() => {
    const [sale, order] = [this.sale(), this.order()];
    return order ? orderBalance(order) : sale ? balance(sale) : 0;
  });

  protected readonly paymentMethods = Object.entries(PAYMENT_METHODS) as [PaymentMethod, string][];
  protected readonly paymentMethod = signal<PaymentMethod>('cash');
  protected readonly amount = signal(Number.NaN);
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;

  /** The next monthly payment, if the sale is split into them. */
  protected readonly next = computed(() => {
    const sale = this.sale();
    return !this.isOrder() && sale ? nextInstallment(sale) : undefined;
  });
  protected readonly installments = computed(() => this.sale()?.installments);

  /** Suggests paying the whole balance, or what is left of the next monthly payment. */
  open(sale: Sale): void {
    this.isOrder.set(false);
    const next = nextInstallment(sale);
    this.show(sale.id, next ? subtract(next.amount, next.paid) : balance(sale));
  }

  /** Suggests no amount for the first deposit, since it is seldom the whole order. */
  openOrder(order: Order): void {
    this.isOrder.set(true);
    this.show(order.id, amountDeposited(order) ? orderBalance(order) : Number.NaN);
  }

  private show(id: string, amount: number): void {
    this.id.set(id);
    this.paymentMethod.set('cash');
    this.amount.set(amount);
    this.error.set('');
    const field = this.field().nativeElement;
    field.value = Number.isNaN(amount) ? '' : String(amount);
    this.dialog().open();
    field.select();
  }

  protected setAmount(amount: number): void {
    this.amount.set(amount);
    this.error.set('');
  }

  protected close(): void {
    this.dialog().close();
  }

  protected async save(): Promise<void> {
    const cents = toCents(this.amount());
    const invalid = !(cents > 0)
      ? 'Escribe un número mayor que 0.'
      : cents > toCents(this.balance())
        ? 'No puede ser más de lo que falta.'
        : '';
    if (invalid) {
      this.error.set(invalid);
      this.field().nativeElement.focus();
      return;
    }
    const [id, amount, paymentMethod] = [this.id(), this.amount(), this.paymentMethod()];
    const action = () =>
      this.isOrder()
        ? this.orders.recordDeposit(id, { amount, paymentMethod })
        : this.sales.recordPayment(id, amount, paymentMethod);
    if (await this.submission.run(action)) this.close();
  }
}
