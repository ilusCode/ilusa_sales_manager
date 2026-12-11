import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { IconButton } from '../../ui/icon-button';
import { Submission } from '../../data/submission';
import { netOf } from '../cash-cut';
import { CashService } from '../cash.service';

/** Dialog to enter the cash there is in the drawer. Opened with `open(day)`. */
@Component({
  selector: 'app-count-cash',
  imports: [IconButton, CurrencyPipe, DatePipe],
  templateUrl: './count-cash.html',
  styleUrl: '../dialog.scss',
})
export class CountCash {
  private readonly cash = inject(CashService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  protected readonly day = signal('');
  protected readonly expected = computed(() => {
    const cut = this.cash.get(this.day());
    return cut ? netOf(cut.totals, 'cash') : 0;
  });
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;

  open(day: string): void {
    this.day.set(day);
    this.error.set('');
    const field = this.field().nativeElement;
    field.value = String(this.cash.get(day)?.counted ?? '');
    this.dialog().nativeElement.showModal();
    field.select();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected async save(): Promise<void> {
    const field = this.field().nativeElement;
    const counted = field.valueAsNumber;
    if (!(counted >= 0)) {
      this.error.set('Escribe cuánto hay; si no hay nada, escribe 0.');
      field.focus();
      return;
    }
    if (await this.submission.run(() => this.cash.count(this.day(), counted))) this.close();
  }
}
