import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../data/test-api';
import { CategoriesService } from '../categories/categories.service';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from './notifications.service';

const mug = {
  name: 'Taza',
  category: 'General',
  description: '',
  cost: 10,
  price: 20,
  stock: 5,
  minStock: 0,
};

describe('NotificationsService', () => {
  beforeEach(async () => {
    await open(new TestApi());
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  const messages = () =>
    TestBed.inject(NotificationsService)
      .recent()
      .map((n) => n.message)
      .reverse();

  it('notifies every change', async () => {
    const inventory = TestBed.inject(InventoryService);
    const categories = TestBed.inject(CategoriesService);
    expect(messages()).toEqual([]);

    const data = { ...mug, stock: 0 };
    const { id } = await inventory.add(data);
    await inventory.update(id, data);
    await inventory.remove(id);
    await categories.add('Hogar');
    expect(messages()).toEqual([
      'Se agregó el producto «Taza» con SKU GEN-001.',
      'Se modificó el producto «Taza».',
      'Se eliminó el producto «Taza».',
      'Se creó la categoría «Hogar».',
    ]);
  });

  it('does not notify if the change fails', async () => {
    const inventory = TestBed.inject(InventoryService);
    const { id } = await inventory.add(mug);
    const before = messages();
    await expect(inventory.remove(id)).rejects.toThrow();
    expect(messages()).toEqual(before);
  });

  it('shows only the last one for a moment, and keeps the recent ones', async () => {
    const service = TestBed.inject(NotificationsService);
    service.show('one');
    vi.advanceTimersByTime(3000);
    service.show('two');
    vi.advanceTimersByTime(3000);
    expect(service.current()).toBe('two');
    vi.advanceTimersByTime(1000);
    expect(service.current()).toBe('');
    for (let i = 0; i < 9; i++) service.show('more');
    expect(messages().slice(0, 2)).toEqual(['two', 'more']);
    service.clear();
    expect(messages()).toEqual([]);
  });
});
