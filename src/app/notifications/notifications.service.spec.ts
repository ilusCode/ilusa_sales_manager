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
      .visible()
      .map((n) => n.message);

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

  it('goes away on its own or when closed', async () => {
    const service = TestBed.inject(NotificationsService);
    service.show('one');
    service.show('two');
    service.close(service.visible()[0].id);
    expect(messages()).toEqual(['two']);
    vi.advanceTimersByTime(6000);
    expect(messages()).toEqual([]);
  });
});
