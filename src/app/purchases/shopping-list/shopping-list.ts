import { CurrencyPipe, DecimalPipe, formatDate } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { SummaryItem } from '../../ui/summary-item';
import { EmptyState } from '../../ui/empty-state';
import { IconButton } from '../../ui/icon-button';
import { Router, RouterLink } from '@angular/router';
import { download } from '../../downloads/download';
import { createXlsx } from '../../downloads/xlsx';
import { InventoryTabs } from '../../inventory/tabs/tabs';
import { NotificationsService } from '../../notifications/notifications.service';
import { ProductName } from '../../product-name';
import { ReservationsService } from '../../orders/reservations.service';
import { amount, sum } from '../../sales/sale';
import { truncate } from '../../text';
import { PurchaseDraft } from '../purchase-draft.service';
import { ShoppingList } from '../shopping-list.service';
import { Can } from '../../users/access';

/** What is to be bought, to pass it to a purchase once it is bought. */
@Component({
  selector: 'app-shopping-list',
  imports: [
    Can,
    SummaryItem,
    EmptyState,
    IconButton,
    CurrencyPipe,
    DecimalPipe,
    InventoryTabs,
    ProductName,
    RouterLink,
  ],
  templateUrl: './shopping-list.html',
  styleUrls: ['../../sales/list/list.scss', './shopping-list.scss'],
})
export class ShoppingListPage {
  private readonly draft = inject(PurchaseDraft);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationsService);
  protected readonly reservations = inject(ReservationsService);
  protected readonly items = inject(ShoppingList).items;
  protected readonly truncate = truncate;
  protected readonly maxNameLength = 50;

  /** What was changed by hand; the rest keeps the suggestion. */
  private readonly quantities = signal<ReadonlyMap<string, number>>(new Map());
  /** The ones taken out of the list. */
  private readonly skipped = signal<ReadonlySet<string>>(new Set());

  protected readonly rows = computed(() =>
    this.items().map((item) => {
      const quantity = this.quantities().get(item.product.id) ?? item.suggested;
      const valid = Number.isInteger(quantity) && quantity > 0;
      return {
        ...item,
        quantity,
        valid,
        chosen: !this.skipped().has(item.product.id),
        shortOf: this.reservations.shortOf(item.product.id).map((s) => s.order.folio),
        cost: valid ? amount({ price: item.product.cost, quantity }) : 0,
      };
    }),
  );
  protected readonly chosen = computed(() => this.rows().filter((r) => r.chosen));
  protected readonly total = computed(() => sum(this.chosen().map((r) => r.cost)));
  protected readonly canPass = computed(
    () => this.chosen().length > 0 && this.chosen().every((r) => r.valid),
  );
  protected readonly allChosen = computed(() => this.rows().every((r) => r.chosen));

  protected setQuantity(id: string, quantity: number): void {
    this.quantities.update((q) => new Map(q).set(id, quantity));
  }

  protected choose(id: string, chosen: boolean): void {
    this.skipped.update((s) => {
      const next = new Set(s);
      if (chosen) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  protected chooseAll(chosen: boolean): void {
    this.skipped.set(chosen ? new Set() : new Set(this.rows().map((r) => r.product.id)));
  }

  /** Puts what is chosen in the purchase being put together, at its last cost. */
  protected toPurchase(): void {
    const chosen = this.chosen();
    if (!this.canPass()) return;
    for (const { product, quantity } of chosen) {
      this.draft.update(product.id, {
        quantity,
        cost: product.cost > 0 ? product.cost : Number.NaN,
      });
    }
    this.notifications.show(
      chosen.length === 1
        ? 'Se pasó 1 producto a la entrada. Revisa los costos y guárdala.'
        : `Se pasaron ${chosen.length} productos a la entrada. Revisa los costos y guárdala.`,
    );
    void this.router.navigate(['/inventory/purchases/new']);
  }

  protected download(): void {
    const rows = this.chosen();
    const file = `lista-de-compras-${formatDate(new Date(), 'yyyy-MM-dd', 'en-US')}.xlsx`;
    download(
      file,
      createXlsx({
        name: 'Lista de compras',
        columns: [
          { title: 'Producto', width: 40 },
          { title: 'SKU', width: 12 },
          { title: 'Existencia', width: 12, format: 'integer' },
          { title: 'Apartados', width: 12, format: 'integer' },
          { title: 'Existencia mínima', width: 18, format: 'integer' },
          { title: 'Comprar', width: 12, format: 'integer' },
          { title: 'Último costo', width: 14, format: 'currency' },
          { title: 'Importe aproximado', width: 20, format: 'currency' },
        ],
        rows: rows.map((r) => [
          r.product.name,
          r.product.sku,
          r.product.stock,
          this.reservations.reserved(r.product.id),
          r.product.minStock,
          r.valid ? r.quantity : 0,
          r.product.cost,
          r.cost,
        ]),
      }),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    this.notifications.show(`Lista de compras descargada en Excel: ${file}`);
  }
}
