import { DecimalPipe } from '@angular/common';
import { Component, computed, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { IconButton } from '../../ui/icon-button';
import { Submission } from '../../data/submission';
import { InventoryService } from '../inventory.service';
import { Product, canDelete } from '../product';

/** Dialog that asks for confirmation before deleting. Opened with `open(product)`. */
@Component({
  selector: 'app-delete-product',
  imports: [IconButton, DecimalPipe],
  templateUrl: './delete-product.html',
  styleUrl: './delete-product.scss',
})
export class DeleteProduct {
  private readonly inventory = inject(InventoryService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Emits the removed product. */
  readonly removed = output<Product>();
  private readonly selected = signal<Product | undefined>(undefined);
  /** Current data, in case the stock changed in another tab. */
  protected readonly product = computed(() => {
    const selected = this.selected();
    return selected && (this.inventory.get(selected.id) ?? selected);
  });
  protected readonly locked = computed(() => {
    const product = this.product();
    return !!product && !canDelete(product);
  });
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;

  open(product: Product): void {
    this.selected.set(product);
    this.error.set('');
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected async remove(): Promise<void> {
    const product = this.product();
    if (!product || this.locked()) return;
    if (!(await this.submission.run(() => this.inventory.remove(product.id), 'eliminar'))) return;
    this.close();
    this.removed.emit(product);
  }
}
