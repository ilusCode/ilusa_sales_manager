import { ChargeMethod, PaymentRow } from './split-payment/split-payment';
import { ReservationsService } from '../orders/reservations.service';
import { computed, inject, Injectable, signal } from '@angular/core';
import { CustomersService } from '../customers/customers.service';
import { DiscountsService } from '../discounts/discounts.service';
import { InventoryService } from '../inventory/inventory.service';
import { Product } from '../inventory/product';
import { amount, checkQuantity, subtract, sum } from './sale';

/** The sale being put together. Kept while visiting other screens, but not on reload. */
@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly customers = inject(CustomersService);
  private readonly discounts = inject(DiscountsService);
  private readonly inventory = inject(InventoryService);
  private readonly reservations = inject(ReservationsService);
  private readonly quantities = signal<ReadonlyMap<string, number>>(new Map());

  /** Uses current prices and stock; skips products that have been removed. */
  readonly lines = computed(() =>
    [...this.quantities()].flatMap(([id, quantity]) => {
      const product = this.inventory.get(id);
      if (!product) return [];
      const available = this.reservations.available(product);
      const error = checkQuantity(quantity, available, product.stock - available);
      const subtotal = error ? 0 : amount({ price: product.price, quantity });
      return [{ product, quantity, error, subtotal }];
    }),
  );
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
        .map(({ product: { id, category, price, cost }, quantity }) => ({
          productId: id,
          category,
          price,
          cost,
          quantity,
        })),
    ),
  );
  readonly total = computed(() => subtract(this.subtotal(), this.discount()?.amount ?? 0));
  readonly valid = computed(() => {
    const lines = this.lines();
    return lines.length > 0 && lines.every((l) => !l.error);
  });

  quantity(productId: string): number {
    return this.quantities().get(productId) ?? 0;
  }

  /** Adds one unit, if there is still some that is not put aside for an order. */
  add(product: Product): void {
    const quantity = (this.quantity(product.id) || 0) + 1;
    if (quantity <= this.reservations.available(product)) this.update(product.id, quantity);
  }

  update(productId: string, quantity: number): void {
    this.quantities.update((c) => new Map(c).set(productId, quantity));
  }

  remove(productId: string): void {
    this.quantities.update((c) => new Map([...c].filter(([id]) => id !== productId)));
  }

  clear(): void {
    this.quantities.set(new Map());
    this.customerId.set('');
    this.paymentMethod.set('cash');
    this.split.set([]);
    this.dueDate.set('');
    this.discountId.set('');
  }
}
