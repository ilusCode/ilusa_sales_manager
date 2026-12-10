import { formatDate } from '@angular/common';
import { balance, PaymentMethod, Sale, subtract, sum } from '../sales/sale';

export interface ExpenseData {
  description: string;
  amount: number;
}

/** Money taken out of the cash drawer to pay for something. */
export interface Expense extends ExpenseData {
  id: string;
  date: string;
}

export type Amounts = Record<PaymentMethod, number>;

/** The money that came in and went out on a day. */
export interface DayTotals {
  /** What was charged right away. */
  sales: Amounts;
  /** What was paid of the sales left pending. */
  payments: Amounts;
  /** What was returned for canceled sales, whichever day they were made. */
  refunds: Amounts;
  expenses: number;
  /** Sales made that day. */
  salesCount: number;
  /** What was left to pay of those sales. */
  owed: number;
}

/** What is stored of a day. */
export interface CashCut {
  /** The day, as `yyyy-MM-dd`. */
  id: string;
  /** Only once the day is over: from then on, its totals only change if an expense is corrected. */
  closedAt?: string;
  totals?: DayTotals;
  /** The cash the user counted. */
  counted?: number;
}

/** A day's cash cut, whether or not it is over. */
export interface DayCut {
  day: string;
  closed: boolean;
  totals: DayTotals;
  counted?: number;
}

type Movement = {
  date: string;
  type: 'sales' | 'payments' | 'refunds';
  paymentMethod: PaymentMethod;
  amount: number;
};

export function dayOf(date: string | Date): string {
  return formatDate(date, 'yyyy-MM-dd', 'en-US');
}

/** The days with something to report, from oldest to newest. */
export function activeDays(sales: Sale[], expenses: Expense[]): string[] {
  const dates = [
    ...sales.map((s) => s.date),
    ...sales.flatMap(movementsOf).map((m) => m.date),
    ...expenses.map((e) => e.date),
  ];
  return [...new Set(dates.map(dayOf))].sort();
}

export function dayTotals(day: string, sales: Sale[], expenses: Expense[]): DayTotals {
  const movements = sales.flatMap(movementsOf).filter((m) => dayOf(m.date) === day);
  const total = (type: Movement['type'], method: PaymentMethod) =>
    sum(
      movements.filter((m) => m.type === type && m.paymentMethod === method).map((m) => m.amount),
    );
  const totals = (type: Movement['type']): Amounts => ({
    cash: total(type, 'cash'),
    card: total(type, 'card'),
    transfer: total(type, 'transfer'),
  });
  const made = sales.filter((s) => dayOf(s.date) === day && !s.canceledAt);
  return {
    sales: totals('sales'),
    payments: totals('payments'),
    refunds: totals('refunds'),
    expenses: sum(expenses.filter((e) => dayOf(e.date) === day).map((e) => e.amount)),
    salesCount: made.length,
    owed: sum(made.map(balance)),
  };
}

/** What is left of that payment method; for cash, what should be in the drawer. */
export function netOf(totals: DayTotals, method: PaymentMethod): number {
  const income = sum([totals.sales[method], totals.payments[method]]);
  const spent = method === 'cash' ? totals.expenses : 0;
  return subtract(income, sum([totals.refunds[method], spent]));
}

export function netTotal(totals: DayTotals): number {
  return sum([netOf(totals, 'cash'), netOf(totals, 'card'), netOf(totals, 'transfer')]);
}

/** Positive if there is extra cash, negative if some is missing; `undefined` if not counted. */
export function cashDifference({ counted, totals }: DayCut): number | undefined {
  return counted === undefined ? undefined : subtract(counted, netOf(totals, 'cash'));
}

function movementsOf({ date, total, paymentMethod, payments = [], canceledAt }: Sale): Movement[] {
  const received: Movement[] =
    paymentMethod === 'pending'
      ? payments.map((p) => ({ ...p, type: 'payments' }))
      : [{ date, type: 'sales', paymentMethod, amount: total }];
  if (!canceledAt) return received;
  return [
    ...received,
    ...received.map((m): Movement => ({ ...m, type: 'refunds', date: canceledAt })),
  ];
}
