import { Expense, movementsOf, orderMovements } from '../cash/cash-cut';
import { addDays, dayBefore, dayOf, daysBetween } from '../day';
import { hasLowStock, Product } from '../inventory/product';
import { amountLeftDeposited, isOpen, Order } from '../orders/order';
import { Purchase } from '../purchases/purchase';
import {
  amount,
  amountReturned,
  balance,
  countItems,
  netSale,
  PAYMENT_METHODS,
  PaymentMethod,
  returnedQuantity,
  Sale,
  SaleLine,
  subtract,
  sum,
  toCents,
} from '../sales/sale';

/** From one day to another, both included, as `yyyy-MM-dd`. */
export interface Period {
  from: string;
  to: string;
}

/** The periods that can be chosen with one click. */
export const PRESETS = {
  today: 'Hoy',
  week: 'Esta semana',
  month: 'Este mes',
  lastMonth: 'Mes pasado',
  last30: 'Últimos 30 días',
  year: 'Este año',
} as const;

export type Preset = keyof typeof PRESETS;

export function presetPeriod(preset: Preset, today: string): Period {
  const month = `${today.slice(0, 7)}-01`;
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case 'week':
      return { from: addDays(today, -weekday(today)), to: today };
    case 'month':
      return { from: month, to: today };
    case 'lastMonth': {
      const to = dayBefore(month);
      return { from: `${to.slice(0, 7)}-01`, to };
    }
    case 'last30':
      return { from: addDays(today, -29), to: today };
    case 'year':
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
  }
}

/** Monday is 0 and Sunday 6. */
function weekday(day: string): number {
  return (new Date(Date.parse(day)).getUTCDay() + 6) % 7;
}

/** As many days as the period, right before it: what it is compared with. */
export function previousPeriod({ from, to }: Period): Period {
  const days = daysBetween(from, to) + 1;
  return { from: addDays(from, -days), to: dayBefore(from) };
}

/** Whether a date falls on one of the days of the period. */
export function inPeriod(date: string, { from, to }: Period): boolean {
  const day = dayOf(date);
  return day >= from && day <= to;
}

/** Everything the report is made from. */
export interface ReportData {
  sales: Sale[];
  orders: Order[];
  purchases: Purchase[];
  expenses: Expense[];
  products: Product[];
}

/** What was sold in the period; canceled sales do not count. */
export interface SalesFigures {
  count: number;
  /** At the price of each product, before any discount. */
  listed: number;
  /** Those of each product and those of the whole sale. */
  discounts: number;
  /** What was given back for products returned. */
  returns: number;
  /** What it comes to: `listed − discounts − returns`. */
  net: number;
  /** What the products that left the inventory had cost; those that came back do not count. */
  cost: number;
  /** `net − cost` */
  grossProfit: number;
  /** Pieces sold, without the ones given back. */
  items: number;
  /** Products sold with a cost of $0, so the profit looks bigger than it is. */
  withoutCost: number;
}

export interface ProductSales {
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  /** Its share of what the sales came to, after the discounts and returns. */
  amount: number;
  cost: number;
  profit: number;
}

export interface CustomerSales {
  id: string;
  name: string;
  count: number;
  amount: number;
  /** What is still owed of those sales. */
  owed: number;
}

export interface SupplierPurchases {
  name: string;
  count: number;
  items: number;
  total: number;
}

/** The money that came in and went out in the period. */
export interface MoneyFigures {
  /** Sales charged right away, payments of those left pending and deposits of orders. */
  received: Record<PaymentMethod, number>;
  receivedTotal: number;
  /** What was given back for returns and canceled sales or orders. */
  refunded: number;
  expenses: number;
  purchases: number;
  /** `receivedTotal − refunded − expenses − purchases` */
  left: number;
}

/** How things stand right now, whatever the period. */
export interface Position {
  /** What customers owe of their sales. */
  owed: number;
  /** How many sales owe something. */
  owing: number;
  /** What was paid for orders not delivered yet. */
  deposits: number;
  openOrders: number;
}

export type BucketSize = 'day' | 'month' | 'year';

/** The figures of one day, month or year of the period. */
export interface Bucket {
  /** `yyyy-MM-dd`, `yyyy-MM` or `yyyy`. */
  key: string;
  count: number;
  sales: number;
  cost: number;
  expenses: number;
  profit: number;
}

export interface ProductStock {
  product: Product;
  /** Pieces bought in the period. */
  bought: number;
  /** Pieces sold in the period that did not come back. */
  sold: number;
  /** What its stock is worth at its cost, and at its price. */
  atCost: number;
  atPrice: number;
}

