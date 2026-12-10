import { DecimalPipe } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Submission } from '../../data/submission';
import { InventoryService } from '../inventory.service';
import { MAX_STOCK, Product } from '../product';

/** Dialog to add units to a product. Opened with `open(product)`. */
@Component({
  selector: 'app-add-stock',
  imports: [DecimalPipe],
  templateUrl: './add-stock.html',
  styleUrl: './add-stock.scss',
})
export class AddStock {
  private readonly inventory = inject(InventoryService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  private readonly selected = signal<Product | undefined>(undefined);
  /** Current data, in case the stock changed in another tab. */
  protected readonly product = computed(() => {
    const selected = this.selected();
    return selected && (this.inventory.get(selected.id) ?? selected);
  });
  private readonly quantity = signal(NaN);
  /** Resulting stock, or `null` if the quantity is not valid. */
  protected readonly newStock = computed(() => {
    const quantity = this.quantity();
    const total = (this.product()?.stock ?? 0) + quantity;
    return Number.isInteger(quantity) && quantity > 0 && total <= MAX_STOCK ? total : null;
  });
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;

  open(product: Product): void {
    this.selected.set(product);
    this.setQuantity(NaN);
    this.field().nativeElement.value = '';
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected setQuantity(quantity: number): void {
    this.quantity.set(quantity);
    this.error.set('');
  }

  protected async add(event: Event): Promise<void> {
    event.preventDefault();
    const product = this.product();
    if (!product) return;
    const quantity = this.quantity();
    if (this.newStock() === null) {
      this.error.set(
        Number.isInteger(quantity) && quantity > 0
          ? 'La cantidad es demasiado grande.'
          : 'Escribe un número entero mayor que 0.',
      );
      this.field().nativeElement.focus();
      return;
    }
    if (!this.inventory.get(product.id)) {
      this.error.set('Este producto ya no existe en el inventario.');
      return;
    }
    const action = () => this.inventory.addStock(product.id, quantity);
    if (await this.submission.run(action)) this.close();
  }
}
