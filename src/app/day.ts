import { formatDate } from '@angular/common';

const ONE_DAY = 24 * 60 * 60 * 1000;

/** The day of a date, as `yyyy-MM-dd`. */
export function dayOf(date: string | Date): string {
  return formatDate(date, 'yyyy-MM-dd', 'en-US');
}

/** The minute of a date, as `yyyy-MM-ddTHH:mm`. */
export function minuteOf(date: Date): string {
  return formatDate(date, "yyyy-MM-dd'T'HH:mm", 'en-US');
}

/** The day that comes before another. */
export function dayBefore(day: string): string {
  return addDays(day, -1);
}

/** The day that many days after another; before it if `days` is negative. */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(day) + days * ONE_DAY).toISOString().slice(0, 10);
}

/** Whether it is a time of day, as `HH:mm`. */
export function isTime(text: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(text);
}

/** How many days there are from one day to another; negative if `to` comes first. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / ONE_DAY);
}

/** Whether it is a day that exists, as `yyyy-MM-dd`. */
export function isDay(text: string): boolean {
  return /^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(text));
}