export interface CategoryStock {
  name: string;
  products: number;
  units: number;
  atCost: number;
  atPrice: number;
}

/** The inventory as it is now, and what came in and went out in the period. */
export interface InventoryFigures {
  products: number;
  units: number;
  atCost: number;
  atPrice: number;
  /** Products running out, and those with none left. */
  low: number;
  out: number;
  bought: number;
  sold: number;
  categories: CategoryStock[];
  rows: ProductStock[];
}

export interface Report {
  period: Period;
  sales: SalesFigures;
  /** What is left after the cost of what was sold and the expenses. */
  profit: number;
  /** Not counting those that paid for merchandise, which are in `purchases`. */
  expenses: { count: number; total: number; largest: Expense[]; list: Expense[] };
  purchases: { count: number; items: number; total: number; suppliers: SupplierPurchases[] };
  purchaseList: Purchase[];
  money: MoneyFigures;
  orders: { created: number; delivered: number; canceled: number };
  /** The best-selling first. */
  products: ProductSales[];
  /** Those who bought the most first; sales to no one in particular are not counted. */
  customers: CustomerSales[];
  bucketSize: BucketSize;
  buckets: Bucket[];
  inventory: InventoryFigures;
}

const NO_CATEGORY = 'Sin categoría';
const NO_SUPPLIER = 'Sin proveedor';
/** How many of the largest expenses are shown. */
const LARGEST = 10;

export function createReport(data: ReportData, period: Period): Report {
  const sales = data.sales.filter((s) => !s.canceledAt && inPeriod(s.date, period));
  const purchases = data.purchases.filter((p) => !p.canceledAt && inPeriod(p.date, period));
  // A purchase paid with cash from the drawer is also an expense; it counts as a purchase.
  const paidPurchases = new Set(data.purchases.map((p) => p.expenseId));
  const expenses = data.expenses.filter(
    (e) => !paidPurchases.has(e.id) && inPeriod(e.date, period),
  );
  const figures = salesOf(sales);
  const spent = sum(expenses.map((e) => e.amount));
  const bought = sum(purchases.map((p) => p.total));
  const size = bucketSize(period);
  return {
    period,
    sales: figures,
    profit: subtract(figures.grossProfit, spent),
    expenses: {
      count: expenses.length,
      total: spent,
      largest: [...expenses].sort((a, b) => b.amount - a.amount).slice(0, LARGEST),
      list: expenses,
    },
    purchases: {
      count: purchases.length,
      items: countItems(purchases.flatMap((p) => p.lines)),
      total: bought,
      suppliers: bySupplier(purchases),
    },
    purchaseList: purchases,
    money: moneyOf(data, period, spent, bought),
    orders: {
      created: data.orders.filter((o) => inPeriod(o.date, period)).length,
      delivered: data.orders.filter((o) => o.delivery && inPeriod(o.delivery.date, period)).length,
      canceled: data.orders.filter((o) => o.cancellation && inPeriod(o.cancellation.date, period))
        .length,
    },
    products: productSales(sales),
    customers: customerSales(sales),
    bucketSize: size,
    buckets: bucketsOf(period, size, sales, expenses),
    inventory: inventoryOf(data.products, sales, purchases),
  };
}

export function positionOf({ sales, orders }: Pick<ReportData, 'sales' | 'orders'>): Position {
  const owing = sales.filter((s) => balance(s) > 0);
  const open = orders.filter(isOpen);
  return {
    owed: sum(owing.map(balance)),
    owing: owing.length,
    deposits: sum(open.map(amountLeftDeposited)),
    openOrders: open.length,
  };
}

/** By day up to a month, by month up to two years, and by year beyond that. */
export function bucketSize({ from, to }: Period): BucketSize {
  if (daysBetween(from, to) < 31) return 'day';
  const months = monthNumber(to) - monthNumber(from);
  return months < 24 ? 'month' : 'year';
}

function monthNumber(day: string): number {
  return Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;
}

const KEY_LENGTH: Record<BucketSize, number> = { day: 10, month: 7, year: 4 };

/** Every day, month or year of the period, in order. */
export function bucketKeys(period: Period, size: BucketSize): string[] {
  const keys: string[] = [];
  if (size === 'day') {
    for (let day = period.from; day <= period.to; day = addDays(day, 1)) keys.push(day);
    return keys;
  }
  const last = monthNumber(period.to);
  for (let month = monthNumber(period.from); month <= last; month++) {
    const year = String(Math.floor(month / 12)).padStart(4, '0');
    const key = size === 'year' ? year : `${year}-${String((month % 12) + 1).padStart(2, '0')}`;
    if (keys.at(-1) !== key) keys.push(key);
  }
  return keys;
}

