import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../data/test-api';
import { InventoryService } from '../inventory/inventory.service';
import { CategoriesService } from './categories.service';

describe('CategoriesService', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  it('adds a category and keeps it on reload', async () => {
    await TestBed.inject(CategoriesService).add('Ropa');
    await open(api);
    expect(TestBed.inject(CategoriesService).names()).toEqual(['Ropa']);
  });

  it('assigns an icon from the name and respects the selected one', async () => {
    const service = TestBed.inject(CategoriesService);
    await service.add('Ropa de niños');
    await service.add('Varios', 'gifts');
    expect(service.icon('Ropa de niños')).toBe('clothing');
    expect(service.icon('General')).toBe('tag');
    await open(api);
    expect(TestBed.inject(CategoriesService).icon('Varios')).toBe('gifts');
  });

  it('detects duplicates ignoring case and accents', async () => {
    const service = TestBed.inject(CategoriesService);
    await service.add('Electrónica');
    expect(service.exists(' electronica ')).toBe(true);
    expect(service.exists('Hogar')).toBe(false);
  });

  it('keeps a category even if its last product moves to another', async () => {
    const inventory = TestBed.inject(InventoryService);
    const service = TestBed.inject(CategoriesService);
    await service.add('General');
    const product = await inventory.add({
      name: 'Taza',
      category: 'General',
      description: '',
      cost: 10,
      price: 20,
      stock: 5,
      minStock: 0,
    });
    await service.add('Ropa');
    await inventory.update(product.id, { ...product, category: 'Ropa' });
    expect(service.names()).toEqual(['General', 'Ropa']);
  });
});
