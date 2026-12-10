import { Injectable, signal } from '@angular/core';
import { dayOf } from './day';

/** The current day, as `yyyy-MM-dd`, kept up to date with `refresh`. */
@Injectable({ providedIn: 'root' })
export class Today {
  private readonly _day = signal(dayOf(new Date()));
  readonly day = this._day.asReadonly();

  refresh(): void {
    this._day.set(dayOf(new Date()));
  }
}
