import { Expense } from '../cash/cash-cut';
import { createXlsx } from '../downloads/xlsx';
import { Product } from '../inventory/product';
import { Order } from '../orders/order';
import { Purchase } from '../purchases/purchase';
import { Sale } from '../sales/sale';
import {
  bucketKeys,
  bucketSize,
  change,
  createReport,
  positionOf,
  presetPeriod,
  previousPeriod,
  ReportData,
  split,
} from './report';
import { reportTables } from './report-tables';

const at = (day: string, time = '12:00') => new Date(`${day}T${time}`).toISOString();

const product = (id: string, data: Partial<Product>): Product => ({
  id,
  sku: id,
  name: `Producto ${id}`,
  category: 'Ropa',
  description: '',
  cost: 10,
  price: 25,
  stock: 0,
  minStock: 0,
  createdAt: at('2026-01-01'),
  updatedAt: at('2026-01-01'),
  ...data,
});

const line = (
  productId: string,
  quantity: number,
  more: { price?: number; cost?: number } = {},
) => ({
  productId,
  sku: productId,
  name: `Producto ${productId}`,
  price: 25,
  cost: 10,
  quantity,
  ...more,
});

const sale = (id: string, day: string, data: Partial<Sale>): Sale => ({
  id,
  folio: id,
  date: at(day),
  lines: [],
  total: 0,
  paymentMethod: 'cash',
  ...data,
});

const ana = { id: 'c1', name: 'Ana' };

const data: ReportData = {
  products: [
    product('A', { stock: 5, minStock: 2 }),
    product('B', { category: '', cost: 0, price: 50 }),
    product('C', { cost: 4, price: 8, stock: 1, minStock: 3 }),
  ],
  sales: [
    sale('s1', '2026-12-02', { lines: [line('A', 2)], total: 50 }),
    // $5 off each A, and $7 off the whole sale; $30 paid when sold and $10 later.
    sale('s2', '2026-12-03', {
      customer: ana,
      lines: [{ ...line('A', 1), discount: 5 }, line('B', 1, { price: 50, cost: 0 })],
      discount: { id: 'd', name: 'Cliente frecuente', amount: 7 },
      total: 63,
      paymentMethod: 'pending',
      payments: [
        { id: 'p1', date: at('2026-12-03'), amount: 30, paymentMethod: 'cash', onSale: true },
        { id: 'p2', date: at('2026-12-10'), amount: 10, paymentMethod: 'transfer' },
      ],
    }),
    // Two given back: one went back to the inventory and the other did not.
    sale('s3', '2026-12-05', {
      customer: ana,
      lines: [line('A', 3)],
      total: 75,
      paymentMethod: 'card',
      returns: [
        {
          id: 'r1',
          date: at('2026-12-06'),
          lines: [{ productId: 'A', quantity: 1 }],
          amount: 25,
          paymentMethod: 'cash',
          restocked: true,
        },
        {
          id: 'r2',
          date: at('2026-12-07'),
          lines: [{ productId: 'A', quantity: 1 }],
          amount: 25,
          paymentMethod: 'cash',
          restocked: false,
        },
      ],
    }),
    sale('s4', '2026-12-04', { lines: [line('A', 1)], total: 25, canceledAt: at('2026-12-04') }),
    sale('s5', '2026-11-30', { lines: [line('A', 1)], total: 25 }),
  ],
  expenses: [
    { id: 'e1', date: at('2026-12-02'), description: 'Luz', amount: 100 },
    { id: 'e2', date: at('2026-12-08'), description: 'Entrada E-0001', amount: 40 },
    { id: 'e3', date: at('2026-11-30'), description: 'Renta', amount: 500 },
  ],
  purchases: [
    {
      id: 'b1',
      folio: 'E-0001',
      date: at('2026-12-08'),
      supplier: 'Telas',
      lines: [
        { productId: 'C', sku: 'C', name: 'C', quantity: 10, cost: 4, previousCost: 4, newCost: 4 },
      ],
      total: 40,
      expenseId: 'e2',
    },
    {
      id: 'b2',
      folio: 'E-0002',
      date: at('2026-12-09'),
      supplier: 'telas ',
      lines: [
        {
          productId: 'A',
          sku: 'A',
          name: 'A',
          quantity: 5,
          cost: 10,
          previousCost: 10,
          newCost: 10,
        },
      ],
      total: 50,
    },
    {
      id: 'b3',
      folio: 'E-0003',
      date: at('2026-12-09'),
      supplier: 'Otro',
      lines: [],
      total: 999,
      canceledAt: at('2026-12-09'),
    },
  ] satisfies Purchase[],
  orders: [
    {
      id: 'o1',
      folio: 'P-0001',
      date: at('2026-12-01'),
      customer: ana,
      lines: [],
      total: 80,
      deposits: [{ id: 'd1', date: at('2026-12-01'), amount: 20, paymentMethod: 'cash' }],
    },
    {
      id: 'o2',
      folio: 'P-0002',
      date: at('2026-11-20'),
      customer: ana,
      lines: [],
      total: 30,
      delivery: { date: at('2026-12-10'), sale: { id: 'x', folio: 'V-9999' } },
    },
  ] satisfies Order[],
};

