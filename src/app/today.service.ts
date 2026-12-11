import { computed, Injectable, signal } from '@angular/core';
import { minuteOf } from './day';

/** The current time, kept up to date with `refresh`. */
@Injectable({ providedIn: 'root' })
export class Today {
  private readonly _now = signal(minuteOf(new Date()));
  /** The current minute, as `yyyy-MM-ddTHH:mm`. */
  readonly now = this._now.asReadonly();
  /** The current day, as `yyyy-MM-dd`. */
  readonly day = computed(() => this.now().slice(0, 10));

  refresh(): void {
    this._now.set(minuteOf(new Date()));
  }
}