/** How many of that product were given back and put back in the inventory. */
function restocked(sale: Sale, productId: string): number {
  return countItems(
    (sale.returns ?? [])
      .filter((r) => r.restocked)
      .flatMap((r) => r.lines)
      .filter((l) => l.productId === productId),
  );
}

/** The pieces of a line that left the inventory for good. */
function piecesOut(sale: Sale, line: SaleLine): number {
  return line.quantity - restocked(sale, line.productId);
}

function lineCostCents(sale: Sale, line: SaleLine): number {
  return toCents(line.cost) * piecesOut(sale, line);
}

function salesOf(sales: Sale[]): SalesFigures {
  const lines = sales.flatMap((sale) => sale.lines.map((line) => ({ sale, line })));
  const listed = sum(
    lines.map(({ line }) => amount({ price: line.price, quantity: line.quantity })),
  );
  const charged = sum(sales.map((s) => s.total));
  const returns = sum(sales.map(amountReturned));
  const net = subtract(charged, returns);
  const cost = lines.reduce((total, { sale, line }) => total + lineCostCents(sale, line), 0) / 100;
  return {
    count: sales.length,
    listed,
    discounts: subtract(listed, charged),
    returns,
    net,
    cost,
    grossProfit: subtract(net, cost),
    items: lines.reduce(
      (total, { sale, line }) => total + line.quantity - returnedQuantity(sale, line.productId),
      0,
    ),
    withoutCost: new Set(lines.filter(({ line }) => line.cost <= 0).map((l) => l.line.productId))
      .size,
  };
}

/**
 * Splits an amount in cents in proportion to the weights, so that the parts add up to exactly that
 * amount. Without weights, it all goes to the first part.
 */
