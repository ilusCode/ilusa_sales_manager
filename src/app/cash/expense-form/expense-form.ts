import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { IconButton } from '../../ui/icon-button';
import { Submission } from '../../data/submission';
import { toCents } from '../../sales/sale';
import { Expense } from '../cash-cut';
import { CashService } from '../cash.service';

/** Dialog to record or change money taken out of the cash drawer. Opened with `open(expense?)`. */
@Component({
  selector: 'app-expense-form',
  imports: [IconButton],
  templateUrl: './expense-form.html',
  styleUrl: '../dialog.scss',
})
export class ExpenseForm {
  private readonly cash = inject(CashService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly description = viewChild.required<ElementRef<HTMLInputElement>>('description');
  private readonly amount = viewChild.required<ElementRef<HTMLInputElement>>('amount');

  /** The expense being changed; empty if it is a new one. */
  protected readonly id = signal('');
  protected readonly descriptionError = signal('');
  protected readonly amountError = signal('');
  protected readonly submission = new Submission();

  open(expense?: Expense): void {
    this.id.set(expense?.id ?? '');
    this.description().nativeElement.value = expense?.description ?? '';
    this.amount().nativeElement.value = String(expense?.amount ?? '');
    this.clearErrors();
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected clearErrors(): void {
    this.descriptionError.set('');
    this.amountError.set('');
    this.submission.error.set('');
  }

  protected async save(): Promise<void> {
    const description = this.description().nativeElement;
    const amount = this.amount().nativeElement;
    this.descriptionError.set(description.value.trim() ? '' : 'Escribe en qué se gastó.');
    this.amountError.set(toCents(amount.valueAsNumber) > 0 ? '' : 'Escribe un número mayor que 0.');
    if (this.descriptionError()) return description.focus();
    if (this.amountError()) return amount.focus();
    const id = this.id();
    const data = { description: description.value, amount: amount.valueAsNumber };
    const action = () => (id ? this.cash.updateExpense(id, data) : this.cash.addExpense(data));
    if (await this.submission.run(action)) this.close();
  }
}
