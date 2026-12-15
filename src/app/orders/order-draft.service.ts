import { computed, inject, Injectable, signal } from '@angular/core';
import { CustomersService } from '../customers/customers.service';
import { InventoryService } from '../inventory/inventory.service';
import { MAX_STOCK } from '../inventory/product';
import { amount, checkQuantity, PaymentMethod, sum, toCents } from '../sales/sale';
import { amountDeposited, deliveredQuantity, Order } from './order';
import { OrdersService } from './orders.service';

/** The order being put together. Kept while visiting other screens, but not on reload. */
@Injectable({ providedIn: 'root' })
export class OrderDraft {
  private readonly customers = inject(CustomersService);
  private readonly inventory = inject(InventoryService);
  private readonly orders = inject(OrdersService);
  private readonly quantities = signal<ReadonlyMap<string, number>>(new Map());

  /** The order being changed, if it is not a new one. */
  readonly original = signal<Order | undefined>(undefined);
  /** The selected customer, or empty. */
  readonly customerId = signal('');
  /** The selected discount, or empty. */
  readonly discountId = signal('');
  /** The day it must be delivered, or empty. */
  readonly deliveryDate = signal('');
  /** The time of that day, or empty. */
  readonly deliveryTime = signal('');
  readonly notes = signal('');
  /** What is paid in advance; `NaN` if it was not entered. Only for new orders. */
  readonly deposit = signal(Number.NaN);
  readonly depositMethod = signal<PaymentMethod>('cash');

  /** `undefined` if none was selected or it has been removed. */
  readonly customer = computed(() => {
    const id = this.customerId();
    const original = this.original()?.customer;
    return this.customers.get(id) ?? (original?.id === id ? original : undefined);
  });

  /** Keeps the prices already agreed on; skips products that have been removed. */
  readonly lines = computed(() =>
    [...this.quantities()].flatMap(([productId, quantity]) => {
      const product = this.inventory.get(productId);
      const source = this.original()?.lines.find((l) => l.productId === productId) ?? product;
      if (!source) return [];
      const { name, price } = source;
      const original = this.original();
      /** What was already handed over of it, which cannot be taken off. */
      const delivered = original ? deliveredQuantity(original, productId) : 0;
      const error =
        delivered && quantity < delivered
          ? `Ya se entregaron ${delivered}: no puede ser menos.`
          : product
            ? checkQuantity(quantity, MAX_STOCK)
            : !delivered
              ? 'Ya no está en el inventario: quítalo.'
              : quantity > delivered
                ? 'Ya no está en el inventario: deja solo lo entregado.'
                : '';
      const stock = product?.stock ?? 0;
      const subtotal = error ? 0 : amount({ price, quantity });
      return [{ productId, name, price, quantity, delivered, stock, error, subtotal }];
    }),
  );
  private readonly quote = computed(() =>
    this.orders.quote(
      this.lines().filter((l) => !l.error),
      this.discountId(),
      this.original(),
    ),
  );
  readonly subtotal = computed(() => sum(this.lines().map((l) => l.subtotal)));
  /** `undefined` if none was selected or it does not apply to these products. */
  readonly discount = computed(() => this.quote().discount);
  readonly total = computed(() => this.quote().total);

  readonly depositError = computed(() => {
    if (Number.isNaN(this.deposit())) return '';
    const cents = toCents(this.deposit());
    if (cents <= 0) return 'Escribe un número mayor que 0.';
    return cents > toCents(this.total()) ? 'No puede ser más que el total.' : '';
  });
  /** What was already paid of the order being changed, if it is more than what it would cost. */
  readonly excess = computed(() => {
    const original = this.original();
    const deposited = original ? amountDeposited(original) : 0;
    return deposited > this.total() ? deposited : 0;
  });
  readonly valid = computed(() => {
    const lines = this.lines();
    return lines.length > 0 && lines.every((l) => !l.error);
  });

  quantity(productId: string): number {
    return this.quantities().get(productId) ?? 0;
  }

  /** Adds one unit, even if there is no stock left. */
  add(productId: string): void {
    this.update(productId, (this.quantity(productId) || 0) + 1);
  }

  update(productId: string, quantity: number): void {
    this.quantities.update((q) => new Map(q).set(productId, quantity));
  }

  remove(productId: string): void {
    this.quantities.update((q) => new Map([...q].filter(([id]) => id !== productId)));
  }

  /** Starts changing an order. */
  load(order: Order): void {
    this.clear();
    this.original.set(order);
    this.quantities.set(new Map(order.lines.map((l) => [l.productId, l.quantity])));
    this.customerId.set(order.customer.id);
    this.discountId.set(order.discount?.id ?? '');
    this.deliveryDate.set(order.deliveryDate ?? '');
    this.deliveryTime.set(order.deliveryTime ?? '');
    this.notes.set(order.notes ?? '');
  }

  clear(): void {
    this.original.set(undefined);
    this.quantities.set(new Map());
    this.customerId.set('');
    this.discountId.set('');
    this.deliveryDate.set('');
    this.deliveryTime.set('');
    this.notes.set('');
    this.deposit.set(Number.NaN);
    this.depositMethod.set('cash');
  }
}
