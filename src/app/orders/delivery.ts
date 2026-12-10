import { formatDate } from '@angular/common';
import { dayBefore, dayOf, daysBetween } from '../day';
import { closeness, DueStatus } from '../sales/due';
import { isOpen, Order } from './order';

type Delivery = Pick<Order, 'deliveryDate' | 'deliveryTime'>;

/** Whether the time it had to be delivered at has passed. */
function hasPassed({ deliveryDate, deliveryTime = '23:59' }: Delivery, now: string): boolean {
  return `${deliveryDate}T${deliveryTime}` < now;
}

/** How close its delivery is; `undefined` if it has no date or it is not to be delivered. */
export function deliveryStatus(order: Order, now: string): DueStatus | undefined {
  if (!order.deliveryDate || !isOpen(order)) return undefined;
  return hasPassed(order, now) ? 'overdue' : closeness(order.deliveryDate, now.slice(0, 10));
}

/** `Se entrega mañana a las 5:00 p.m.`, `Debió entregarse hace 3 días`… */
export function deliveryText(delivery: Delivery, now: string, locale: string): string {
  const { deliveryDate = '', deliveryTime } = delivery;
  const days = daysBetween(now.slice(0, 10), deliveryDate);
  const time = deliveryTime ? ` ${atTime(deliveryTime, locale)}` : '';
  if (days === 0)
    return `${hasPassed(delivery, now) ? 'Debió entregarse' : 'Se entrega'} hoy${time}`;
  if (days === 1) return `Se entrega mañana${time}`;
  if (days === -1) return 'Debió entregarse ayer';
  return days > 0 ? `Se entrega en ${days} días` : `Debió entregarse hace ${-days} días`;
}

/** `5:00 p.m.` */
export function timeText(time: string, locale: string): string {
  return formatDate(`2000-01-01T${time}`, 'h:mm a', locale);
}

/** `a las 5:00 p.m.` */
export function atTime(time: string, locale: string): string {
  return `${/^(01|13)/.test(time) ? 'a la' : 'a las'} ${timeText(time, locale)}`;
}

/**
 * Whether its customer should be contacted because it is delivered within 24 hours; if it has no
 * time, since the day before. Not if it was ordered the very day it is delivered.
 */
export function needsReminder(order: Order, now: string): boolean {
  const { date, deliveryDate, deliveryTime = '00:00', contactedFor } = order;
  if (!deliveryDate || !isOpen(order) || contactedFor === deliveryDate) return false;
  return (
    now >= `${dayBefore(deliveryDate)}T${deliveryTime}` &&
    !hasPassed(order, now) &&
    dayOf(date) !== deliveryDate
  );
}

/** The ones to deliver sooner go first; without a date, the oldest first. */
export function byDeliveryDate(a: Order, b: Order): number {
  // Without a time, it can be at any time of the day; without a date, any day.
  const [first, second] = [a, b].map(
    ({ deliveryDate = '9999', deliveryTime = '24:00' }) => `${deliveryDate}T${deliveryTime}`,
  );
  if (first === second) return a.date < b.date ? -1 : 1;
  return first < second ? -1 : 1;
}