const period = { from: '2026-12-01', to: '2026-12-14' };

describe('periods', () => {
  it('works out each preset from the current day', () => {
    // A Wednesday.
    const today = '2026-12-16';
    expect(presetPeriod('today', today)).toEqual({ from: today, to: today });
    expect(presetPeriod('week', today)).toEqual({ from: '2026-12-14', to: today });
    expect(presetPeriod('month', today)).toEqual({ from: '2026-12-01', to: today });
    expect(presetPeriod('lastMonth', today)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(presetPeriod('last30', today)).toEqual({ from: '2026-11-17', to: today });
    expect(presetPeriod('year', today)).toEqual({ from: '2026-01-01', to: today });
    expect(presetPeriod('lastMonth', '2027-01-10')).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
    expect(presetPeriod('week', '2026-12-20')).toEqual({ from: '2026-12-14', to: '2026-12-20' });
  });

  it('compares with as many days right before', () => {
    expect(previousPeriod(period)).toEqual({ from: '2026-11-17', to: '2026-11-30' });
    expect(previousPeriod({ from: '2026-03-01', to: '2026-03-01' })).toEqual({
      from: '2026-02-28',
      to: '2026-02-28',
    });
  });

  it('groups by day up to a month, then by month, then by year', () => {
    expect(bucketSize({ from: '2026-12-01', to: '2026-12-31' })).toBe('day');
    expect(bucketSize({ from: '2026-12-01', to: '2027-01-01' })).toBe('month');
    expect(bucketSize({ from: '2025-01-01', to: '2026-12-31' })).toBe('month');
    expect(bucketSize({ from: '2025-01-01', to: '2027-01-01' })).toBe('year');
    expect(bucketKeys({ from: '2026-11-15', to: '2027-02-02' }, 'month')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
    expect(bucketKeys({ from: '2025-06-01', to: '2027-01-01' }, 'year')).toEqual([
      '2025',
      '2026',
      '2027',
    ]);
    expect(bucketKeys({ from: '2026-12-30', to: '2027-01-02' }, 'day')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });
});

describe('createReport', () => {
  const report = createReport(data, period);

  it('adds up the sales, with their discounts, returns and cost', () => {
    expect(report.sales).toEqual({
      count: 3,
      listed: 200,
      discounts: 12,
      returns: 50,
      net: 138,
      // The piece that went back to the inventory does not count; the one that did not, does.
      cost: 50,
      grossProfit: 88,
      items: 5,
      withoutCost: 1,
    });
  });

  it('takes the expenses from the profit, but not the purchases', () => {
    expect(report.expenses.total).toBe(100);
    expect(report.expenses.largest.map((e) => e.id)).toEqual(['e1']);
    expect(report.profit).toBe(-12);
    expect(report.purchases).toEqual({
      count: 2,
      items: 15,
      total: 90,
      suppliers: [{ name: 'Telas', count: 2, items: 15, total: 90 }],
    });
  });

  it('shares what each sale came to among its products', () => {
    expect(report.products).toEqual([
      {
        productId: 'A',
        sku: 'A',
        name: 'Producto A',
        quantity: 4,
        amount: 93,
        cost: 50,
        profit: 43,
      },
      {
        productId: 'B',
        sku: 'B',
        name: 'Producto B',
        quantity: 1,
        amount: 45,
        cost: 0,
        profit: 45,
      },
    ]);
    expect(report.customers).toEqual([{ id: 'c1', name: 'Ana', count: 2, amount: 88, owed: 23 }]);
  });

  it('follows the money that came in and went out', () => {
    expect(report.money).toEqual({
      received: { cash: 125, card: 75, transfer: 10 },
      receivedTotal: 210,
      refunded: 75,
      expenses: 100,
      purchases: 90,
      left: -55,
    });
    expect(positionOf(data)).toEqual({ owed: 23, owing: 1, deposits: 20, openOrders: 1 });
    expect(report.orders).toEqual({ created: 1, delivered: 1, canceled: 0 });
  });

  it('values the inventory and counts what came in and went out', () => {
    const { rows, categories, ...inventory } = report.inventory;
    expect(inventory).toEqual({
      products: 3,
      units: 6,
      atCost: 54,
      atPrice: 133,
      low: 1,
      out: 1,
      bought: 15,
      sold: 6,
    });
    expect(categories).toEqual([
      { name: 'Ropa', products: 2, units: 6, atCost: 54, atPrice: 133 },
      { name: 'Sin categoría', products: 1, units: 0, atCost: 0, atPrice: 0 },
    ]);
    expect(rows.map((r) => [r.product.id, r.bought, r.sold])).toEqual([
      ['A', 5, 5],
      ['B', 0, 1],
      ['C', 10, 0],
    ]);
  });

  it('splits the period into days that add up to the whole', () => {
    expect(report.bucketSize).toBe('day');
    expect(report.buckets).toHaveLength(14);
    const active = report.buckets.filter((b) => b.count || b.expenses);
    expect(active).toEqual([
      { key: '2026-12-02', count: 1, sales: 50, cost: 20, expenses: 100, profit: -70 },
      { key: '2026-12-03', count: 1, sales: 63, cost: 10, expenses: 0, profit: 53 },
      { key: '2026-12-05', count: 1, sales: 25, cost: 20, expenses: 0, profit: 5 },
    ]);
  });

  it('is empty for a period with nothing', () => {
    const empty = createReport(data, { from: '2020-01-01', to: '2020-01-01' });
    expect([empty.sales.count, empty.sales.net, empty.profit, empty.money.left]).toEqual([
      0, 0, 0, 0,
    ]);
    expect(empty.products).toEqual([]);
  });

  it('goes to Excel with a sheet for each part', () => {
    const tables = reportTables(report, positionOf(data), 'en-US');
    expect(tables.map((t) => t.name)).toEqual([
      'Resumen',
      'Por día',
      'Productos vendidos',
      'Clientes',
      'Compras de mercancía',
      'Gastos',
      'Inventario',
    ]);
    for (const table of tables) {
      expect(table.rows.every((row) => row.length === table.columns.length)).toBe(true);
    }
    const content = new TextDecoder().decode(createXlsx(tables));
    expect(content).toContain('xl/worksheets/sheet7.xml');
    expect(content).toContain('<sheet name="Compras de mercancía" sheetId="5" r:id="rId5"/>');
  });
});

describe('split', () => {
  it('shares cents so they add up to the whole', () => {
    expect(split(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(split(-5, [1, 1])).toEqual([-3, -2]);
    expect(split(7, [0, 0])).toEqual([7, 0]);
  });
});

describe('change', () => {
  it('is in whole percent, and only against something to compare with', () => {
    expect(change(110, 100)).toBe(10);
    expect(change(90, 100)).toBe(-10);
    expect(change(5, 0)).toBeUndefined();
    expect(change(5, -3)).toBeUndefined();
  });
});
