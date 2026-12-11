import { DecimalPipe } from '@angular/common';
import { Component, computed, ElementRef, output, signal, viewChild } from '@angular/core';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';

const REASONS = {
  damaged: 'Merma o producto dañado',
  lost: 'Robo o extravío',
  miscount: 'Error de conteo',
  ownUse: 'Uso propio o regalo',
  other: 'Otro',
} as const;

type Reason = keyof typeof REASONS;

/**
 * Dialog for when a product's stock is changed by hand: it warns before lowering it and asks
 * for the reason, and does not let it be raised. Opened with `open(name, stock, wanted)`.
 */
@Component({
  selector: 'app-stock-warning',
  imports: [IconButton, DecimalPipe, RouterLink],
  templateUrl: './stock-warning.html',
  styleUrl: '../../cash/dialog.scss',
})
export class StockWarning {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** It was confirmed that the stock is lowered, for this reason. */
  readonly confirmed = output<string>();
  /** The stock is left as it was. */
  readonly kept = output();

  protected readonly name = signal('');
  protected readonly stock = signal(0);
  protected readonly wanted = signal(0);
  protected readonly raised = computed(() => this.wanted() > this.stock());

  protected readonly reasons = Object.entries(REASONS) as [Reason, string][];
  protected readonly maxDetail = 200;
  protected readonly reason = signal<Reason | undefined>(undefined);
  protected readonly detail = signal('');
  /** Whether it was attempted to confirm; before that, what is missing is not shown. */
  private readonly attempted = signal(false);
  private readonly missing = computed(() => {
    if (!this.reason()) return 'Elige un motivo.';
    return this.reason() === 'other' && !this.detail().trim() ? 'Escribe el motivo.' : '';
  });
  protected readonly error = computed(() => (this.attempted() ? this.missing() : ''));

  open(name: string, stock: number, wanted: number): void {
    this.name.set(name);
    this.stock.set(stock);
    this.wanted.set(wanted);
    this.reason.set(undefined);
    this.detail.set('');
    this.attempted.set(false);
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected confirm(): void {
    this.attempted.set(true);
    const reason = this.reason();
    if (!reason || this.missing()) return;
    this.close();
    const detail = this.detail().trim();
    this.confirmed.emit(detail ? `${REASONS[reason]} (${detail})` : REASONS[reason]);
  }

  protected keep(): void {
    this.close();
    this.kept.emit();
  }
}
