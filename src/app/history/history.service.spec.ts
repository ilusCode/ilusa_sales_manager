import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../data/test-api';
import { CategoriesService } from '../categories/categories.service';
import { InventoryService } from '../inventory/inventory.service';
import { HistoryService } from './history.service';

const mug = {
  name: 'Taza',
  category: 'General',
  description: '',
  cost: 100,
  price: 150,
  stock: 10,
  minStock: 3,
};

describe('HistoryService', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  it('records every change and keeps it on reload', async () => {
    const inventory = TestBed.inject(InventoryService);
    const categories = TestBed.inject(CategoriesService);
    expect(TestBed.inject(HistoryService).entries()).toEqual([]);

    const data = { ...mug, stock: 5 };
    const { id } = await inventory.add(data);
    await inventory.update(id, { ...data, price: 200 });
    await inventory.update(id, { ...data, price: 180, stock: 1 }, 'Robo');
    await inventory.update(id, { ...data, price: 180, stock: 0 }, 'Merma');
    await inventory.remove(id);
    await categories.add('Juguetes');

    await open(api);
    const entries = TestBed.inject(HistoryService).entries();
    expect(entries.map((m) => m.type)).toEqual([
      'add',
      'update',
      'update',
      'stockLowered',
      'stockLowered',
      'remove',
      'category',
    ]);
    expect(entries[1].changes).toEqual([{ field: 'price', before: 150, after: 200 }]);
    expect(entries[2].changes).toEqual([{ field: 'price', before: 200, after: 180 }]);
    expect(entries[3]).toMatchObject({
      detail: 'Motivo: Robo',
      changes: [{ field: 'stock', before: 5, after: 1 }],
    });
    expect(entries[5].changes).toContainEqual({ field: 'price', before: 180 });
    expect(entries[6].name).toBe('Juguetes');
  });

  it('does not record failed attempts or saves without changes', async () => {
    const inventory = TestBed.inject(InventoryService);
    const product = await inventory.add(mug);
    await expect(inventory.remove(product.id)).rejects.toThrow();
    await inventory.update(product.id, product);
    const entries = TestBed.inject(HistoryService).entries();
    expect(entries.map((m) => m.type)).toEqual(['add']);
  });
});
