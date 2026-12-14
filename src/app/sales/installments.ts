import { dayOf } from '../day';
import { balance, Sale, sum, toCents } from './sale';

/** The most monthly payments a sale can be split into. */
export const MAX_INSTALLMENTS = 6;

/** One of the monthly payments a sale is split into. */
export interface Installment {
  /** From 1. */
  number: number;
  /** The day it must be paid by, as `yyyy-MM-dd`. */
  date: string;
  amount: number;
  /** What has been paid of it; payments cover the installments in order. */
  paid: number;
}

/** Whether it is a number of monthly payments a sale can be split into. */
export function isInstallments(months: number): boolean {
  return Number.isInteger(months) && months >= 2 && months <= MAX_INSTALLMENTS;
}

/** The same day `months` months later; the last day of that month if it has fewer days. */
export function addMonths(day: string, months: number): string {
  const [year, month, date] = day.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0));
  target.setUTCDate(Math.min(date, last.getUTCDate()));
  return target.toISOString().slice(0, 10);
}

/**
 * `owed` split into `months` payments, one a month from the day after `start`'s month. The cents
 * that do not split evenly go to the first ones.
 */
export function installmentPlan(
  owed: number,
  months: number,
  start: string,
): { date: string; amount: number }[] {
  const cents = toCents(owed);
  const base = Math.floor(cents / months);
  const extra = cents - base * months;
  return Array.from({ length: months }, (_, i) => ({
    date: addMonths(start, i + 1),
    amount: (base + (i < extra ? 1 : 0)) / 100,
  }));
}

/**
 * The monthly payments of a sale split into them; empty if it is not. What was paid on the spot is
 * not split, and what is paid later covers them in order, so paying more moves the next ones ahead.
 */
export function installments(sale: Sale): Installment[] {
  if (!sale.installments) return [];
  const payments = sale.payments ?? [];
  const onSale = sum(payments.filter((p) => p.onSale).map((p) => p.amount));
  let paid = toCents(sum(payments.filter((p) => !p.onSale).map((p) => p.amount)));
  const owed = (toCents(sale.total) - toCents(onSale)) / 100;
  return installmentPlan(owed, sale.installments, dayOf(sale.date)).map((plan, i) => {
    const covered = Math.min(paid, toCents(plan.amount));
    paid -= covered;
    return { number: i + 1, ...plan, paid: covered / 100 };
  });
}

/** The first one not fully paid yet; `undefined` if nothing is owed or it is not split. */
export function nextInstallment(sale: Sale): Installment | undefined {
  if (balance(sale) <= 0) return undefined;
  return installments(sale).find((i) => toCents(i.paid) < toCents(i.amount));
}

/** The day it must be paid by: its next monthly payment's, or the due date it was given. */
export function dueDay(sale: Sale): string | undefined {
  return sale.installments ? nextInstallment(sale)?.date : sale.dueDate;
}
