import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../data/test-api';
import { InventoryService } from './inventory.service';
import { findByCode, ProductInput } from './product';

const data: ProductInput = {
  name: 'Camisa',
  category: 'Ropa',
  description: '',
  cost: 100,
  price: 250,
  stock: 8,
  minStock: 3,
};

describe('InventoryService', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  it('starts empty', async () => {
    expect(TestBed.inject(InventoryService).products()).toEqual([]);
  });

  it('adds a product and keeps it on reload', async () => {
    const { id } = await TestBed.inject(InventoryService).add(data);
    await open(api);
    expect(TestBed.inject(InventoryService).get(id)?.name).toBe('Camisa');
  });

  it('updates only the given product', async () => {
    const service = TestBed.inject(InventoryService);
    const a = await service.add(data);
    const b = await service.add(data);
    await service.update(a.id, { ...data, price: 300 });
    expect(service.get(a.id)).toMatchObject({ price: 300, createdAt: a.createdAt });
    expect(service.get(b.id)).toEqual(b);
  });

  it('removes only the given product', async () => {
    const service = TestBed.inject(InventoryService);
    const other = await service.add(data);
    const { id } = await service.add({ ...data, stock: 0 });
    await service.remove(id);
    expect(service.products()).toEqual([other]);
  });

  it('does not remove a product with stock', async () => {
    const service = TestBed.inject(InventoryService);
    const { id } = await service.add({ ...data, stock: 1 });
    await expect(service.remove(id)).rejects.toThrow();
    expect(service.get(id)).toBeDefined();
  });

  it('only lets the stock be lowered, with a reason', async () => {
    const service = TestBed.inject(InventoryService);
    const { id } = await service.add({ ...data, stock: 8 });
    await expect(service.update(id, { ...data, stock: 9 })).rejects.toThrow();
    expect(service.get(id)?.stock).toBe(8);
    await expect(service.update(id, { ...data, stock: 5 })).rejects.toThrow();
    expect(service.get(id)?.stock).toBe(8);
    await service.update(id, { ...data, stock: 5 }, 'Merma');
    await service.update(id, { ...data, stock: undefined, price: 300 });
    expect(service.get(id)).toMatchObject({ stock: 5, price: 300 });
  });

  it('generates consecutive SKUs per category without reusing removed ones', async () => {
    const service = TestBed.inject(InventoryService);
    const empty = { ...data, stock: 0 };
    expect((await service.add(empty)).sku).toBe('ROP-001');
    const second = await service.add(empty);
    expect(second.sku).toBe('ROP-002');
    expect((await service.add({ ...empty, category: 'Hogar' })).sku).toBe('HOG-001');
    await service.remove(second.id);
    await open(api);
    expect((await TestBed.inject(InventoryService).add(empty)).sku).toBe('ROP-003');
  });

  it('keeps the SKU even if the category changes', async () => {
    const service = TestBed.inject(InventoryService);
    const { id } = await service.add(data);
    await service.update(id, { ...data, category: 'Hogar' });
    expect(service.get(id)).toMatchObject({ sku: 'ROP-001', category: 'Hogar' });
  });

  it('keeps a barcode that no other product uses, and finds it by it', async () => {
    const service = TestBed.inject(InventoryService);
    const a = await service.add({ ...data, barcode: ' 7501234567890 ' });
    const b = await service.add({ ...data, barcode: '' });
    expect(a.barcode).toBe('7501234567890');
    expect(b).not.toHaveProperty('barcode');
    for (const barcode of ['7501234567890', 'rop-001', 'con espacio']) {
      await expect(service.update(b.id, { ...data, barcode })).rejects.toThrow();
    }
    await service.update(a.id, { ...data, barcode: '7501234567890' });
    await service.update(b.id, { ...data, barcode: 'ABC-1' });
    expect(findByCode(service.products(), '7501234567890')?.id).toBe(a.id);
    expect(findByCode(service.products(), ' abc-1')?.id).toBe(b.id);
    expect(findByCode(service.products(), 'rop-001')?.id).toBe(a.id);
    expect(findByCode(service.products(), '')).toBeUndefined();
    await service.update(a.id, { ...data, barcode: '' });
    await open(api);
    expect(TestBed.inject(InventoryService).get(a.id)).not.toHaveProperty('barcode');
  });
});
