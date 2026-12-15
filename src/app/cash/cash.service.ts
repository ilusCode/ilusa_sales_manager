import { formatCurrency, formatDate } from '@angular/common';
import { computed, inject, Injectable, LOCALE_ID } from '@angular/core';
import { Store } from '../data/store.service';
import { dayOf } from '../day';
import { HistoryService } from '../history/history.service';
import { NotificationsService } from '../notifications/notifications.service';
import { toCents } from '../sales/sale';
import { Today } from '../today.service';
import { Access } from '../users/access';
import {
  activeDays,
  CashCut,
  DayCut,
  dayTotals,
  Expense,
  ExpenseData,
  netOf,
  netTotal,
} from './cash-cut';
import { newId } from '../new-id';

const ONE_MINUTE = 60_000;

/** The cash cut of each day, which is saved by itself when the day is over. */
@Injectable({ providedIn: 'root' })
export class CashService {
  private readonly store = inject(Store);
  private readonly history = inject(HistoryService);
  private readonly notifications = inject(NotificationsService);
  private readonly locale = inject(LOCALE_ID);
  private readonly sales = this.store.list('sales');
  private readonly orders = this.store.list('orders');
  private readonly cuts = this.store.list('cashCuts');
  readonly expenses = this.store.list('expenses');
  private readonly clock = inject(Today);
  private readonly access = inject(Access);
  readonly today = this.clock.day;
  private closing = false;
  private started = false;

  /** Today and every day with something to report, from newest to oldest. */
  readonly days = computed(() => {
    const days = [
      this.today(),
      ...activeDays(this.sales(), this.expenses(), this.orders()),
      ...this.cuts().map((c) => c.id),
    ];
    return [...new Set(days)].sort((a, b) => b.localeCompare(a)).map((day) => this.cutOf(day));
  });

  get(day: string): DayCut | undefined {
    return this.days().find((c) => c.day === day);
  }

  expensesOf(day: string): Expense[] {
    return this.expenses().filter((e) => dayOf(e.date) === day);
  }

  /** Closes the days that are over, now and as each one ends, if the person may change the cash. */
  start(): void {
    if (this.started) return;
    this.started = true;
    void this.check();
    setInterval(() => void this.check(), ONE_MINUTE);
  }

  private async check(): Promise<void> {
    this.clock.refresh();
    // Only who may change the cash closes the days; the cut waits for one of them.
    if (!this.access.can('cash')) return;
    if (this.closing || !this.daysToClose().length) return;
    this.closing = true;
    try {
      await this.closeDays();
    } catch {
      // It will be retried in a minute.
    } finally {
      this.closing = false;
    }
  }

  async closeDays(): Promise<void> {
    const days = await this.store.save(() => {
      const days = this.daysToClose();
      const closedAt = new Date().toISOString();
      for (const day of days) {
        const { totals } = this.cutOf(day);
        this.put(day, { closedAt, totals });
        this.history.record({
          type: 'cashCut',
          name: `Corte del ${this.dayText(day)}`,
          detail:
            `Total: ${this.money(netTotal(totals))}. ` +
            `Efectivo en caja: ${this.money(netOf(totals, 'cash'))}`,
          changes: [],
        });
      }
      return days;
    });
    if (days.length === 1) {
      this.notifications.show(`Se hizo el corte de caja del ${this.dayText(days[0])}.`);
    } else if (days.length) {
      this.notifications.show(`Se hicieron ${days.length} cortes de caja.`);
    }
  }

  /** Records the cash counted on a day, which can also be after it is over. */
  async count(day: string, counted: number): Promise<void> {
    if (!(counted >= 0)) throw new Error('The amount is not valid.');
    await this.store.save(() => this.put(day, { counted: toCents(counted) / 100 }));
    this.notifications.show('Se guardó el efectivo contado.');
  }

  async addExpense(input: ExpenseData): Promise<void> {
    const { amount } = await this.store.save(() => this.recordExpense(input));
    this.notifications.show(`Se registró un gasto de ${this.money(amount)}.`);
  }

