import { DecimalPipe, formatCurrency, formatDate } from '@angular/common';
import {
  Component,
  computed,
  ElementRef,
  inject,
  LOCALE_ID,
  signal,
  viewChild,
} from '@angular/core';
import { IconButton } from '../../ui/icon-button';
import { download } from '../../downloads/download';
import { createLabels, Label, LABELS_PER_PAGE } from '../../downloads/labels';
import { NotificationsService } from '../../notifications/notifications.service';
import { truncate } from '../../text';
import { Product } from '../product';

const MAX_LABELS = 1500;

export interface LabelRequest {
  product: Product;
  /** How many labels are suggested. */
  quantity: number;
}

/**
 * Dialog to download labels with the products' barcode, to stick them on. Opened with
 * `open(requests)`; `name` tells where they come from, for the file.
 */
@Component({
  selector: 'app-labels',
  imports: [IconButton, DecimalPipe],
  templateUrl: './labels.html',
  styleUrls: ['../../cash/dialog.scss', './labels.scss'],
})
export class Labels {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly notifications = inject(NotificationsService);
  private readonly locale = inject(LOCALE_ID);

  protected readonly requests = signal<LabelRequest[]>([]);
  /** By product. */
  private readonly quantities = signal<ReadonlyMap<string, number>>(new Map());
  private name = '';
  protected readonly error = signal('');
  protected readonly max = MAX_LABELS;

  protected readonly rows = computed(() =>
    this.requests().map(({ product }) => {
      const quantity = this.quantities().get(product.id) ?? 0;
      return { product, quantity, valid: Number.isInteger(quantity) && quantity >= 0 };
    }),
  );
  protected readonly total = computed(() =>
    this.rows().reduce((sum, r) => sum + (r.valid ? r.quantity : 0), 0),
  );
  protected readonly pages = computed(() => Math.ceil(this.total() / LABELS_PER_PAGE));

  open(requests: LabelRequest[], name: string): void {
    this.requests.set(requests);
    this.quantities.set(
      new Map(requests.map((r) => [r.product.id, Math.min(MAX_LABELS, Math.max(0, r.quantity))])),
    );
    this.name = name;
    this.error.set('');
    this.dialog().nativeElement.showModal();
  }

  protected setQuantity(id: string, quantity: number): void {
    this.quantities.update((q) => new Map(q).set(id, quantity));
    this.error.set('');
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected code(product: Product): string {
    return product.barcode ?? product.sku;
  }

  protected download(): void {
    const rows = this.rows();
    const single = rows.length === 1;
    if (rows.some((r) => !r.valid || (single && r.quantity < 1))) {
      this.error.set(
        single ? `Escribe un número entero del 1 al ${MAX_LABELS}.` : 'Revisa las cantidades.',
      );
      return;
    }
    if (this.total() < 1) {
      this.error.set('Escribe cuántas etiquetas quieres de al menos un producto.');
      return;
    }
    if (this.total() > MAX_LABELS) {
      this.error.set(`El máximo es de ${MAX_LABELS} etiquetas por archivo.`);
      return;
    }
    const labels = rows.flatMap(({ product, quantity }): Label[] =>
      Array(quantity).fill({
        name: truncate(product.name, 40),
        code: this.code(product),
        price: formatCurrency(product.price, this.locale, '$', 'MXN'),
      }),
    );
    const file = `etiquetas-${this.name}-${formatDate(new Date(), 'yyyy-MM-dd', 'en-US')}.pdf`;
    try {
      download(file, createLabels('Etiquetas', labels), 'application/pdf');
    } catch {
      this.error.set('No se pudo crear el archivo. Inténtalo de nuevo.');
      return;
    }
    this.close();
    this.notifications.show(`Etiquetas descargadas: ${file}`);
  }
}
