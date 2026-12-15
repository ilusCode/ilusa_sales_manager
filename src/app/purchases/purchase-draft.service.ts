import { computed, inject, Injectable, signal } from '@angular/core';
import { InventoryService } from '../inventory/inventory.service';
import { MAX_STOCK, Product } from '../inventory/product';
import { amount, sum, toCents } from '../sales/sale';
import { averageCost } from './purchase';

interface Entry {
  quantity: number;
  cost: number;
}

/** The purchase being put together. Kept while visiting other screens, but not on reload. */
@Injectable({ providedIn: 'root' })
export class PurchaseDraft {
  private readonly inventory = inject(InventoryService);
  private readonly entries = signal<ReadonlyMap<string, Entry>>(new Map());
  readonly supplier = signal('');
  readonly paidWithCash = signal(false);

  /** Skips products that have been removed. */
  readonly lines = computed(() =>
    [...this.entries()].flatMap(([id, { quantity, cost }]) => {
      const product = this.inventory.get(id);
      if (!product) return [];
      const quantityError = checkQuantity(quantity, product.stock);
      const costError = toCents(cost) > 0 ? '' : 'Escribe cuánto costó cada uno.';
      const valid = !quantityError && !costError;
      return [
        {
          product,
          quantity,
          cost,
          quantityError,
          costError,
          subtotal: valid ? amount({ price: cost, quantity }) : 0,
          newCost: valid ? averageCost(product, { quantity, cost }) : product.cost,
        },
      ];
    }),
  );
  readonly total = computed(() => sum(this.lines().map((l) => l.subtotal)));
  readonly valid = computed(() => {
    const lines = this.lines();
    return lines.length > 0 && lines.every((l) => !l.quantityError && !l.costError);
  });

  quantity(productId: string): number {
    return this.entries().get(productId)?.quantity ?? 0;
  }

  /** Adds one unit, at the last known cost if it is the first one. */
  add({ id, cost }: Product): void {
    const entry = this.entries().get(id);
    this.update(id, {
      quantity: (entry?.quantity || 0) + 1,
      cost: entry?.cost ?? (cost > 0 ? cost : Number.NaN),
    });
  }

  update(productId: string, changes: Partial<Entry>): void {
    this.entries.update((e) => {
      const previous = e.get(productId) ?? { quantity: 1, cost: Number.NaN };
      return new Map(e).set(productId, { ...previous, ...changes });
    });
  }

  remove(productId: string): void {
    this.entries.update((e) => new Map([...e].filter(([id]) => id !== productId)));
  }

  clear(): void {
    this.entries.set(new Map());
    this.supplier.set('');
    this.paidWithCash.set(false);
  }
}

function checkQuantity(quantity: number, stock: number): string {
  if (!Number.isInteger(quantity) || quantity < 1) return 'Escribe un número entero mayor que 0.';
  return stock + quantity > MAX_STOCK ? 'La cantidad es demasiado grande.' : '';
}
