import { inject, Injectable } from '@angular/core';
import { suggestIcon } from '../categories/category';
import type { Category } from '../categories/category';
import type { Discount } from '../discounts/discount';
import type { ProductImages } from '../images/images.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { Product } from '../inventory/product';
import { Store } from './store.service';
import { Api } from './api';
import type { AppData } from './data';
import { fromLegacy } from './legacy-data';
import { readLocalImages } from './local-images';
import { newId } from '../new-id';

/** Where the app stored each list before it had a database. */
const KEYS = {
  products: 'ilusia.inventario',
  categories: 'ilusia.categorias',
  sales: 'ilusia.ventas',
  customers: 'ilusia.clientes',
  discounts: 'ilusia.descuentos',
  history: 'ilusia.historial',
};
/** Marks this browser's data as already migrated, so it is not done again. */
const MIGRATED_KEY = 'ilusia.migrado';

/** Moves the data stored in the browser to the database, without deleting it from the browser. */
@Injectable({ providedIn: 'root' })
export class Migration {
  private readonly store = inject(Store);
  private readonly api = inject(Api);
  private readonly notifications = inject(NotificationsService);

  async run(): Promise<void> {
    const localData = readLocalData();
    if (!localData) {
      await this.store.save(() => {
        // Only the first time the database is used.
        const used = this.store.list('discounts')().length || !this.isEmpty();
        const hasHistory = this.store.list('history')().length;
        if (!used && !hasHistory) this.store.put('discounts', [initialDiscount()]);
      });
      return;
    }
    if (!this.isEmpty()) {
      this.notifications.show(
        'Lo que había guardado en este navegador no se pasó, porque la base de datos ya tiene información.',
      );
      return;
    }

    const images: ProductImages[] = [];
    for (const { id, photos } of await readLocalImages()) {
      if (!localData.products.some((p) => p.id === id)) continue;
      images.push({ id, files: await Promise.all(photos.map((f) => this.api.upload(f))) });
    }
    const migrated = await this.store.save(() => {
      // Another tab may have migrated it at the same time.
      if (!this.isEmpty()) return false;
      for (const collection of Object.keys(KEYS) as (keyof typeof KEYS)[]) {
        this.store.put(collection, localData[collection] as never);
      }
      this.store.put('images', images);
      return true;
    });
    if (!migrated) return;
    localStorage.setItem(MIGRATED_KEY, new Date().toISOString());
    this.notifications.show('Tu información se pasó a la base de datos.');
  }

  private isEmpty(): boolean {
    const lists = ['products', 'categories', 'sales', 'customers'] as const;
    return lists.every((l) => !this.store.list(l)().length);
  }
}

/** `undefined` if there is nothing to migrate. */
function readLocalData(): Pick<AppData, keyof typeof KEYS> | undefined {
  if (localStorage.getItem(MIGRATED_KEY)) return undefined;
  const keys = Object.values(KEYS);
  if (keys.every((key) => !readList(key).length)) return undefined;

  const products = readList<Product>(KEYS.products);
  // Early versions did not store the category icon.
  const categories = readList<Category | string>(KEYS.categories).map((c) =>
    typeof c === 'string' ? { name: c, icon: suggestIcon(c) } : c,
  );
  for (const name of new Set(products.map((p) => p.category))) {
    if (categories.some((c) => c.name === name)) continue;
    categories.push({ name, icon: suggestIcon(name) });
  }
  const discounts = readList<Discount>(KEYS.discounts);
  if (!localStorage.getItem('ilusia.descuentos.inicial')) discounts.push(initialDiscount());
  return {
    products,
    categories,
    sales: readList(KEYS.sales),
    customers: readList(KEYS.customers),
    discounts,
    history: readList(KEYS.history),
  };
}

function readList<T>(key: string): T[] {
  try {
    const list = fromLegacy(JSON.parse(localStorage.getItem(key) ?? '[]'));
    return Array.isArray(list) ? list : [];
  } catch {
    return []; // It cannot be read; it stays in the browser.
  }
}

function initialDiscount(): Discount {
  return {
    id: newId(),
    code: '', // Given on opening the app.
    name: 'Precio de compra',
    type: 'cost',
    value: 0,
    scope: 'sale',
    category: '',
    products: [],
    minPurchase: 0,
    from: '',
    to: '',
    active: true,
  };
}
