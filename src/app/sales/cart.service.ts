import { ChargeMethod, PaymentRow } from './split-payment/split-payment';
import { ReservationsService } from '../orders/reservations.service';
import { computed, inject, Injectable, signal } from '@angular/core';
import { CustomersService } from '../customers/customers.service';
import { DiscountsService } from '../discounts/discounts.service';
import { InventoryService } from '../inventory/inventory.service';
import { Product } from '../inventory/product';
import {
  amount,
  checkHanded,
  checkLineDiscount,
  checkQuantity,
  countItems,
  subtract,
  sum,
  toCents,
  unitPrice,
} from './sale';

/** The sale being put together. Kept while visiting other screens, but not on reload. */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly customers = inject(CustomersService);
  private readonly discounts = inject(DiscountsService);
  private readonly inventory = inject(InventoryService);
  private readonly reservations = inject(ReservationsService);
  private readonly quantities = signal<ReadonlyMap<string, number>>(new Map());
  /** How many of each are handed over now, if it was changed; only when the rest is for later. */
  private readonly handedNow = signal<ReadonlyMap<string, number>>(new Map());
  /** Pesos taken off each unit, by product; NaN while the field is empty. */
  private readonly lineDiscounts = signal<ReadonlyMap<string, number>>(new Map());

  /** Whether only a part is handed over now, and the rest is delivered later as an order. */
  readonly later = signal(false);

  /**
   * Uses current prices and stock; skips products that have been removed. When the rest is for
   * later, more than there is can be sold: only what is handed over now has to be there.
   */
  readonly lines = computed(() =>
    [...this.quantities()].flatMap(([id, quantity]) => {
      const product = this.inventory.get(id);
      if (!product) return [];
      const available = this.reservations.available(product);
      const later = this.later();
      const error = later
        ? checkQuantity(quantity, Infinity)
        : checkQuantity(quantity, available, product.stock - available);
      const handed = later ? (this.handedNow().get(id) ?? Math.min(quantity, available)) : quantity;
      const handedError = later && !error ? checkHanded(handed, quantity, available) : '';
      const entered = this.lineDiscounts().get(id);
      // An empty field takes nothing off.
      const discountError =
        entered === undefined || Number.isNaN(entered)
          ? ''
          : checkLineDiscount(entered, product.price);
      const discount = entered && !discountError ? entered : 0;
      const subtotal = error ? 0 : amount({ price: product.price, quantity, discount });
      return [{ product, quantity, error, subtotal, handed, handedError, discount, discountError }];
    }),
  );
  /** How many are left to deliver later. */
  readonly owedItems = computed(() =>
    this.later()
      ? countItems(this.lines().map((l) => ({ quantity: Math.max(0, l.quantity - l.handed) })))
      : 0,
  );
  /** What is wrong with what is handed over now, besides the quantity of each product. */
  readonly laterProblem = computed(() => {
    const lines = this.lines();
    if (!this.later() || lines.some((l) => l.error || l.handedError)) return '';
    if (!lines.some((l) => l.handed > 0)) {
      return 'Entrega ahora al menos un artículo; si no, registra un pedido.';
    }
    if (!this.owedItems()) {
      return 'Deja algo para entregar después, o quita «Entregar una parte después».';
    }
    return '';
  });
  /**
   * What the products handed over now are worth, with their share of the discount, as the sale of
   * that delivery will be.
   */
  readonly handedTotal = computed(() => {
    const lines = this.lines();
    const full = sum(lines.map((l) => l.subtotal));
    const handed = sum(
      lines.map((l) =>
        amount({ price: l.product.price, quantity: l.handed || 0, discount: l.discount }),
      ),
    );
    if (!full) return 0;
    return Math.min(
      this.total(),
      Math.round((toCents(this.total()) * toCents(handed)) / toCents(full)) / 100,
    );
  });
  /** How many monthly payments what is left owed is split into; 1 is a single payment. */
  readonly installments = signal(1);
  /** The day what is left is delivered, or empty. */
  readonly deliveryDate = signal('');
  readonly subtotal = computed(() => sum(this.lines().map((l) => l.subtotal)));
  /** The selected customer, or empty. */
  readonly customerId = signal('');
  /** `undefined` if none was selected or it has been removed. */
  readonly customer = computed(() => this.customers.get(this.customerId()));
  readonly paymentMethod = signal<ChargeMethod>('cash');
  /** The amounts of a combined payment, or what is paid now of a pending sale. */
  readonly split = signal<PaymentRow[]>([]);
  /** The day it must be paid by if it is left pending, or empty. */
  readonly dueDate = signal('');
  /** The selected discount, or empty. */
  readonly discountId = signal('');
  /** `undefined` if none was selected or it does not apply to these products. */
  readonly discount = computed(() =>
    this.discounts.apply(
      this.discountId(),
      this.lines()
        .filter((l) => !l.error)
        .map(({ product: { id, category, price, cost }, quantity, discount }) => ({
          productId: id,
          category,
          // On what is left after the discount of each product.
          price: unitPrice({ price, discount }),
          cost,
          quantity,
        })),
    ),
  );
  readonly total = computed(() => subtract(this.subtotal(), this.discount()?.amount ?? 0));
  readonly valid = computed(() => {
    const lines = this.lines();
    return (
      lines.length > 0 &&
      lines.every((l) => !l.error && !l.handedError && !l.discountError) &&
      !this.laterProblem()
    );
  });

  quantity(productId: string): number {
    return this.quantities().get(productId) ?? 0;
  }

  /** Whether one more can be added: if the rest is for later, always. */
  canAdd(product: Product): boolean {
    return this.later() || this.quantity(product.id) < this.reservations.available(product);
  }

  /** Adds one unit, if there is still some that is not put aside for an order. */
  add(product: Product): void {
    if (this.canAdd(product)) this.update(product.id, (this.quantity(product.id) || 0) + 1);
  }

  /** Whether the field for the discount of that product is shown. */
  hasDiscount(productId: string): boolean {
    return this.lineDiscounts().has(productId);
  }

  /** Pesos taken off each unit of that product; `undefined` removes it. */
  setDiscount(productId: string, discount: number | undefined): void {
    this.lineDiscounts.update((c) => {
      const map = new Map(c);
      if (discount === undefined) map.delete(productId);
      else map.set(productId, discount);
      return map;
    });
  }

  setHanded(productId: string, handed: number): void {
    this.handedNow.update((c) => new Map(c).set(productId, handed));
  }

  /** Hands over all of it now, or only a part and the rest later. */
  setLater(later: boolean): void {
    this.later.set(later);
    this.handedNow.set(new Map());
    this.deliveryDate.set('');
  }

  update(productId: string, quantity: number): void {
    this.quantities.update((c) => new Map(c).set(productId, quantity));
  }

  remove(productId: string): void {
    this.quantities.update((c) => new Map([...c].filter(([id]) => id !== productId)));
    this.handedNow.update((c) => new Map([...c].filter(([id]) => id !== productId)));
    this.setDiscount(productId, undefined);
  }

  clear(): void {
    this.quantities.set(new Map());
    this.lineDiscounts.set(new Map());
    this.customerId.set('');
    this.paymentMethod.set('cash');
    this.split.set([]);
    this.dueDate.set('');
    this.installments.set(1);
    this.discountId.set('');
    this.setLater(false);
  }
}
