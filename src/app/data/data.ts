import type { CashCut, Expense } from '../cash/cash-cut';
import type { Category } from '../categories/category';
import type { Customer } from '../customers/customer';
import type { Discount } from '../discounts/discount';
import type { HistoryEntry } from '../history/history-entry';
import type { ProductImages } from '../images/images.service';
import type { Product } from '../inventory/product';
import type { Order } from '../orders/order';
import type { Purchase } from '../purchases/purchase';
import type { Sale } from '../sales/sale';

/** Everything stored in the database. */
export interface AppData {
  products: Product[];
  categories: Category[];
  sales: Sale[];
  customers: Customer[];
  discounts: Discount[];
  history: HistoryEntry[];
  images: ProductImages[];
  expenses: Expense[];
  cashCuts: CashCut[];
  purchases: Purchase[];
  orders: Order[];
}

export type Collection = keyof AppData;

export type Changes = {
  [C in Collection]?: { save: AppData[C]; remove: string[] };
};

export const COLLECTIONS: Collection[] = [
  'products',
  'categories',
  'sales',
  'customers',
  'discounts',
  'history',
  'images',
  'expenses',
  'cashCuts',
  'purchases',
  'orders',
];

export function emptyData(): AppData {
  return {
    products: [],
    categories: [],
    sales: [],
    customers: [],
    discounts: [],
    history: [],
    images: [],
    expenses: [],
    cashCuts: [],
    purchases: [],
    orders: [],
  };
}

/** What identifies a document; categories have a name instead of an id. */
export function keyOf(doc: AppData[Collection][number]): string {
  return 'id' in doc ? doc.id : doc.name;
}

/** What has to be saved and removed to go from `before` to `after`. */
export function compare(before: AppData, after: AppData): Changes {
  const changes: Record<string, { save: unknown[]; remove: string[] }> = {};
  for (const collection of COLLECTIONS) {
    if (before[collection] === after[collection]) continue;
    const previous = new Map(before[collection].map((d) => [keyOf(d), d]));
    const current = new Set(after[collection].map(keyOf));
    const save = after[collection].filter((d) => previous.get(keyOf(d)) !== d);
    const remove = [...previous.keys()].filter((key) => !current.has(key));
    if (save.length || remove.length) changes[collection] = { save, remove };
  }
  return changes as Changes;
}
