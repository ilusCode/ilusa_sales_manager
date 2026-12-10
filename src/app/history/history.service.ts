import { inject, Injectable } from '@angular/core';
import { Store } from '../data/store.service';
import { HistoryEntry } from './history-entry';

/** All the changes, from oldest to newest. */
@Injectable({ providedIn: 'root' })
export class HistoryService {
  private readonly store = inject(Store);
  readonly entries = this.store.list('history');

  /** Records a change. Used inside `Store.save`, so they are saved together. */
  record(entry: Omit<HistoryEntry, 'id' | 'date'>): void {
    this.store.put('history', [
      ...this.entries(),
      { ...entry, id: crypto.randomUUID(), date: new Date().toISOString() },
    ]);
  }
}
