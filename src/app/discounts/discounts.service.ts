import { inject, Injectable, LOCALE_ID } from '@angular/core';
import { Store } from '../data/store.service';
import { HistoryService } from '../history/history.service';
import { EntryType } from '../history/history-entry';
import { NotificationsService } from '../notifications/notifications.service';
import { normalize } from '../text';
import { amount as lineAmount, AppliedDiscount, sum, toCents } from '../sales/sale';
import {
  calculateDiscount,
  DiscountData,
  describeDiscount,
  Discount,
  status,
  DiscountableLine,
} from './discount';

@Injectable({ providedIn: 'root' })
export class DiscountsService {
  private readonly store = inject(Store);
  private readonly history = inject(HistoryService);
  private readonly notifications = inject(NotificationsService);
  private readonly locale = inject(LOCALE_ID);
  readonly discounts = this.store.list('discounts');

  get(id: string): Discount | undefined {
    return this.discounts().find((d) => d.id === id);
  }

  /** The ones that can be used in a sale today. */
  current(): Discount[] {
    return this.discounts().filter((d) => status(d) === 'current');
  }

  /** What it discounts from those lines, or `undefined` if it does not apply. */
  apply(id: string, lines: DiscountableLine[]): AppliedDiscount | undefined {
    const discount = this.get(id);
    if (!discount || status(discount) !== 'current') return undefined;
    const amount = calculateDiscount(discount, lines);
    return amount > 0 ? { id, name: discount.name, amount } : undefined;
  }

  /**
   * What a discount already given to a sale takes off when its products change, even if it can no
   * longer be used in new sales. If it was changed or removed since then, the same proportion as
   * before is taken off.
   */
  recalculate(
    applied: AppliedDiscount,
    before: DiscountableLine[],
    after: DiscountableLine[],
  ): AppliedDiscount | undefined {
    const discount = this.get(applied.id);
    const subtotal = (lines: DiscountableLine[]) => toCents(sum(lines.map(lineAmount)));
    const amount =
      discount && calculateDiscount(discount, before) === applied.amount
        ? calculateDiscount(discount, after)
        : Math.round((toCents(applied.amount) * subtotal(after)) / subtotal(before)) / 100;
    return amount > 0 ? { ...applied, amount } : undefined;
  }

  /** Whether another discount already has that name. */
  isNameTaken(name: string, id?: string): boolean {
    const target = normalize(name);
    return this.discounts().some((d) => d.id !== id && normalize(d.name) === target);
  }

  async add(data: DiscountData): Promise<Discount> {
    const discount = { ...data, id: crypto.randomUUID() };
    await this.store.save(() => {
      this.store.put('discounts', [...this.discounts(), discount]);
      this.record('discountAdded', data);
    });
    this.notifications.show(`Se agregó el descuento «${data.name}».`);
    return discount;
  }

  async update(id: string, data: DiscountData): Promise<void> {
    await this.store.save(() => {
      const previous = this.get(id);
      if (!previous) throw new Error('The discount no longer exists.');
      const created = { ...data, id };
      this.store.put(
        'discounts',
        this.discounts().map((d) => (d.id === id ? created : d)),
      );
      if (JSON.stringify({ ...previous, ...created }) !== JSON.stringify(previous)) {
        this.record('discountUpdated', data);
      }
    });
    this.notifications.show(`Se modificó el descuento «${data.name}».`);
  }

  async setActive(id: string, active: boolean): Promise<void> {
    const changed = await this.store.save(() => {
      const discount = this.get(id);
      if (!discount) return undefined;
      this.store.put(
        'discounts',
        this.discounts().map((d) => (d.id === id ? { ...d, active } : d)),
      );
      this.record(active ? 'discountEnabled' : 'discountDisabled', discount);
      return discount;
    });
    if (!changed) return;
    this.notifications.show(
      `Se ${active ? 'activó' : 'desactivó'} el descuento «${changed.name}».`,
    );
  }

  async remove(id: string): Promise<void> {
    const removed = await this.store.save(() => {
      const discount = this.get(id);
      if (!discount) return undefined;
      this.store.put(
        'discounts',
        this.discounts().filter((d) => d.id !== id),
      );
      this.record('discountRemoved', discount);
      return discount;
    });
    if (removed) this.notifications.show(`Se eliminó el descuento «${removed.name}».`);
  }

  private record(type: EntryType, data: DiscountData): void {
    this.history.record({
      type,
      name: data.name,
      detail: describeDiscount(data, this.locale),
      changes: [],
    });
  }
}
