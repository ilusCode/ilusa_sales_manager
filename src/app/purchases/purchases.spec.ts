import { TestBed } from '@angular/core/testing';
import { CashService } from '../cash/cash.service';
import { open, TestApi } from '../data/test-api';
import { HistoryService } from '../history/history.service';
import { InventoryService } from '../inventory/inventory.service';
import { SalesService } from '../sales/sales.service';
import { averageCost } from './purchase';
import { PurchaseDraft } from './purchase-draft.service';
import { PurchasesService } from './purchases.service';

const data = {
  name: 'Taza',
  category: 'Hogar',
  description: '',
  cost: 10,
  price: 20,
  stock: 5,
  minStock: 0,
};

describe('averageCost', () => {
  it('averages what there was with what was bought', () => {
    expect(averageCost({ stock: 5, cost: 10 }, { quantity: 5, cost: 20 })).toBe(15);
    expect(averageCost({ stock: 1, cost: 10 }, { quantity: 2, cost: 10.1 })).toBe(10.07);
    expect(averageCost({ stock: 0, cost: 10 }, { quantity: 2, cost: 12 })).toBe(12);
    expect(averageCost({ stock: 5, cost: 0 }, { quantity: 2, cost: 12 })).toBe(12);
  });
});

describe('PurchasesService', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  async function prepare() {
    const inventory = TestBed.inject(InventoryService);
    const purchases = TestBed.inject(PurchasesService);
    const { id } = await inventory.add(data);
    const buy = (quantity: number, cost: number, paidWithCash = false, supplier = 'Bodega') =>
      purchases.record({ supplier, paidWithCash, lines: [{ productId: id, quantity, cost }] });
    return { inventory, purchases, id, buy };
  }

  it('adds the products to the inventory and updates their cost', async () => {
    const { inventory, purchases, id, buy } = await prepare();
    const purchase = await buy(5, 20, false, ' Bodega ');
    expect(purchase).toMatchObject({ folio: 'E-0001', supplier: 'Bodega', total: 100 });
    expect(inventory.get(id)).toMatchObject({ stock: 10, cost: 15, price: 20 });
    expect(TestBed.inject(CashService).expenses()).toEqual([]);
    expect(TestBed.inject(HistoryService).entries().at(-1)).toMatchObject({
      type: 'purchase',
      detail: 'E-0001, Bodega',
      changes: [
        { field: 'stock', before: 5, after: 10 },
        { field: 'cost', before: 10, after: 15 },
      ],
    });
    expect((await buy(1, 15, false, 'BODEGA')).folio).toBe('E-0002');
    expect(purchases.suppliers()).toEqual(['BODEGA']);
    await open(api);
    expect(TestBed.inject(PurchasesService).get(purchase.id)?.lines[0].name).toBe('Taza');
  });

  it('rejects incomplete purchases without changing anything', async () => {
    const { inventory, purchases, id, buy } = await prepare();
    for (const [quantity, cost] of [
      [0, 1],
      [1.5, 1],
      [NaN, 1],
      [1, 0],
      [1, -1],
      [1, NaN],
    ]) {
      await expect(buy(quantity, cost)).rejects.toThrow();
    }
    await expect(buy(1, 1, false, ' ')).rejects.toThrow();
    const empty = { supplier: 'Bodega', paidWithCash: false, lines: [] };
    await expect(purchases.record(empty)).rejects.toThrow();
    expect(api.data.purchases).toEqual([]);
    expect(inventory.get(id)).toMatchObject({ stock: 5, cost: 10 });
  });

  it('canceling undoes everything, only once', async () => {
    const { inventory, purchases, id, buy } = await prepare();
    const cash = TestBed.inject(CashService);
    const purchase = await buy(5, 20, true);
    expect(cash.expenses()).toMatchObject([
      { description: 'Mercancía E-0001 (Bodega)', amount: 100 },
    ]);
    await purchases.cancel(purchase.id);
    await purchases.cancel(purchase.id);
    expect(purchases.get(purchase.id)?.canceledAt).toBeDefined();
    expect(inventory.get(id)).toMatchObject({ stock: 5, cost: 10 });
    expect(cash.expenses()).toEqual([]);
  });

  it('canceling keeps a cost that was changed later, and needs the stock', async () => {
    const { inventory, purchases, id, buy } = await prepare();
    const purchase = await buy(5, 20);
    await inventory.update(id, { ...data, stock: 10, cost: 18 });
    await TestBed.inject(SalesService).record({
      lines: [{ productId: id, quantity: 6 }],
      paymentMethod: 'cash',
    });
    expect(purchases.missing(purchase)).toEqual(['Taza']);
    await expect(purchases.cancel(purchase.id)).rejects.toThrow();
    await inventory.update(id, { ...data, stock: 5, cost: 18 });
    await purchases.cancel(purchase.id);
    expect(inventory.get(id)).toMatchObject({ stock: 0, cost: 18 });
  });

  it('the draft suggests the last cost and points out what is missing', async () => {
    const { inventory, id } = await prepare();
    const draft = TestBed.inject(PurchaseDraft);
    expect(draft.valid()).toBe(false);
    draft.add(inventory.get(id)!);
    draft.add(inventory.get(id)!);
    expect(draft.lines()[0]).toMatchObject({ quantity: 2, cost: 10, subtotal: 20 });
    expect([draft.valid(), draft.total()]).toEqual([true, 20]);
    draft.update(id, { cost: NaN });
    expect([draft.valid(), draft.total()]).toEqual([false, 0]);
    expect(draft.lines()[0].costError).not.toBe('');
    draft.remove(id);
    expect(draft.lines()).toEqual([]);
  });
});
