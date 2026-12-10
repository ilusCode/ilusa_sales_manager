export const PAYMENT_METHODS = {
  cash: 'Efectivo',
  card: 'Tarjeta',
  transfer: 'Transferencia',
} as const;

export const NO_CUSTOMER = 'Público en general';

export type PaymentMethod = keyof typeof PAYMENT_METHODS;

/** How a sale is charged: right away, or later. */
export const SALE_PAYMENT_METHODS = { ...PAYMENT_METHODS, pending: 'Pendiente de pago' } as const;

export type SalePaymentMethod = keyof typeof SALE_PAYMENT_METHODS;

/** What is paid, in full or in parts, of a sale left pending. */
export interface Payment {
  id: string;
  date: string;
  amount: number;
  paymentMethod: PaymentMethod;
}

/** Copies the product data, so the sale does not change if it is later updated or removed. */
export interface SaleLine {
  productId: string;
  sku: string;
  name: string;
  price: number;
  cost: number;
  quantity: number;
}

/** Copy of the discount data, in case it is later changed or removed. */
export interface AppliedDiscount {
  id: string;
  name: string;
  /** Pesos discounted. */
  amount: number;
}

/** Copy of the name, in case the customer is later changed or removed. */
export interface SaleCustomer {
  id: string;
  name: string;
}

export interface Sale {
  id: string;
  folio: string;
  date: string;
  /** If none was selected, it was a walk-in customer. */
  customer?: SaleCustomer;
  lines: SaleLine[];
  /** What was charged, after the discount. */
  total: number;
  discount?: AppliedDiscount;
  paymentMethod: SalePaymentMethod;
  /** From oldest to newest; only if it was left pending payment. */
  payments?: Payment[];
  /** The day it must be paid by, as `yyyy-MM-dd`; only if it was left pending payment. */
  dueDate?: string;
  /** How much the customer handed over, if it was in cash and it was entered. */
  received?: number;
  /** Date it was canceled. */
  canceledAt?: string;
}

export function amount(line: { price: number; quantity: number }): number {
  return (toCents(line.price) * line.quantity) / 100;
}

export function sum(amounts: number[]): number {
  return amounts.reduce((total, i) => total + toCents(i), 0) / 100;
}

export function subtract(a: number, b: number): number {
  return (toCents(a) - toCents(b)) / 100;
}

/** What has already been paid of a sale left pending. */
export function amountPaid(sale: Sale): number {
  return sum((sale.payments ?? []).map((p) => p.amount));
}

/** What is left to pay; canceled sales owe nothing. */
export function balance(sale: Sale): number {
  return sale.paymentMethod !== 'pending' || sale.canceledAt
    ? 0
    : subtract(sale.total, amountPaid(sale));
}

/** How it was paid; a pending sale may end up paid in several ways. */
export function paidWith(sale: Sale): SalePaymentMethod[] {
  const payments = sale.payments ?? [];
  if (sale.paymentMethod !== 'pending' || balance(sale) > 0 || !payments.length) {
    return [sale.paymentMethod];
  }
  return [...new Set(payments.map((p) => p.paymentMethod))];
}

export function paymentText(sale: Sale): string {
  return paidWith(sale)
    .map((method) => SALE_PAYMENT_METHODS[method])
    .join(', ');
}

export function countItems(lines: { quantity: number }[]): number {
  return lines.reduce((total, l) => total + l.quantity, 0);
}

/** What is wrong with a quantity to sell; empty if nothing is. */
export function checkQuantity(quantity: number, stock: number): string {
  if (!Number.isInteger(quantity) || quantity < 1) return 'Escribe un número entero mayor que 0.';
  if (quantity > stock) return stock ? `Solo hay ${stock}.` : 'Ya no hay existencia.';
  return '';
}

export function nextFolio(sales: Sale[]): string {
  const highest = Math.max(0, ...sales.map((v) => Number(v.folio.replace('V-', ''))));
  return `V-${String(highest + 1).padStart(4, '0')}`;
}

/** Works in cents so decimals do not accumulate errors. */
export function toCents(amount: number): number {
  return Math.round(amount * 100);
}
