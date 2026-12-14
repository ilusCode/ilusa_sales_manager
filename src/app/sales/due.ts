import { daysBetween } from '../day';
import { dueDay } from './installments';
import { balance, Sale } from './sale';

export type DueStatus = 'overdue' | 'today' | 'soon' | 'later';

/** How close its due date is; `undefined` if it has none or nothing is owed. */
export function dueStatus(sale: Sale, today: string): DueStatus | undefined {
  const day = dueDay(sale);
  if (!day || balance(sale) <= 0) return undefined;
  return closeness(day, today);
}

export function closeness(day: string, today: string): DueStatus {
  const days = daysBetween(today, day);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  return days <= 3 ? 'soon' : 'later';
}

/** `Venció hace 3 días`, `Vence mañana`… */
export function dueText(dueDate: string, today: string): string {
  const days = daysBetween(today, dueDate);
  if (days === 0) return 'Vence hoy';
  if (days === 1) return 'Vence mañana';
  if (days === -1) return 'Venció ayer';
  return days > 0 ? `Vence en ${days} días` : `Venció hace ${-days} días`;
}

/** The ones that are due sooner go first; without a due date, the oldest first. */
export function byDueDate(a: Sale, b: Sale): number {
  const [first, second] = [dueDay(a), dueDay(b)];
  if (first === second) return a.date < b.date ? -1 : 1;
  if (!first || !second) return first ? -1 : 1;
  return first < second ? -1 : 1;
}
