import { computed, inject, Injectable } from '@angular/core';
import { Store } from '../data/store.service';
import { HistoryService } from '../history/history.service';
import { IconName } from '../icon';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import { normalize } from '../text';
import { suggestIcon } from './category';

/** The saved categories plus the ones used by products. */
@Injectable({ providedIn: 'root' })
export class CategoriesService {
  private readonly store = inject(Store);
  private readonly inventory = inject(InventoryService);
  private readonly history = inject(HistoryService);
  private readonly notifications = inject(NotificationsService);
  private readonly saved = this.store.list('categories');

  readonly categories = computed(() => {
    const saved = this.saved();
    const names = new Set(saved.map((c) => c.name));
    const fromProducts = new Set(this.inventory.products().map((p) => p.category));
    const missing = [...fromProducts]
      .filter((name) => !names.has(name))
      .map((name) => ({ name, icon: suggestIcon(name) }));
    return [...saved, ...missing].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  });
  readonly names = computed(() => this.categories().map((c) => c.name));

  exists(name: string): boolean {
    const target = normalize(name);
    return this.names().some((n) => normalize(n) === target);
  }

  icon(name: string): IconName {
    return this.categories().find((c) => c.name === name)?.icon ?? suggestIcon(name);
  }

  async add(name: string, icon = suggestIcon(name)): Promise<void> {
    await this.store.save(() => {
      if (this.exists(name)) throw new Error('The category already exists.');
      this.store.put('categories', [...this.saved(), { name, icon }]);
      this.history.record({ type: 'category', name, changes: [] });
    });
    this.notifications.show(`Se creó la categoría «${name}».`);
  }
}