  /** Used inside `Store.save`. */
  recordExpense(input: ExpenseData): Expense {
    const data = validExpense(input);
    const expense = { ...data, id: newId(), date: new Date().toISOString() };
    this.store.put('expenses', [...this.expenses(), expense]);
    this.logExpense('expenseAdded', data.description, this.money(data.amount));
    return expense;
  }

  /** If its day is already over, its cash cut is corrected too. */
  async updateExpense(id: string, input: ExpenseData): Promise<void> {
    const data = validExpense(input);
    await this.store.save(() => {
      const previous = this.expenses().find((e) => e.id === id);
      if (!previous) throw new Error('The expense no longer exists.');
      const { description, amount } = previous;
      if (description === data.description && amount === data.amount) return;
      this.store.put(
        'expenses',
        this.expenses().map((e) => (e.id === id ? { ...e, ...data } : e)),
      );
      this.correctExpenses(dayOf(previous.date));
      const detail = [
        description === data.description ? '' : `Antes: ${description}`,
        amount === data.amount ? '' : `${this.money(amount)} → ${this.money(data.amount)}`,
      ];
      this.logExpense('expenseUpdated', data.description, detail.filter(Boolean).join('. '));
    });
    this.notifications.show('Se modificó el gasto.');
  }

  /** If its day is already over, its cash cut is corrected too. */
  async removeExpense(id: string): Promise<void> {
    const removed = await this.store.save(() => this.dropExpense(id));
    if (!removed) return;
    this.notifications.show(`Se eliminó un gasto de ${this.money(removed.amount)}.`);
  }

  /** Returns the expense, if it existed. Used inside `Store.save`. */
  dropExpense(id: string): Expense | undefined {
    const expense = this.expenses().find((e) => e.id === id);
    if (!expense) return undefined;
    this.store.put(
      'expenses',
      this.expenses().filter((e) => e !== expense),
    );
    this.correctExpenses(dayOf(expense.date));
    this.logExpense('expenseRemoved', expense.description, this.money(expense.amount));
    return expense;
  }

  private correctExpenses(day: string): void {
    const totals = this.stored(day)?.totals;
    if (!totals) return;
    const { expenses } = dayTotals(day, [], this.expenses());
    this.put(day, { totals: { ...totals, expenses } });
  }

  private daysToClose(): string[] {
    const today = dayOf(new Date());
    const days = [
      ...activeDays(this.sales(), this.expenses(), this.orders()),
      ...this.cuts().map((c) => c.id),
    ];
    return [...new Set(days)]
      .filter((day) => day < today && !this.isClosed(day))
      .sort((a, b) => a.localeCompare(b));
  }

  private isClosed(day: string): boolean {
    return !!this.stored(day)?.closedAt;
  }

  private cutOf(day: string): DayCut {
    const cut = this.stored(day);
    return {
      day,
      closed: !!cut?.closedAt,
      totals: cut?.totals ?? dayTotals(day, this.sales(), this.expenses(), this.orders()),
      counted: cut?.counted,
    };
  }

  private stored(day: string): CashCut | undefined {
    return this.cuts().find((c) => c.id === day);
  }

  private put(day: string, changes: Partial<CashCut>): void {
    const others = this.cuts().filter((c) => c.id !== day);
    this.store.put('cashCuts', [...others, { id: day, ...this.stored(day), ...changes }]);
  }

  private logExpense(
    type: 'expenseAdded' | 'expenseUpdated' | 'expenseRemoved',
    name: string,
    detail: string,
  ): void {
    this.history.record({ type, name, detail, changes: [] });
  }

  private dayText(day: string): string {
    return formatDate(day, 'd MMM y', this.locale);
  }

  private money(amount: number): string {
    return formatCurrency(amount, this.locale, '$', 'MXN');
  }
}

function validExpense({ description, amount }: ExpenseData): ExpenseData {
  const data = { description: description.trim(), amount: toCents(amount) / 100 };
  if (!(data.amount > 0) || !data.description) throw new Error('The expense is not valid.');
  return data;
}
