import { computed, inject, Injectable, LOCALE_ID } from '@angular/core';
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
  nextDiscountCode,
  Discount,
  status,
  DiscountableLine,
} from './discount';
import { newId } from '../new-id';

@Injectable({ providedIn: 'root' })
export class DiscountsService {
  private readonly store = inject(Store);
  private readonly history = inject(HistoryService);
  private readonly notifications = inject(NotificationsService);
  private readonly locale = inject(LOCALE_ID);
  readonly discounts = this.store.list('discounts');
  /** Whether there is any without a code, such as those from before they had one. */
  readonly missingCodes = computed(() => this.discounts().some((d) => !d.code));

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
    return amount > 0 ? { id, code: discount.code, name: discount.name, amount } : undefined;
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

  /** The code the next one will get. */
  nextCode(): string {
    const current = this.discounts().map((d) => d.code ?? '');
    const previous = this.history.entries().map((e) => e.code ?? '');
    return nextDiscountCode([...current, ...previous]);
  }

  /** Gives a code to those without one. */
  async assignCodes(): Promise<void> {
    await this.store.save(() => {
      for (const { id } of this.discounts().filter((d) => !d.code)) {
        const code = this.nextCode();
        this.store.put(
          'discounts',
          this.discounts().map((d) => (d.id === id ? { ...d, code } : d)),
        );
      }
    });
  }

  async add(data: DiscountData): Promise<Discount> {
    const discount = await this.store.save(() => {
      const added = { ...data, id: newId(), code: this.nextCode() };
      this.store.put('discounts', [...this.discounts(), added]);
      this.record('discountAdded', added);
      return added;
    });
    this.notifications.show(`Se agregó el descuento «${data.name}» con código ${discount.code}.`);
    return discount;
  }

  async update(id: string, data: DiscountData): Promise<void> {
    await this.store.save(() => {
      const previous = this.get(id);
      if (!previous) throw new Error('The discount no longer exists.');
      const created = { ...data, id, code: previous.code };
      this.store.put(
        'discounts',
        this.discounts().map((d) => (d.id === id ? created : d)),
      );
      if (JSON.stringify({ ...previous, ...created }) !== JSON.stringify(previous)) {
        this.record('discountUpdated', created);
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

  private record(type: EntryType, discount: Discount): void {
    this.history.record({
      type,
      name: discount.name,
      code: discount.code,
      detail: describeDiscount(discount, this.locale),
      changes: [],
    });
  }
}
