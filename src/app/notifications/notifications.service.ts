import { Injectable, signal } from '@angular/core';

export interface Notice {
  id: number;
  message: string;
  date: Date;
}

const DURATION_MS = 4000;
const MAX_RECENT = 10;

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly _current = signal<string>('');
  /** The one being shown; empty if there is none. */
  readonly current = this._current.asReadonly();

  private readonly _recent = signal<readonly Notice[]>([]);
  /** The last ones, newest first. */
  readonly recent = this._recent.asReadonly();

  private nextId = 1;
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** Shows it for a moment, and keeps it among the recent ones. */
  show(message: string): void {
    const notice = { id: this.nextId++, message, date: new Date() };
    this._recent.update((list) => [notice, ...list].slice(0, MAX_RECENT));
    this.flash(message);
  }

  /** Only shows it for a moment. */
  flash(message: string): void {
    this._current.set(message);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this._current.set(''), DURATION_MS);
  }

  clear(): void {
    this._recent.set([]);
  }
}
