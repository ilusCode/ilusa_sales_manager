import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../data/test-api';
import { HistoryService } from '../history/history.service';
import { InventoryService } from '../inventory/inventory.service';
import { CartService } from '../sales/cart.service';
import { SalesService } from '../sales/sales.service';
import { calculateDiscount, DiscountData, status } from './discount';
import { DiscountsService } from './discounts.service';

const database: DiscountData = {
  name: 'Promo',
  type: 'percentage',
  value: 10,
  scope: 'sale',
  category: '',
  products: [],
  minPurchase: 0,
  from: '',
  to: '',
  active: true,
};

const lines = [
  { productId: 'a', category: 'Hogar', price: 19.99, cost: 12.5, quantity: 3 },
  { productId: 'b', category: 'Ropa', price: 100, cost: 60, quantity: 2 },
];

describe('calculateDiscount', () => {
  it.each([
    ['percentage on the sale', {}, 26],
    ['percentage on a category', { scope: 'category', category: 'Hogar' }, 6],
    ['percentage on products', { scope: 'products', products: ['b'] }, 20],
    ['pesos on the sale', { type: 'amount', value: 50.5 }, 50.5],
    ['pesos above the total', { type: 'amount', value: 1000 }, 259.97],
    ['pesos per unit', { type: 'amount', value: 5, scope: 'category', category: 'Hogar' }, 15],
    [
      'pesos per unit above the price',
      { type: 'amount', value: 30, scope: 'products', products: ['a'] },
      59.97,
    ],
    ['cost price', { type: 'cost' }, 102.47],
    ['cost price in a category', { type: 'cost', scope: 'category', category: 'Ropa' }, 80],
    ['minimum purchase met', { minPurchase: 259.97 }, 26],
    ['minimum purchase not met', { minPurchase: 259.98 }, 0],
    ['nothing matches', { scope: 'category', category: 'Otra' }, 0],
  ] as [string, Partial<DiscountData>, number][])('%s', (_, changes, expected) => {
    expect(calculateDiscount({ ...database, ...changes }, lines)).toBe(expected);
  });
});

it('the cost price type never raises prices or gives away what has no cost', async () => {
  const line = { productId: 'a', category: 'Hogar', price: 50, quantity: 1 };
  const cost = { ...database, type: 'cost' as const };
  expect(calculateDiscount(cost, [{ ...line, cost: 80 }])).toBe(0);
  expect(calculateDiscount(cost, [{ ...line, cost: 0 }])).toBe(0);
});

it('the status includes the first and the last day', async () => {
  const d = { ...database, from: '2026-12-10', to: '2026-12-12' };
  expect(
    ['2026-12-09', '2026-12-10', '2026-12-12', '2026-12-13'].map((day) => status(d, day)),
  ).toEqual(['scheduled', 'current', 'current', 'expired']);
  expect(status({ ...d, active: false }, '2026-12-10')).toBe('inactive');
});

describe('discounts in a sale', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  async function prepare() {
    const discounts = TestBed.inject(DiscountsService);
    const cart = TestBed.inject(CartService);
    const product = await TestBed.inject(InventoryService).add({
      name: 'Taza',
      category: 'General',
      description: '',
      cost: 100,
      price: 150,
      stock: 10,
      minStock: 3,
    });
    const { id } = await discounts.add(database);
    cart.add(product);
    cart.discountId.set(id);
    return { discounts, cart, product, id };
  }

  it('is subtracted from the total and kept even if later removed', async () => {
    const { discounts, cart, product, id } = await prepare();
    expect([cart.subtotal(), cart.total()]).toEqual([150, 135]);
    const sales = TestBed.inject(SalesService);
    const sale = await sales.record({
      lines: [{ productId: product.id, quantity: 1 }],
      paymentMethod: 'cash',
      discountId: id,
      received: 135,
    });
    await discounts.remove(id);
    expect(sales.get(sale.id)).toMatchObject({
      total: 135,
      discount: { code: 'D-0001', name: 'Promo', amount: 15 },
    });
    expect(cart.total()).toBe(150);
    const types = TestBed.inject(HistoryService)
      .entries()
      .map((m) => m.type);
    expect(types).toEqual(['add', 'discountAdded', 'sale', 'discountRemoved']);
  });

  it('cannot be used if inactive', async () => {
    const { discounts, cart, product, id } = await prepare();
    await discounts.setActive(id, false);
    expect(cart.total()).toBe(150);
    await expect(
      TestBed.inject(SalesService).record({
        lines: [{ productId: product.id, quantity: 1 }],
        paymentMethod: 'cash',
        discountId: id,
      }),
    ).rejects.toThrow();
    expect(TestBed.inject(SalesService).sales()).toEqual([]);
  });

  it('is kept on reload and rejects duplicate names', async () => {
    const { discounts, id } = await prepare();
    await discounts.update(id, { ...database, value: 20 });
    await open(api);
    const other = TestBed.inject(DiscountsService);
    expect(other.get(id)?.value).toBe(20);
    expect(other.isNameTaken(' PROMO ')).toBe(true);
    expect(other.isNameTaken('Promo', id)).toBe(false);
  });

  it('each has a code of its own that is not used again', async () => {
    const { discounts, id } = await prepare();
    const codes = () => discounts.discounts().map((d) => d.code);
    const second = await discounts.add({ ...database, name: 'Other' });
    await discounts.update(id, { ...database, value: 20 });
    expect(codes()).toEqual(['D-0001', 'D-0002']);
    await discounts.remove(second.id);
    await discounts.add({ ...database, name: 'Third' });
    expect(codes()).toEqual(['D-0001', 'D-0003']);
    expect(discounts.missingCodes()).toBe(false);
  });

  it('those from before get one', async () => {
    api.data.discounts = ['a', 'b', 'c'].map((id, i) => ({
      ...database,
      id,
      code: i === 1 ? 'D-0001' : '',
    }));
    await open(api);
    const discounts = TestBed.inject(DiscountsService);
    expect(discounts.missingCodes()).toBe(true);
    await discounts.assignCodes();
    expect(discounts.missingCodes()).toBe(false);
    expect(api.data.discounts.map((d) => d.code)).toEqual(['D-0002', 'D-0001', 'D-0003']);
  });
});
