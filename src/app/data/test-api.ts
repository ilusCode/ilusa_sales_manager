import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { Store } from './store.service';
import { Api, Conflict, ConnectionError } from './api';
import { User } from '../users/user';
import { RELOAD } from '../reload';
import { VERSION } from '../version';
import { Changes, keyOf, COLLECTIONS, AppData, emptyData } from './data';

type Doc = AppData[keyof AppData][number];

/** Stands in for the database in tests. */
export class TestApi {
  revision = 0;
  data = emptyData();
  /** Simulates losing the connection. */
  offline = false;

  /** Signed in as an administrator, unless a test changes it. */
  readonly user = signal<User | null | undefined>({
    id: 'u1',
    username: 'ana',
    name: 'Ana',
    role: 'admin',
    active: true,
  });
  readonly needsSetup = signal(false);

  async session(): Promise<User | null> {
    if (this.offline) throw new ConnectionError();
    return this.user() ?? null;
  }

  async read() {
    if (this.offline) throw new ConnectionError();
    return structuredClone({ revision: this.revision, data: this.data });
  }

  async save(revision: number, changes: Changes): Promise<number> {
    if (this.offline) throw new ConnectionError();
    if (revision !== this.revision) throw new Conflict();
    // Same as when they are sent over the network.
    const received: Changes = JSON.parse(JSON.stringify(changes));
    for (const collection of COLLECTIONS) {
      const change = received[collection];
      if (!change) continue;
      const docs = new Map<string, Doc>(this.data[collection].map((d) => [keyOf(d), d]));
      change.remove.forEach((key) => docs.delete(key));
      change.save.forEach((d) => docs.set(keyOf(d), d));
      (this.data as unknown as Record<string, unknown>)[collection] = [...docs.values()];
    }
    return ++this.revision;
  }

  uploads = 0;
  async upload(): Promise<string> {
    if (this.offline) throw new ConnectionError();
    return `file-${++this.uploads}`;
  }

  onChange: (revision: number) => void = () => {};
  listen(onChange: (revision: number) => void): void {
    this.onChange = onChange;
  }

  readonly connections = signal(0);
  reconnect(): void {
    this.connections.update((n) => n + 1);
    this.onChange(this.revision);
  }

  /** How many times the page was opened again. */
  reloads = 0;
  latestVersion = VERSION;
  async version(): Promise<string> {
    if (this.offline) throw new ConnectionError();
    return this.latestVersion;
  }
}

/** Opens the app, as when reloading the page. */
export async function open(api: TestApi): Promise<void> {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([], withComponentInputBinding()),
      { provide: Api, useValue: api },
      { provide: RELOAD, useValue: () => api.reloads++ },
    ],
  });
  await TestBed.inject(Store).load();
}

/** Changes how many there are of a product, as if it had been bought or sold. */
export async function setStock(id: string, stock: number): Promise<void> {
  const store = TestBed.inject(Store);
  const products = store.list('products');
  await store.save(() =>
    store.put(
      'products',
      products().map((p) => (p.id === id ? { ...p, stock } : p)),
    ),
  );
}
