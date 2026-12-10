import { dayOf, daysBetween } from '../day';
import { closeness, DueStatus } from '../sales/due';
import { isOpen, Order } from './order';

/** How close its delivery date is; `undefined` if it has none or it is not to be delivered. */
export function deliveryStatus(order: Order, today: string): DueStatus | undefined {
  return order.deliveryDate && isOpen(order) ? closeness(order.deliveryDate, today) : undefined;
}

/** `Se entrega mañana`, `Debió entregarse hace 3 días`… */
export function deliveryText(day: string, today: string): string {
  const days = daysBetween(today, day);
  if (days === 0) return 'Se entrega hoy';
  if (days === 1) return 'Se entrega mañana';
  if (days === -1) return 'Debió entregarse ayer';
  return days > 0 ? `Se entrega en ${days} días` : `Debió entregarse hace ${-days} días`;
}

/**
 * Whether its customer should be contacted because it is delivered within 24 hours: since it has no
 * time, from the day before. Not if it was ordered the very day it is delivered.
 */
export function needsReminder(order: Order, today: string): boolean {
  const { date, deliveryDate, contactedFor } = order;
  if (!deliveryDate || !isOpen(order) || contactedFor === deliveryDate) return false;
  const days = daysBetween(today, deliveryDate);
  return (days === 0 || days === 1) && dayOf(date) !== deliveryDate;
}

/** The ones to deliver sooner go first; without a date, the oldest first. */
export function byDeliveryDate(a: Order, b: Order): number {
  if (a.deliveryDate === b.deliveryDate) return a.date < b.date ? -1 : 1;
  if (!a.deliveryDate || !b.deliveryDate) return a.deliveryDate ? -1 : 1;
  return a.deliveryDate < b.deliveryDate ? -1 : 1;
}
