import { formatDate } from '@angular/common';
import { dayOf, minuteOf } from '../day';
import { ContactAttempt, Order } from './order';

export const CONTACT_RESULTS = {
  contacted: 'Ya lo contacté',
  noAnswer: 'No contesta',
} as const;

export type ContactResult = keyof typeof CONTACT_RESULTS;

/** Every how many minutes there can be another reminder to contact who did not answer. */
export const REMINDER_INTERVALS: readonly (readonly [minutes: number, text: string])[] = [
  [15, '15 minutos'],
  [30, '30 minutos'],
  [60, '1 hora'],
  [120, '2 horas'],
  [180, '3 horas'],
  [240, '4 horas'],
];

export const DEFAULT_INTERVAL = 60;

const ONE_MINUTE = 60 * 1000;

/**
 * The last attempt to contact its customer about the current delivery date, if they did not answer;
 * the attempts for an earlier date no longer count.
 */
export function unanswered(order: Order): ContactAttempt | undefined {
  const last = order.contactAttempts?.at(-1);
  return last?.result === 'noAnswer' && last.deliveryDate === order.deliveryDate ? last : undefined;
}

/** How many reminders there have been since an attempt without an answer; 0 until the first one. */
export function remindersSince({ date, remindEvery }: ContactAttempt, now: string): number {
  if (!remindEvery) return 0;
  // Both without seconds, so it is at the minute that is shown.
  const minutes = (Date.parse(now) - Date.parse(minuteOf(new Date(date)))) / ONE_MINUTE;
  return Math.max(0, Math.floor(minutes / remindEvery));
}

/** When the next reminder is, as `yyyy-MM-ddTHH:mm`. */
export function nextReminder(attempt: ContactAttempt, now: string): string {
  const minutes = (remindersSince(attempt, now) + 1) * (attempt.remindEvery ?? DEFAULT_INTERVAL);
  return minuteOf(new Date(Date.parse(attempt.date) + minutes * ONE_MINUTE));
}

/** `5:00 p.m.`, or `12 dic, 9:00 a.m.` if it is not today. */
export function momentText(date: string, now: string, locale: string): string {
  const format = dayOf(date) === now.slice(0, 10) ? 'h:mm a' : 'd MMM, h:mm a';
  return formatDate(date, format, locale);
}
