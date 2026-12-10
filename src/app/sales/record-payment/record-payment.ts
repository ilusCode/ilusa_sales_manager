import { CurrencyPipe } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Submission } from '../../data/submission';
import { Icon } from '../../icon';
import { toCents, PaymentMethod, PAYMENT_METHODS, balance, Sale } from '../sale';
import { SalesService } from '../sales.service';

/** Dialog to record a payment for a pending sale. Opened with `open(sale)`. */
@Component({
  selector: 'app-record-payment',
  imports: [CurrencyPipe, Icon],
  templateUrl: './record-payment.html',
  styleUrl: './record-payment.scss',
})
export class RecordPayment {
  private readonly sales = inject(SalesService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  private readonly id = signal('');
  protected readonly sale = computed(() => this.sales.get(this.id()));
  protected readonly balance = computed(() => {
    const sale = this.sale();
    return sale ? balance(sale) : 0;
  });

  protected readonly paymentMethods = Object.entries(PAYMENT_METHODS) as [PaymentMethod, string][];
  protected readonly paymentMethod = signal<PaymentMethod>('cash');
  protected readonly amount = signal(NaN);
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;

  /** Suggests paying the whole balance. */
  open(sale: Sale): void {
    this.id.set(sale.id);
    this.paymentMethod.set('cash');
    this.amount.set(balance(sale));
    this.error.set('');
    const field = this.field().nativeElement;
    field.value = String(balance(sale));
    this.dialog().nativeElement.showModal();
    field.select();
  }

  protected setAmount(amount: number): void {
    this.amount.set(amount);
    this.error.set('');
  }

  protected close(): void {
    this.dialog().nativeElement.close();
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
    const action = () => this.sales.recordPayment(this.id(), this.amount(), this.paymentMethod());
    if (await this.submission.run(action)) this.close();
  }
}
