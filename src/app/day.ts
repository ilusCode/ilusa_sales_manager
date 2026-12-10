import { formatDate } from '@angular/common';

const ONE_DAY = 24 * 60 * 60 * 1000;

/** The day of a date, as `yyyy-MM-dd`. */
export function dayOf(date: string | Date): string {
  return formatDate(date, 'yyyy-MM-dd', 'en-US');
}

/** How many days there are from one day to another; negative if `to` comes first. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / ONE_DAY);
}

/** Whether it is a day that exists, as `yyyy-MM-dd`. */
export function isDay(text: string): boolean {
  return /^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(text));
}
