import { inject, Injectable } from '@angular/core';
import { Store } from '../data/store.service';
import { HistoryService } from '../history/history.service';
import { Change, compareData } from '../history/history-entry';
import { ImagesService } from '../images/images.service';
import { NotificationsService } from '../notifications/notifications.service';
import { averageCost, PurchaseLine } from '../purchases/purchase';
import {
  ProductChanges,
  ProductInput,
  MAX_STOCK,
  Product,
  canDelete,
  findByCode,
  isBarcode,
} from './product';
import { nextSku } from './sku';
import { newId } from '../new-id';

interface SaleReference {
  id: string;
  folio: string;
}

interface ProductQuantity {
  productId: string;
  quantity: number;
}

@Injectable({ providedIn: 'root' })
export class InventoryService {
  private readonly store = inject(Store);
  private readonly history = inject(HistoryService);
  private readonly images = inject(ImagesService);
  private readonly notifications = inject(NotificationsService);
  readonly products = this.store.list('products');

  get(id: string): Product | undefined {
    return this.products().find((p) => p.id === id);
  }

  /**
   * The SKU the category's next product will get. Does not reuse the ones from removed products.
   */
  nextSku(category: string): string {
    return nextSku(category, this.usedSkus());
  }

  /** The other product that already uses that code as its barcode or SKU, if any. */
  usingCode(code: string, id?: string): Product | undefined {
    return findByCode(
      this.products().filter((p) => p.id !== id),
      code,
    );
  }

  async add(input: ProductInput): Promise<Product> {
    const product = await this.store.save(() => {
      const data = this.checkBarcode(input);
      const now = new Date().toISOString();
      const newProduct: Product = {
        ...data,
        sku: this.nextSku(data.category),
        id: newId(),
        createdAt: now,
        updatedAt: now,
      };
      this.put([...this.products(), newProduct]);
      this.history.record({
        type: 'add',
        name: newProduct.name,
        sku: newProduct.sku,
        productId: newProduct.id,
        changes: compareData(undefined, newProduct),
      });
      return newProduct;
    });
    this.notifications.show(`Se agregó el producto «${product.name}» con SKU ${product.sku}.`);
    return product;
  }

  /**
   * The SKU is kept even if the category changes, so the product can still be traced. The stock can
   * only be lowered, giving a reason: what comes in is recorded as a purchase.
   */
  async update(id: string, input: ProductChanges, reason = ''): Promise<void> {
    await this.store.save(() => {
      const previous = this.get(id);
      if (!previous) throw new Error('The product no longer exists.');
      const { sku } = previous;
      const { stock = previous.stock } = input;
      const { barcode: _, ...rest } = previous;
      const checked = this.checkBarcode(input, id);
      if (stock > previous.stock) throw new Error('The stock cannot be raised.');
      const lowered = stock < previous.stock;
      if (lowered && !reason) throw new Error('A reason is needed to lower the stock.');
      const data = { ...checked, stock, sku };
      this.put(
        this.products().map((p) =>
          p.id === id ? { ...rest, ...data, id, updatedAt: new Date().toISOString() } : p,
        ),
      );
      const product = { name: data.name, sku, productId: id };
      const changes = compareData(previous, { ...data, stock: previous.stock });
      if (changes.length) this.history.record({ type: 'update', ...product, changes });
      if (lowered) {
        this.history.record({
          type: 'stockLowered',
          ...product,
          detail: `Motivo: ${reason}`,
          changes: [{ field: 'stock', before: previous.stock, after: stock }],
        });
      }
    });
    this.notifications.show(`Se modificó el producto «${input.name}».`);
  }

  /** Without the barcode if it is empty; fails if it is not valid or another product has it. */
  private checkBarcode<T extends { barcode?: string }>(input: T, id?: string): T {
    const { barcode = '', ...data } = input;
    const code = barcode.trim();
    if (!code) return data as T;
    if (!isBarcode(code) || this.usingCode(code, id)) throw new Error('The barcode is not valid.');
    return { ...data, barcode: code } as T;
  }

  /** Takes out what was sold; fails if anything falls short. Used inside `Store.save`. */
  takeSold(sale: SaleReference, lines: ProductQuantity[]): void {
    this.checkStock(lines);
    this.moveStock('sale', sale, lines, -1);
  }

  /**
   * Takes out what was added to a sale, and returns what was taken off it (negative quantities);
   * skips returning the products that no longer exist. Used inside `Store.save`.
   */
  adjustSold(sale: SaleReference, lines: ProductQuantity[]): void {
    this.checkStock(lines.filter((l) => !(l.quantity < 0)));
    this.moveStock('saleUpdated', sale, lines, -1);
  }