export function split(cents: number, weights: number[]): number[] {
  if (cents < 0) return split(-cents, weights).map((part) => -part);
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (!total) return weights.map((_, i) => (i === 0 ? cents : 0));
  const exact = weights.map((w) => (cents * w) / total);
  const parts = exact.map(Math.floor);
  let left = cents - parts.reduce((sum, part) => sum + part, 0);
  const byRemainder = exact
    .map((value, i) => ({ i, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder);
  for (const { i } of byRemainder) {
    if (left <= 0) break;
    parts[i]++;
    left--;
  }
  return parts;
}

/**
 * What each product sold. What each sale came to is shared among its products by what is left of
 * each one after the returns, so the discount of the whole sale is spread among them too.
 */
function productSales(sales: Sale[]): ProductSales[] {
  const products = new Map<string, ProductSales & { amountCents: number; costCents: number }>();
  for (const sale of sales) {
    const kept = sale.lines.map((line) =>
      toCents(
        amount({ ...line, quantity: line.quantity - returnedQuantity(sale, line.productId) }),
      ),
    );
    const weights = kept.some((w) => w > 0) ? kept : sale.lines.map((l) => toCents(amount(l)));
    const shares = split(toCents(netSale(sale)), weights);
    sale.lines.forEach((line, i) => {
      const { productId, sku, name } = line;
      const entry = products.get(productId) ?? {
        ...{ productId, sku, name, quantity: 0, amount: 0, cost: 0, profit: 0 },
        amountCents: 0,
        costCents: 0,
      };
      products.set(productId, {
        ...entry,
        // The newest name, in case it changed.
        sku,
        name,
        quantity: entry.quantity + line.quantity - returnedQuantity(sale, productId),
        amountCents: entry.amountCents + shares[i],
        costCents: entry.costCents + lineCostCents(sale, line),
      });
    });
  }
  return [...products.values()]
    .map(({ amountCents, costCents, ...product }) => ({
      ...product,
      amount: amountCents / 100,
      cost: costCents / 100,
      profit: (amountCents - costCents) / 100,
    }))
    .sort(
      (a, b) =>
        b.amount - a.amount || b.quantity - a.quantity || a.name.localeCompare(b.name, 'es'),
    );
}

function customerSales(sales: Sale[]): CustomerSales[] {
  const customers = new Map<string, CustomerSales>();
  for (const sale of sales) {
    if (!sale.customer) continue;
    const { id, name } = sale.customer;
    const entry = customers.get(id) ?? { id, name, count: 0, amount: 0, owed: 0 };
    customers.set(id, {
      ...entry,
      name,
      count: entry.count + 1,
      amount: sum([entry.amount, netSale(sale)]),
      owed: sum([entry.owed, balance(sale)]),
    });
  }
  return [...customers.values()].sort(
    (a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'es'),
  );
}

function bySupplier(purchases: Purchase[]): SupplierPurchases[] {
  const suppliers = new Map<string, SupplierPurchases>();
  for (const purchase of purchases) {
    const name = purchase.supplier.trim() || NO_SUPPLIER;
    const key = name.toLocaleLowerCase('es');
    const entry = suppliers.get(key) ?? { name, count: 0, items: 0, total: 0 };
    suppliers.set(key, {
      ...entry,
      count: entry.count + 1,
      items: entry.items + countItems(purchase.lines),
      total: sum([entry.total, purchase.total]),
    });
  }
  return [...suppliers.values()].sort(
    (a, b) => b.total - a.total || a.name.localeCompare(b.name, 'es'),
  );
}

function moneyOf(data: ReportData, period: Period, expenses: number, purchases: number) {
  const movements = [
    ...data.sales.flatMap(movementsOf),
    ...data.orders.flatMap(orderMovements),
  ].filter((m) => inPeriod(m.date, period));
  const methods = Object.keys(PAYMENT_METHODS) as PaymentMethod[];
  const received = Object.fromEntries(
    methods.map((method) => [
      method,
      sum(
        movements
          .filter((m) => m.type !== 'refunds' && m.paymentMethod === method)
          .map((m) => m.amount),
      ),
    ]),
  ) as Record<PaymentMethod, number>;
  const receivedTotal = sum(Object.values(received));
  const refunded = sum(movements.filter((m) => m.type === 'refunds').map((m) => m.amount));
  return {
    received,
    receivedTotal,
    refunded,
    expenses,
    purchases,
    left: subtract(receivedTotal, sum([refunded, expenses, purchases])),
  } satisfies MoneyFigures;
}

function bucketsOf(period: Period, size: BucketSize, sales: Sale[], expenses: Expense[]): Bucket[] {
  const keyOf = (date: string) => dayOf(date).slice(0, KEY_LENGTH[size]);
  const salesBy = groupBy(sales, (s) => keyOf(s.date));
  const expensesBy = groupBy(expenses, (e) => keyOf(e.date));
  return bucketKeys(period, size).map((key) => {
    const figures = salesOf(salesBy.get(key) ?? []);
    const spent = sum((expensesBy.get(key) ?? []).map((e) => e.amount));
    return {
      key,
      count: figures.count,
      sales: figures.net,
      cost: figures.cost,
      expenses: spent,
      profit: subtract(figures.grossProfit, spent),
    };
  });
}

function inventoryOf(products: Product[], sales: Sale[], purchases: Purchase[]): InventoryFigures {
  const add = (map: Map<string, number>, id: string, quantity: number) =>
    map.set(id, (map.get(id) ?? 0) + quantity);
  const bought = new Map<string, number>();
  purchases.flatMap((p) => p.lines).forEach((l) => add(bought, l.productId, l.quantity));
  const sold = new Map<string, number>();
  sales.forEach((s) => s.lines.forEach((l) => add(sold, l.productId, piecesOut(s, l))));

  const worth = (price: number, stock: number) => (toCents(price) * Math.max(stock, 0)) / 100;
  const rows = products
    .map((product): ProductStock => ({
      product,
      bought: bought.get(product.id) ?? 0,
      sold: sold.get(product.id) ?? 0,
      atCost: worth(product.cost, product.stock),
      atPrice: worth(product.price, product.stock),
    }))
    .sort((a, b) => a.product.name.localeCompare(b.product.name, 'es'));
  const units = (list: ProductStock[]) =>
    list.reduce((total, r) => total + Math.max(r.product.stock, 0), 0);

  const categories = [...groupBy(rows, (r) => r.product.category || NO_CATEGORY)]
    .map(([name, list]) => ({
      name,
      products: list.length,
      units: units(list),
      atCost: sum(list.map((r) => r.atCost)),
      atPrice: sum(list.map((r) => r.atPrice)),
    }))
    .sort((a, b) => b.atCost - a.atCost || a.name.localeCompare(b.name, 'es'));

  return {
    products: products.length,
    units: units(rows),
    atCost: sum(rows.map((r) => r.atCost)),
    atPrice: sum(rows.map((r) => r.atPrice)),
    low: products.filter((p) => p.stock > 0 && hasLowStock(p)).length,
    out: products.filter((p) => p.stock <= 0).length,
    bought: [...bought.values()].reduce((total, q) => total + q, 0),
    sold: [...sold.values()].reduce((total, q) => total + q, 0),
    categories,
    rows,
  };
}

function groupBy<T>(list: T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of list) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item]);
  return groups;
}

/** How much one figure grew or shrank compared with another, in whole percent. */
export function change(current: number, previous: number): number | undefined {
  if (!(previous > 0)) return undefined;
  return Math.round(((current - previous) / previous) * 100);
}
