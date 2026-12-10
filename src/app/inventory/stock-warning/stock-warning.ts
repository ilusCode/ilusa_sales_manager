import { DecimalPipe } from '@angular/common';
import { Component, computed, ElementRef, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../icon';

/**
 * Dialog for when a product's stock is changed by hand: it warns before lowering it, and does not
 * let it be raised. Opened with `open(name, stock, wanted)`.
 */
@Component({
  selector: 'app-stock-warning',
  imports: [DecimalPipe, Icon, RouterLink],
  templateUrl: './stock-warning.html',
  styleUrl: '../../cash/dialog.scss',
})
export class StockWarning {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** It was confirmed that the stock is lowered. */
  readonly confirmed = output();
  /** The stock is left as it was. */
  readonly kept = output();

  protected readonly name = signal('');
  protected readonly stock = signal(0);
  protected readonly wanted = signal(0);
  protected readonly raised = computed(() => this.wanted() > this.stock());

  open(name: string, stock: number, wanted: number): void {
    this.name.set(name);
    this.stock.set(stock);
    this.wanted.set(wanted);
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected confirm(): void {
    this.close();
    this.confirmed.emit();
  }

  protected keep(): void {
    this.close();
    this.kept.emit();
  }
}