  private checkStock(lines: ProductQuantity[]): void {
    for (const { productId, quantity } of lines) {
      const product = this.get(productId);
      if (!product) throw new Error('A product no longer exists.');
      if (!Number.isInteger(quantity) || quantity <= 0 || quantity > product.stock) {
        throw new Error('The quantity is not valid.');
      }
    }
  }

  /**
   * Returns products of a sale, because it was canceled or the customer gave them back; skips the
   * ones that no longer exist. Used inside `Store.save`.
   */
  returnSold(type: 'cancellation' | 'return', sale: SaleReference, lines: ProductQuantity[]): void {
    this.moveStock(type, sale, lines, 1);
  }

  private moveStock(
    type: 'sale' | 'saleUpdated' | 'cancellation' | 'return',
    { id, folio }: SaleReference,
    lines: ProductQuantity[],
    direction: 1 | -1,
  ): void {
    const quantities = new Map(lines.map((l) => [l.productId, l.quantity * direction]));
    const affected = this.products().filter((p) => quantities.has(p.id));
    const updatedAt = new Date().toISOString();
    this.put(
      this.products().map((p) => {
        const stock = Math.min(MAX_STOCK, p.stock + (quantities.get(p.id) ?? 0));
        return quantities.has(p.id) ? { ...p, stock, updatedAt } : p;
      }),
    );
    for (const p of affected) {
      this.history.record({
        type,
        name: p.name,
        sku: p.sku,
        productId: p.id,
        sale: { id, folio },
        changes: [{ field: 'stock', before: p.stock, after: this.get(p.id)!.stock }],
      });
    }
  }

  /**
   * Adds what was bought, and averages its cost with that of what there already was. Used inside
   * `Store.save`.
   */
  receive(
    detail: string,
    bought: { productId: string; quantity: number; cost: number }[],
  ): PurchaseLine[] {
    return bought.map(({ productId, quantity, cost }) => {
      const product = this.get(productId);
      if (!product) throw new Error('A product no longer exists.');
      const stock = product.stock + quantity;
      if (!Number.isInteger(quantity) || quantity <= 0 || stock > MAX_STOCK) {
        throw new Error('The quantity is not valid.');
      }
      const newCost = averageCost(product, { quantity, cost });
      this.restock('purchase', detail, product, { stock, cost: newCost });
      const { sku, name, cost: previousCost } = product;
      return { productId, sku, name, quantity, cost, previousCost, newCost };
    });
  }

  /**
   * Takes out what was bought, and restores the cost if it has not changed since then; skips the
   * products that no longer exist. Used inside `Store.save`.
   */
  undoReceived(detail: string, lines: PurchaseLine[]): void {
    for (const { productId, quantity, previousCost, newCost } of lines) {
      const product = this.get(productId);
      if (!product) continue;
      const stock = product.stock - quantity;
      if (stock < 0) throw new Error('There is not enough stock.');
      const cost = product.cost === newCost ? previousCost : product.cost;
      this.restock('purchaseCanceled', detail, product, { stock, cost });
    }
  }

  private restock(
    type: 'purchase' | 'purchaseCanceled',
    detail: string,
    product: Product,
    changed: { stock: number; cost: number },
  ): void {
    const updatedAt = new Date().toISOString();
    this.put(
      this.products().map((p) => (p.id === product.id ? { ...p, ...changed, updatedAt } : p)),
    );
    const changes = (['stock', 'cost'] as const)
      .filter((field) => product[field] !== changed[field])
      .map((field): Change => ({ field, before: product[field], after: changed[field] }));
    const { id, name, sku } = product;
    this.history.record({ type, name, sku, productId: id, detail, changes });
  }

  async remove(id: string): Promise<void> {
    const removed = await this.store.save(() => {
      const product = this.get(id);
      if (!product) return undefined;
      if (!canDelete(product)) {
        throw new Error('Only products with a stock of 0 can be removed.');
      }
      this.put(this.products().filter((p) => p.id !== id));
      this.images.remove(id);
      this.history.record({
        type: 'remove',
        name: product.name,
        sku: product.sku,
        productId: id,
        changes: compareData(product),
      });
      return product;
    });
    if (removed) this.notifications.show(`Se eliminó el producto «${removed.name}».`);
  }

  private usedSkus(): string[] {
    const current = this.products().map((p) => p.sku);
    const previous = this.history.entries().map((m) => m.sku ?? '');
    return [...current, ...previous];
  }

  private put(products: Product[]): void {
    this.store.put('products', products);
  }
}
