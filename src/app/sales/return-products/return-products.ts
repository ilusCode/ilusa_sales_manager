import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Dialog } from '../../ui/dialog';
import { IconButton } from '../../ui/icon-button';
import { Submission } from '../../data/submission';
import { ProductName } from '../../product-name';
import {
  countItems,
  netSale,
  paidWith,
  PAYMENT_METHODS,
  PaymentMethod,
  returnableQuantity,
  Sale,
  suggestedRefund,
  toCents,
  unitPrice,
} from '../sale';
import { SalesService } from '../sales.service';

/** Dialog to return part of a sale that was already paid. Opened with `open(sale)`. */
@Component({
  selector: 'app-return-products',
  imports: [Dialog, IconButton, CurrencyPipe, DecimalPipe, ProductName],
  templateUrl: './return-products.html',
  styleUrl: './return-products.scss',
})
export class ReturnProducts {
  protected readonly unitPrice = unitPrice;
  private readonly sales = inject(SalesService);
  private readonly dialog = viewChild.required<Dialog>('dialog');
  private readonly amountField = viewChild.required<ElementRef<HTMLInputElement>>('amountField');

  private readonly id = signal('');
  protected readonly sale = computed(() => this.sales.get(this.id()));
  private readonly quantities = signal<ReadonlyMap<string, number>>(new Map());
  /** What can still be returned. */
  protected readonly lines = computed(() => {
    const sale = this.sale();
    if (!sale) return [];
    return sale.lines.flatMap((l) => {
      const max = returnableQuantity(sale, l.productId);
      return max ? [{ ...l, max, quantity: this.quantities().get(l.productId) ?? 0 }] : [];
    });
  });
  protected readonly items = computed(() => countItems(this.lines()));
  protected readonly max = computed(() => {
    const sale = this.sale();
    return sale ? netSale(sale) : 0;
  });
  private readonly suggested = computed(() => {
    const sale = this.sale();
    return sale ? suggestedRefund(sale, this.quantities()) : 0;
  });
  /** What the user typed, instead of what is suggested. */
  private readonly typed = signal<number | undefined>(undefined);
  protected readonly amount = computed(() => this.typed() ?? this.suggested());

  protected readonly paymentMethods = Object.entries(PAYMENT_METHODS) as [PaymentMethod, string][];
  protected readonly paymentMethod = signal<PaymentMethod>('cash');
  protected readonly restock = signal(true);
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;

  open(sale: Sale): void {
    this.id.set(sale.id);
    this.quantities.set(new Map());
    this.typed.set(undefined);
    const [method] = paidWith(sale);
    this.paymentMethod.set(method === 'pending' ? 'cash' : method);
    this.restock.set(true);
    this.error.set('');
    this.dialog().open();
  }

  protected close(): void {
    this.dialog().close();
  }

  protected change(productId: string, quantity: number): void {
    this.error.set('');
    this.typed.set(undefined);
    this.quantities.update((q) => new Map(q).set(productId, quantity));
  }

  protected setAmount(amount: number): void {
    this.error.set('');
    this.typed.set(amount);
  }

  protected isNumber(value: number): boolean {
    return !Number.isNaN(value);
  }

  protected async save(): Promise<void> {
    if (!this.items()) {
      this.error.set('Elige cuántos artículos regresan.');
      return;
    }
    const amount = this.amount();
    if (!(amount >= 0) || toCents(amount) > toCents(this.max())) {
      this.error.set(
        amount >= 0 ? 'No puede ser más de lo que pagó.' : 'Escribe cuánto dinero se devuelve.',
      );
      this.amountField().nativeElement.focus();
      return;
    }
    const quantities = new Map(
      this.lines()
        .filter((l) => l.quantity)
        .map((l) => [l.productId, l.quantity]),
    );
    const action = () =>
      this.sales.returnProducts(this.id(), {
        quantities,
        amount,
        paymentMethod: this.paymentMethod(),
        restock: this.restock(),
      });
    if (await this.submission.run(action)) this.close();
  }
}
