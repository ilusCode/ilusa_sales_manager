import {
  CHARGE_METHODS,
  ChargeMethod,
  newRows,
  paidNowOf,
  PaymentRow,
  SplitPayment,
  splitProblem,
} from '../../sales/split-payment/split-payment';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Submission } from '../../data/submission';
import { InventoryService } from '../../inventory/inventory.service';
import { ProductName } from '../../product-name';
import { countItems, subtract } from '../../sales/sale';
import { Today } from '../../today.service';
import { Dialog } from '../../ui/dialog';
import { IconButton } from '../../ui/icon-button';
import { isOpen, Order, pendingLines } from '../order';
import { DeliveryQuote, OrdersService } from '../orders.service';
import { ReservationsService } from '../reservations.service';
import { Can } from '../../users/access';

/**
 * Dialog to hand over what is left of an order, or part of it; what is handed over becomes a sale.
 * Opened with `open(order)`.
 */
@Component({
  selector: 'app-deliver-order',
  imports: [
    Can,
    Dialog,
    IconButton,
    CurrencyPipe,
    DecimalPipe,
    ProductName,
    RouterLink,
    SplitPayment,
  ],
  templateUrl: './deliver-order.html',
  styleUrls: ['../../sales/return-products/return-products.scss', './deliver-order.scss'],
})
export class DeliverOrder {
  private readonly service = inject(OrdersService);
  private readonly inventory = inject(InventoryService);
  private readonly reservations = inject(ReservationsService);
  private readonly clock = inject(Today);
  private readonly dialog = viewChild.required<Dialog>('dialog');

  private readonly id = signal('');
  protected readonly order = computed(() => this.service.get(this.id()));
  private readonly quantities = signal<ReadonlyMap<string, number>>(new Map());

  /** What is left to hand over (`left`), how many can be (`max`) and how many are chosen. */
  protected readonly lines = computed(() => {
    const order = this.order();
    if (!order || !isOpen(order)) return [];
    return pendingLines(order).map((line) => {
      const product = this.inventory.get(line.productId);
      const max = Math.min(line.quantity, Math.max(0, product?.stock ?? 0));
      const quantity = Math.min(this.quantities().get(line.productId) ?? max, max);
      return { ...line, left: line.quantity, max, quantity, removed: !product };
    });
  });
  /** Nothing can be handed over: there is none of what is left. */
  protected readonly blocked = computed(() => this.lines().every((l) => l.max === 0));
  protected readonly items = computed(() => countItems(this.lines()));
  /** `undefined` if nothing is chosen. */
  protected readonly quote = computed((): DeliveryQuote | undefined => {
    const order = this.order();
    if (!order || !this.items()) return undefined;
    try {
      return this.service.deliveryQuote(order, this.chosen());
    } catch {
      return undefined;
    }
  });
  protected readonly rest = computed(() => this.quote()?.rest ?? true);
  /** The orders that would be left short, since what is put aside for them would be used. */
  protected readonly leftShort = computed(() => {
    const [order, quote] = [this.order(), this.quote()];
    return order && quote
      ? this.reservations.leftShort(order, quote.lines).map((o) => o.folio)
      : [];
  });

  protected readonly paymentMethods = Object.entries(CHARGE_METHODS) as [ChargeMethod, string][];
  protected readonly paymentMethod = signal<ChargeMethod>('cash');
  /** The amounts of a combined payment, or what is paid now if the rest is left pending. */
  protected readonly split = signal<PaymentRow[]>([]);
  protected readonly splitProblem = computed(() => {
    const [method, rows, due] = [this.paymentMethod(), this.split(), this.quote()?.due ?? 0];
    if (due <= 0) return '';
    if (method === 'combined') return splitProblem(rows, due, 'combined');
    if (method === 'pending' && paidNowOf(rows).length) return splitProblem(rows, due, 'partial');
    return '';
  });
  /** When what is not handed over is delivered. */
  protected readonly deliveryDate = signal('');
  protected readonly deliveryTime = signal('');
  protected readonly today = this.clock.day;
  protected readonly dateError = computed(() => {
    const day = this.deliveryDate();
    return day && day < this.today() && day !== this.order()?.deliveryDate
      ? 'Elige hoy o un día posterior.'
      : '';
  });
  protected readonly timeError = computed(() => {
    const [day, time, order] = [this.deliveryDate(), this.deliveryTime(), this.order()];
    if (!time || day !== this.today() || `${day}T${time}` >= this.clock.now()) return '';
    return day === order?.deliveryDate && time === order.deliveryTime ? '' : 'Esa hora ya pasó.';
  });

  protected readonly subtract = subtract;
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;

  open(order: Order): void {
    this.id.set(order.id);
    this.quantities.set(new Map());
    this.paymentMethod.set('cash');
    this.split.set([]);
    this.deliveryDate.set(order.deliveryDate ?? '');
    this.deliveryTime.set(order.deliveryTime ?? '');
    this.clock.refresh();
    this.error.set('');
    this.dialog().open();
  }

  protected close(): void {
    this.dialog().close();
  }

  protected change(productId: string, quantity: number): void {
    this.error.set('');
    this.quantities.update((q) => new Map(q).set(productId, quantity));
  }

  protected choose(method: ChargeMethod): void {
    this.paymentMethod.set(method);
    this.split.set(
      method === 'combined' ? newRows('combined') : method === 'pending' ? newRows('partial') : [],
    );
  }

  /** Without a date, it cannot have a time. */
  protected setDate(day: string): void {
    this.deliveryDate.set(day);
    if (!day) this.deliveryTime.set('');
  }

  private chosen() {
    return this.lines().map(({ productId, quantity }) => ({ productId, quantity }));
  }

  protected async save(): Promise<void> {
    if (!this.items()) {
      this.error.set('Elige cuántos artículos se entregan.');
      return;
    }
    if (!this.rest() && (this.dateError() || this.timeError())) return;
    if (this.splitProblem()) return;
    const method = this.paymentMethod();
    const due = (this.quote()?.due ?? 0) > 0;
    const action = () =>
      this.service.deliver(this.id(), {
        // Several methods at once are payments of a sale that ends up paid.
        paymentMethod: method === 'combined' ? 'pending' : method,
        ...(due && { paidNow: paidNowOf(this.split()) }),
        lines: this.chosen(),
        ...(!this.rest() && {
          deliveryDate: this.deliveryDate() || undefined,
          deliveryTime: (this.deliveryDate() && this.deliveryTime()) || undefined,
        }),
      });
    if (await this.submission.run(action, 'entregar')) this.close();
  }
}
