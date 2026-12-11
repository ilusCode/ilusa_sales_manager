import { toCents } from '../sales/sale';

/** Copies the product data, so the purchase does not change if it is later updated or removed. */
export interface PurchaseLine {
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  /** What each one cost. */
  cost: number;
  /** The product's cost before and after the purchase. */
  previousCost: number;
  newCost: number;
}

/** Merchandise bought from a supplier. */
export interface Purchase {
  id: string;
  folio: string;
  date: string;
  supplier: string;
  lines: PurchaseLine[];
  total: number;
  /** The expense recorded for it, if it was paid with cash from the drawer. */
  expenseId?: string;
  /** Date it was canceled. */
  canceledAt?: string;
}

/** A product's cost after buying more of it: the average of everything there is. */
export function averageCost(
  product: { stock: number; cost: number },
  bought: { quantity: number; cost: number },
): number {
  const { stock, cost } = product;
  if (stock <= 0 || cost <= 0) return bought.cost;
  const cents = toCents(cost) * stock + toCents(bought.cost) * bought.quantity;
  return Math.round(cents / (stock + bought.quantity)) / 100;
}

export function nextPurchaseFolio(purchases: Purchase[]): string {
  const highest = Math.max(0, ...purchases.map((p) => Number(p.folio.replace('E-', ''))));
  return `E-${String(highest + 1).padStart(4, '0')}`;
}
