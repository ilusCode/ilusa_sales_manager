import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { IconButton } from '../../ui/icon-button';
import { Submission } from '../../data/submission';
import { Today } from '../../today.service';
import { Sale } from '../sale';
import { SalesService } from '../sales.service';

/** Dialog to choose by when a pending sale must be paid. Opened with `open(sale)`. */
@Component({
  selector: 'app-due-date',
  imports: [IconButton],
  templateUrl: './due-date.html',
  styleUrl: '../../cash/dialog.scss',
})
export class DueDate {
  private readonly sales = inject(SalesService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

  private readonly id = signal('');
  protected readonly sale = computed(() => this.sales.get(this.id()));
  protected readonly today = inject(Today).day;
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;

  open(sale: Sale): void {
    this.id.set(sale.id);
    this.error.set('');
    this.field().nativeElement.value = sale.dueDate ?? '';
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected async save(): Promise<void> {
    const day = this.field().nativeElement.value;
    const invalid = !day
      ? 'Elige una fecha.'
      : day < this.today() && day !== this.sale()?.dueDate
        ? 'Elige hoy o un día posterior.'
        : '';
    if (invalid) {
      this.error.set(invalid);
      this.field().nativeElement.focus();
      return;
    }
    await this.set(day);
  }

  protected async set(day: string | undefined): Promise<void> {
    const action = () => this.sales.setDueDate(this.id(), day);
    if (await this.submission.run(action)) this.close();
  }
}
