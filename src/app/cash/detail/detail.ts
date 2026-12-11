import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  LOCALE_ID,
  signal,
  viewChild,
} from '@angular/core';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { Submission } from '../../data/submission';
import { Receipt } from '../../downloads/receipt/receipt';
import { Ticket } from '../../downloads/ticket';
import { Icon } from '../../icon';
import { PAYMENT_METHODS, PaymentMethod, sum } from '../../sales/sale';
import { ExpenseForm } from '../expense-form/expense-form';
import { Amounts, cashDifference, DayCut, Expense, netOf, netTotal } from '../cash-cut';
import { CashStatus } from '../cash-status';
import { cutTicket } from '../cut-ticket';
import { CashService } from '../cash.service';
import { CountCash } from '../count-cash/count-cash';

@Component({
  selector: 'app-cash-cut-detail',
  imports: [
    IconButton,
    ExpenseForm,
    CashStatus,
    CountCash,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    Icon,
    Receipt,
    RouterLink,
  ],
  templateUrl: './detail.html',
  styleUrl: './detail.scss',
})
export class CashCutDetail {
  private readonly locale = inject(LOCALE_ID);
  private readonly cash = inject(CashService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly day = input.required<string>();
  protected readonly cut = computed(() => this.cash.get(this.day()));
  protected readonly isToday = computed(() => this.day() === this.cash.today());
  protected readonly expenses = computed(() => this.cash.expensesOf(this.day()));
  protected readonly methods = Object.entries(PAYMENT_METHODS) as [PaymentMethod, string][];
  protected readonly netOf = netOf;
  protected readonly netTotal = netTotal;
  protected readonly difference = cashDifference;

  /** What came in and went out, with the sign it adds up with. */
  protected readonly rows = computed(() => {
    const totals = this.cut()?.totals;
    if (!totals) return [];
    const row = (name: string, amounts: Amounts, sign: 1 | -1) => {
      const values = this.methods.map(([method]) => amounts[method] * sign);
      return { name, values: [...values, sum(values)] };
    };
    const spent = { cash: totals.expenses, card: 0, transfer: 0 };
    return [
      row('Ventas', totals.sales, 1),
      row('Pagos de pendientes y anticipos', totals.payments, 1),
      row('Cancelaciones y devoluciones', totals.refunds, -1),
      row('Gastos', spent, -1),
    ];
  });

  protected readonly toRemove = signal<Expense | undefined>(undefined);
  protected readonly submission = new Submission();

  protected confirm(expense: Expense): void {
    this.toRemove.set(expense);
    this.submission.error.set('');
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected async remove(): Promise<void> {
    const expense = this.toRemove();
    if (!expense) return;
    const action = () => this.cash.removeExpense(expense.id);
    if (await this.submission.run(action, 'eliminar')) this.close();
  }

  protected ticket(cut: DayCut): Ticket {
    return cutTicket(cut, this.cash.expensesOf(cut.day), this.locale);
  }
}
