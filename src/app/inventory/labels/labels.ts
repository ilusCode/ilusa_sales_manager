import { formatCurrency } from '@angular/common';
import { Component, ElementRef, inject, LOCALE_ID, signal, viewChild } from '@angular/core';
import { download } from '../../downloads/download';
import { createLabels } from '../../downloads/labels';
import { Icon } from '../../icon';
import { NotificationsService } from '../../notifications/notifications.service';
import { truncate } from '../../text';
import { Product } from '../product';

const MAX_LABELS = 300;

/** Dialog to download labels with the product's barcode, to stick them on. Opened with `open()`. */
@Component({
  selector: 'app-labels',
  imports: [Icon],
  templateUrl: './labels.html',
  styleUrl: '../../cash/dialog.scss',
})
export class Labels {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly notifications = inject(NotificationsService);
  private readonly locale = inject(LOCALE_ID);

  protected readonly product = signal<Product | undefined>(undefined);
  protected readonly quantity = signal(1);
  protected readonly error = signal('');
  protected readonly max = MAX_LABELS;

  open(product: Product): void {
    this.product.set(product);
    this.quantity.set(Math.min(MAX_LABELS, Math.max(1, product.stock)));
    this.error.set('');
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected download(): void {
    const product = this.product();
    const quantity = this.quantity();
    if (!product) return;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_LABELS) {
      this.error.set(`Escribe un número entero del 1 al ${MAX_LABELS}.`);
      return;
    }
    const code = product.barcode ?? product.sku;
    const label = {
      name: truncate(product.name, 40),
      code,
      price: formatCurrency(product.price, this.locale, '$', 'MXN'),
    };
    const file = `etiquetas-${product.sku}.pdf`;
    try {
      const pdf = createLabels(`Etiquetas de ${product.name}`, Array(quantity).fill(label));
      download(file, pdf, 'application/pdf');
    } catch {
      this.error.set('No se pudo crear el archivo. Inténtalo de nuevo.');
      return;
    }
    this.close();
    this.notifications.show(`Etiquetas descargadas: ${file}`);
  }
}
