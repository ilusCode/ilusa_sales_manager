import { inject, Injectable, Signal, signal, WritableSignal } from '@angular/core';
import { Api, Conflict } from './api';
import { Collection, COLLECTIONS, compare, AppData, emptyData } from './data';

const MAX_ATTEMPTS = 5;

/**
 * The app's data: read from the database on startup, and every change is saved there. Only changes
 * already confirmed by the database are shown.
 */
@Injectable({ providedIn: 'root' })
export class Store {
  private readonly api = inject(Api);
  private readonly lists = createLists();
  private revision = 0;
  /** Operations run one at a time. */
  private queue: Promise<unknown> = Promise.resolve();
  private updating = false;
  private listening = false;

  list<C extends Collection>(collection: C): Signal<AppData[C]> {
    return this.lists[collection].asReadonly();
  }

  /** Replaces a list. Can only be used inside `save`. */
  put<C extends Collection>(collection: C, list: AppData[C]): void {
    if (!this.updating) throw new Error('Changes must be made inside `save`.');
    this.lists[collection].set(list);
  }

  /** Reads the data and keeps listening for changes made in other tabs. */
  async load(): Promise<void> {
    await this.enqueue(() => this.read());
    if (this.listening) return;
    this.listening = true;
    this.api.listen((revision) =>
      this.enqueue(async () => {
        if (revision !== this.revision) await this.read();
      }).catch(() => {
        // It will be retried on the next event.
      }),
    );
  }

  /**
   * Runs `update`, which modifies the lists with `put`, and saves the result. It fails without
   * changing anything if `update` fails or if saving was not possible. If the data changed in
   * another tab, it reads it again and reruns `update`.
   */
  save<T>(update: () => T): Promise<T> {
    return this.enqueue(async () => {
      for (let attempt = 1; ; attempt++) {
        const before = this.snapshot();
        const { result, after } = this.dryRun(update, before);
        const changes = compare(before, after);
        try {
          if (Object.keys(changes).length) {
            this.revision = await this.api.save(this.revision, changes);
            this.show(after);
          }
          return result;
        } catch (error) {
          const shouldRetry = error instanceof Conflict && attempt < MAX_ATTEMPTS;
          // If the connection was lost, there is no way to know whether it was saved: check.
          await this.read().catch((e) => {
            if (shouldRetry) throw e;
          });
          if (!shouldRetry) throw error;
        }
      }
    });
  }

  /** Gets the outcome of the changes without ever showing them on screen. */
  private dryRun<T>(update: () => T, before: AppData): { result: T; after: AppData } {
    this.updating = true;
    try {
      const result = update();
      return { result, after: this.snapshot() };
    } finally {
      this.updating = false;
      this.show(before);
    }
  }

  private async read(): Promise<void> {
    const { revision, data } = await this.api.read();
    this.revision = revision;
    this.show(data);
  }

  private snapshot(): AppData {
    return Object.fromEntries(COLLECTIONS.map((c) => [c, this.lists[c]()])) as unknown as AppData;
  }

  private show(data: AppData): void {
    for (const collection of COLLECTIONS) {
      (this.lists[collection] as WritableSignal<unknown>).set(data[collection]);
    }
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task);
    this.queue = result.catch(() => {});
    return result;
  }
}

function createLists() {
  return Object.fromEntries(
    Object.entries(emptyData()).map(([collection, list]) => [collection, signal(list)]),
  ) as unknown as { [C in Collection]: WritableSignal<AppData[C]> };
}
