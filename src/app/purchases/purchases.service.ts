import { formatCurrency } from '@angular/common';
import { computed, inject, Injectable, LOCALE_ID } from '@angular/core';
import { CashService } from '../cash/cash.service';
import { Store } from '../data/store.service';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import { amount, sum, toCents } from '../sales/sale';
import { normalize } from '../text';
import { nextPurchaseFolio, Purchase } from './purchase';
import { newId } from '../new-id';

export interface PurchaseInput {
  supplier: string;
  lines: { productId: string; quantity: number; cost: number }[];
  /** Whether it was paid with cash from the drawer, so it is recorded as an expense. */
  paidWithCash: boolean;
}

@Injectable({ providedIn: 'root' })
export class PurchasesService {
  private readonly store = inject(Store);
  private readonly cash = inject(CashService);
  private readonly inventory = inject(InventoryService);
  private readonly notifications = inject(NotificationsService);
  private readonly locale = inject(LOCALE_ID);
  /** From oldest to newest. */
  readonly purchases = this.store.list('purchases');

  /** Everyone something was bought from, as last written. */
  readonly suppliers = computed(() => {
    const names = new Map(this.purchases().map((p) => [normalize(p.supplier), p.supplier]));
    return [...names.values()].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  });

  get(id: string): Purchase | undefined {
    return this.purchases().find((p) => p.id === id);
  }

  /** Adds the products to the inventory and updates their cost. */
  async record(input: PurchaseInput): Promise<Purchase> {
    const supplier = input.supplier.trim();
    if (!supplier || !input.lines.length) throw new Error('The purchase is not complete.');
    const bought = input.lines.map((l) => ({ ...l, cost: toCents(l.cost) / 100 }));
    if (!bought.every((l) => l.cost > 0)) throw new Error('The cost is not valid.');
    const purchase = await this.store.save(() => {
      const folio = nextPurchaseFolio(this.purchases());
      const lines = this.inventory.receive(`${folio}, ${supplier}`, bought);
      const total = sum(lines.map(({ cost, quantity }) => amount({ price: cost, quantity })));
      const expense =
        input.paidWithCash &&
        this.cash.recordExpense({
          description: `Mercancía ${folio} (${supplier})`,
          amount: total,
        });
      const purchase: Purchase = {
        id: newId(),
        folio,
        date: new Date().toISOString(),
        supplier,
        lines,
        total,
        ...(expense && { expenseId: expense.id }),
      };
      this.store.put('purchases', [...this.purchases(), purchase]);
      return purchase;
    });
    this.notifications.show(
      `Se registró la entrada ${purchase.folio} por ${formatCurrency(purchase.total, this.locale, '$', 'MXN')}.`,
    );
    return purchase;
  }

  /** The names of the products that can no longer be taken out, since they were already sold. */
  missing(purchase: Purchase): string[] {
    return purchase.lines
      .filter((l) => (this.inventory.get(l.productId)?.stock ?? Infinity) < l.quantity)
      .map((l) => l.name);
  }

  /** Takes the products out of the inventory, as if they had never been bought. */
  async cancel(id: string): Promise<void> {
    const canceled = await this.store.save(() => {
      const purchase = this.get(id);
      if (!purchase || purchase.canceledAt) return undefined;
      if (this.missing(purchase).length) throw new Error('Some products were already sold.');
      this.inventory.undoReceived(`${purchase.folio}, ${purchase.supplier}`, purchase.lines);
      if (purchase.expenseId) this.cash.dropExpense(purchase.expenseId);
      const canceledAt = new Date().toISOString();
      this.store.put(
        'purchases',
        this.purchases().map((p) => (p.id === id ? { ...p, canceledAt } : p)),
      );
      return purchase;
    });
    if (!canceled) return;
    this.notifications.show(`Se canceló la entrada ${canceled.folio}.`);
  }
}
