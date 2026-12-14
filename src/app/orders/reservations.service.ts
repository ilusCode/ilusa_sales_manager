import { computed, inject, Injectable } from '@angular/core';
import { Store } from '../data/store.service';
import { Product } from '../inventory/product';
import { byDeliveryDate } from './delivery';
import { isOpen, Order, OrderLine, pendingLines } from './order';

/** How many of a product are put aside for an order. */
export interface Reservation {
  order: Order;
  quantity: number;
}

/** What an order is short of, because there is not enough for every order. */
export interface Shortage {
  productId: string;
  name: string;
  quantity: number;
  /** It is no longer in the inventory. */
  removed: boolean;
}

/**
 * What is put aside for the orders still to be delivered, so it is not sold to anyone else. What
 * there is goes first to the ones to deliver sooner.
 */
@Injectable({ providedIn: 'root' })
export class ReservationsService {
  private readonly store = inject(Store);
  private readonly orders = this.store.list('orders');
  private readonly products = this.store.list('products');

  private readonly open = computed(() => this.orders().filter(isOpen).sort(byDeliveryDate));
  private readonly stock = computed(
    () => new Map(this.products().map((p) => [p.id, Math.max(0, p.stock)])),
  );
  /** By order, and by product, what it gets. */
  private readonly allocation = computed(() => allocate(this.open(), this.stock()));

  /** By product, the orders it is put aside for, and how many for each. */
  private readonly byProduct = computed(() => {
    const result = new Map<string, Reservation[]>();
    for (const order of this.open()) {
      for (const [productId, quantity] of this.allocation().get(order.id) ?? []) {
        if (quantity > 0)
          result.set(productId, [...(result.get(productId) ?? []), { order, quantity }]);
      }
    }
    return result;
  });

  /** By product, how many all the orders still to deliver ask for, besides what they got. */
  readonly wanted = computed(() => {
    const result = new Map<string, number>();
    for (const order of this.open()) {
      for (const { productId, quantity } of pendingLines(order)) {
        result.set(productId, (result.get(productId) ?? 0) + quantity);
      }
    }
    return result;
  });

  reservations(productId: string): Reservation[] {
    return this.byProduct().get(productId) ?? [];
  }

  reserved(productId: string): number {
    return this.reservations(productId).reduce((total, r) => total + r.quantity, 0);
  }

  /** What can be sold: what there is, minus what is put aside. */
  available(product: Pick<Product, 'id' | 'stock'>): number {
    return Math.max(0, product.stock - this.reserved(product.id));
  }

  /** What is missing to deliver it, counting what goes first to the orders to deliver sooner. */
  shortages(order: Order): Shortage[] {
    if (!isOpen(order)) return [];
    const given = this.allocation().get(order.id);
    const products = new Map(this.products().map((p) => [p.id, p]));
    return pendingLines(order).flatMap(({ productId, name, quantity }) => {
      const missing = quantity - (given?.get(productId) ?? 0);
      return missing > 0
        ? [{ productId, name, quantity: missing, removed: !products.has(productId) }]
        : [];
    });
  }

  /** The orders that are short of that product, with how many they lack. */
  shortOf(productId: string): { order: Order; quantity: number }[] {
    return this.open().flatMap((order) => {
      const shortage = this.shortages(order).find((s) => s.productId === productId);
      return shortage ? [{ order, quantity: shortage.quantity }] : [];
    });
  }

  /**
   * The other orders that would be left short if those products of this one were handed over now;
   * without them, all that is left of it.
   */
  leftShort(order: Order, lines: OrderLine[] = pendingLines(order)): Order[] {
    const stock = new Map(this.stock());
    for (const { productId, quantity } of lines) {
      stock.set(productId, Math.max(0, (stock.get(productId) ?? 0) - quantity));
    }
    const others = this.open().filter((o) => o.id !== order.id);
    const after = allocate(others, stock);
    const before = this.allocation();
    return others.filter((o) =>
      pendingLines(o).some(
        ({ productId }) =>
          (after.get(o.id)?.get(productId) ?? 0) < (before.get(o.id)?.get(productId) ?? 0),
      ),
    );
  }
}

/** Shares what there is among the orders, in their order. */
function allocate(
  orders: Order[],
  stock: ReadonlyMap<string, number>,
): Map<string, Map<string, number>> {
  const left = new Map(stock);
  return new Map(
    orders.map((order) => {
      const given = new Map<string, number>();
      for (const { productId, quantity } of pendingLines(order)) {
        const there = left.get(productId) ?? 0;
        const taken = Math.min(quantity, there);
        given.set(productId, (given.get(productId) ?? 0) + taken);
        left.set(productId, there - taken);
      }
      return [order.id, given];
    }),
  );
}
