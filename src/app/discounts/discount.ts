import { formatCurrency, formatDate, formatNumber } from '@angular/common';
import { toCents } from '../sales/sale';

export const DISCOUNT_TYPES = {
  percentage: 'Porcentaje (%)',
  amount: 'Cantidad fija ($)',
  cost: 'Precio de compra',
} as const;

export const SCOPES = {
  sale: 'Toda la venta',
  category: 'Una categoría',
  products: 'Productos',
} as const;

export const STATUSES = {
  current: 'Vigente',
  scheduled: 'Programado',
  expired: 'Vencido',
  inactive: 'Inactivo',
} as const;

export type DiscountType = keyof typeof DISCOUNT_TYPES;
export type Scope = keyof typeof SCOPES;
export type DiscountStatus = keyof typeof STATUSES;

export interface DiscountData {
  name: string;
  type: DiscountType;
  /**
   * Percentage or pesos; pesos are discounted per unit, unless it applies to the whole sale. Not
   * used for the cost price type.
   */
  value: number;
  scope: Scope;
  /** Only if the scope is a category. */
  category: string;
  /** Ids; only if the scope is products. */
  products: string[];
  /** Minimum sale amount; 0 if none is required. */
  minPurchase: number;
  /** Days as `yyyy-MM-dd`, both inclusive; empty if there is no limit. */
  from: string;
  to: string;
  active: boolean;
}

export interface Discount extends DiscountData {
  id: string;
  /** Unique, such as D-0001. It never changes, and it is not used again if it is removed. */
  code: string;
}

export interface DiscountableLine {
  productId: string;
  category: string;
  price: number;
  cost: number;
  quantity: number;
}

/** The one after all those already used. */
export function nextDiscountCode(used: string[]): string {
  const highest = Math.max(0, ...used.map((code) => Number(code.replace('D-', '')) || 0));
  return `D-${String(highest + 1).padStart(4, '0')}`;
}

export function status(d: DiscountData, today = currentDay()): DiscountStatus {
  if (!d.active) return 'inactive';
  if (d.from && today < d.from) return 'scheduled';
  if (d.to && today > d.to) return 'expired';
  return 'current';
}

export function appliesTo(d: DiscountData, line: DiscountableLine): boolean {
  switch (d.scope) {
    case 'sale':
      return true;
    case 'category':
      return line.category === d.category;
    case 'products':
      return d.products.includes(line.productId);
  }
}

/** Pesos discounted; 0 if it does not apply. Never more than the price of what it covers. */
export function calculateDiscount(d: DiscountData, lines: DiscountableLine[]): number {
  const sum = (list: DiscountableLine[], price: (l: DiscountableLine) => number) =>
    list.reduce((total, l) => total + price(l) * l.quantity, 0);
  const price = (l: DiscountableLine) => toCents(l.price);

  if (sum(lines, price) < toCents(d.minPurchase)) return 0;
  const included = lines.filter((l) => appliesTo(d, l));
  const max = sum(included, price);
  const value = toCents(d.value);
  const cents =
    d.type === 'cost'
      ? sum(included, (l) => price(l) - toCents(purchasePrice(l)))
      : d.type === 'percentage'
        ? Math.round((max * d.value) / 100)
        : d.scope === 'sale'
          ? value
          : sum(included, (l) => Math.min(value, price(l)));
  return Math.min(cents, max) / 100;
}

/**
 * What it cost, never above the price. A cost of 0 is not a giveaway: it means it was not captured.
 */
function purchasePrice({ price, cost }: DiscountableLine): number {
  return cost > 0 ? Math.min(price, cost) : price;
}

export function valueText(d: DiscountData, locale: string): string {
  if (d.type === 'cost') return DISCOUNT_TYPES.cost;
  if (d.type === 'percentage') return `${formatNumber(d.value, locale)}%`;
  const amount = formatCurrency(d.value, locale, '$', 'MXN');
  return d.scope === 'sale' ? amount : `${amount} por pieza`;
}

export function scopeText(d: DiscountData): string {
  if (d.scope === 'sale') return SCOPES.sale;
  if (d.scope === 'category') return d.category;
  return d.products.length === 1 ? '1 producto' : `${d.products.length} productos`;
}

export function validityText(d: DiscountData, locale: string): string {
  const day = (date: string) => formatDate(date, 'd MMM y', locale);
  if (d.from && d.to) {
    return d.from === d.to ? day(d.from) : `${day(d.from)} al ${day(d.to)}`;
  }
  if (d.from) return `Desde el ${day(d.from)}`;
  return d.to ? `Hasta el ${day(d.to)}` : 'Sin límite';
}

/** In one sentence, for the history and the preview. */
export function describeDiscount(d: DiscountData, locale: string): string {
  const minimum = d.minPurchase
    ? `compra mínima de ${formatCurrency(d.minPurchase, locale, '$', 'MXN')}`
    : '';
  const validity = d.from || d.to ? validityText(d, locale).toLowerCase() : '';
  const scope = d.scope === 'sale' ? 'toda la venta' : scopeText(d);
  return [`${valueText(d, locale)} en ${scope}`, minimum, validity].filter(Boolean).join(', ');
}

function currentDay(): string {
  return formatDate(new Date(), 'yyyy-MM-dd', 'en-US');
}
