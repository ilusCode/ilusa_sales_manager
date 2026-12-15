import { inject, Injectable } from '@angular/core';
import { Store } from '../data/store.service';
import { HistoryService } from '../history/history.service';
import { NotificationsService } from '../notifications/notifications.service';
import { normalize } from '../text';
import { CUSTOMER_FIELDS, Customer, CustomerData } from './customer';
import { newId } from '../new-id';

/** The history only records the customers' names. */
@Injectable({ providedIn: 'root' })
export class CustomersService {
  private readonly store = inject(Store);
  private readonly history = inject(HistoryService);
  private readonly notifications = inject(NotificationsService);
  readonly customers = this.store.list('customers');

  get(id: string): Customer | undefined {
    return this.customers().find((c) => c.id === id);
  }

  /** Whether another customer already has that name and phone. */
  duplicate({ name, phone }: Pick<Customer, 'name' | 'phone'>, id?: string): boolean {
    const target = normalize(name);
    return this.customers().some(
      (c) => c.id !== id && c.phone === phone && normalize(c.name) === target,
    );
  }

  async add(data: CustomerData): Promise<Customer> {
    const now = new Date().toISOString();
    const customer = { ...data, id: newId(), createdAt: now, updatedAt: now };
    await this.store.save(() => {
      this.store.put('customers', [...this.customers(), customer]);
      this.history.record({ type: 'customerAdded', name: data.name, changes: [] });
    });
    this.notifications.show(`Se agregó el cliente «${data.name}».`);
    return customer;
  }

  async update(id: string, data: CustomerData): Promise<void> {
    await this.store.save(() => {
      const previous = this.get(id);
      if (!previous) throw new Error('The customer no longer exists.');
      const updatedAt = new Date().toISOString();
      this.store.put(
        'customers',
        this.customers().map((c) => (c.id === id ? { ...c, ...data, updatedAt } : c)),
      );
      const changes = (Object.keys(CUSTOMER_FIELDS) as (keyof CustomerData)[])
        .filter((field) => previous[field] !== data[field])
        .map((field) => CUSTOMER_FIELDS[field]);
      if (changes.length) {
        this.history.record({
          type: 'customerUpdated',
          name: data.name,
          detail: `Cambió: ${changes.join(', ')}`,
          changes: [],
        });
      }
    });
    this.notifications.show(`Se modificó el cliente «${data.name}».`);
  }

  async remove(id: string): Promise<void> {
    const removed = await this.store.save(() => {
      const customer = this.get(id);
      if (!customer) return undefined;
      this.store.put(
        'customers',
        this.customers().filter((c) => c.id !== id),
      );
      this.history.record({ type: 'customerRemoved', name: customer.name, changes: [] });
      return customer;
    });
    if (removed) this.notifications.show(`Se eliminó el cliente «${removed.name}».`);
  }
}
