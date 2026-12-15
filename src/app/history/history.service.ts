import { inject, Injectable } from '@angular/core';
import { Api } from '../data/api';
import { Store } from '../data/store.service';
import { HistoryEntry } from './history-entry';
import { newId } from '../new-id';

/** All the changes, from oldest to newest. */
@Injectable({ providedIn: 'root' })
export class HistoryService {
  private readonly store = inject(Store);
  private readonly api = inject(Api);
  readonly entries = this.store.list('history');

  /**
   * Records a change. Used inside `Store.save`, so they are saved together. The service writes who
   * made it, whoever is signed in; it is set here too so the screen shows it right away.
   */
  record(entry: Omit<HistoryEntry, 'id' | 'date' | 'user' | 'username'>): void {
    const user = this.api.user();
    this.store.put('history', [
      ...this.entries(),
      {
        ...entry,
        id: newId(),
        date: new Date().toISOString(),
        ...(user && { user: user.name, username: user.username }),
      },
    ]);
  }
}
