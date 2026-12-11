import { computed, inject, Injectable } from '@angular/core';
import { InventoryService } from '../inventory/inventory.service';
import { Product } from '../inventory/product';
import { ReservationsService } from '../orders/reservations.service';

export interface ShoppingItem {
  product: Product;
  /** What is missing to deliver the orders. */
  forOrders: number;
  /** Whether what is left after the orders is at the minimum or below. */
  low: boolean;
  /** Enough for the orders, and to be left above the minimum. */
  suggested: number;
}

/** What is to be bought: what the orders lack, and the products that are running out. */
@Injectable({ providedIn: 'root' })
export class ShoppingList {
  private readonly products = inject(InventoryService).products;
  private readonly reservations = inject(ReservationsService);

  /** The ones the orders lack go first; then, the ones with less left. */
  readonly items = computed(() => {
    const wanted = this.reservations.wanted();
    return this.products()
      .map((product) => shoppingItem(product, wanted.get(product.id) ?? 0))
      .filter((item) => item.suggested > 0)
      .sort(
        (a, b) =>
          b.forOrders - a.forOrders ||
          a.product.stock - a.product.minStock - (b.product.stock - b.product.minStock) ||
          a.product.name.localeCompare(b.product.name, 'es', { numeric: true }),
      );
  });
}

/** `wanted` is how many all the orders still to deliver ask for. */
export function shoppingItem(product: Product, wanted: number): ShoppingItem {
  const stock = Math.max(0, product.stock);
  const forOrders = Math.max(0, wanted - stock);
  const left = Math.max(0, stock - wanted);
  const low = left <= product.minStock;
  const toMinimum = low ? product.minStock + 1 - left : 0;
  return { product, forOrders, low, suggested: forOrders + toMinimum };
}
