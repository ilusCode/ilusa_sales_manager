import { newId } from '../new-id';

export const PAYMENT_METHODS = {
  cash: 'Efectivo',
  card: 'Tarjeta',
  transfer: 'Transferencia',
} as const;

export const NO_CUSTOMER = 'Público en general';

export type PaymentMethod = keyof typeof PAYMENT_METHODS;

/** A part of what is charged on the spot, when a sale is paid in parts. */
export interface PaidNow {
  amount: number;
  paymentMethod: PaymentMethod;
}

/** How a sale is charged: right away, or later. */
export const SALE_PAYMENT_METHODS = { ...PAYMENT_METHODS, pending: 'Pendiente de pago' } as const;

export type SalePaymentMethod = keyof typeof SALE_PAYMENT_METHODS;

/** What is paid, in full or in parts, of a sale left pending. */
export interface Payment {
  id: string;
  date: string;
  amount: number;
  paymentMethod: PaymentMethod;
  /** Charged together with the sale, so the cash cut counts it as a sale. */
  onSale?: true;
}

/** Products the customer gave back after paying for them. */
export interface SaleReturn {
  id: string;
  date: string;
  lines: { productId: string; quantity: number }[];
  /** The money given back, and how. */
  amount: number;
  paymentMethod: PaymentMethod;
  /** Whether the products went back to the inventory. */
  restocked: boolean;
}

/** Copies the product data, so the sale does not change if it is later updated or removed. */
export interface SaleLine {
  productId: string;
  sku: string;
  name: string;
  price: number;
  cost: number;
  quantity: number;
  /** Pesos taken off each unit of this product only, besides the discount of the whole sale. */
  discount?: number;
}

/** Copy of the discount data, in case it is later changed or removed. */
export interface AppliedDiscount {
  id: string;
  /** The oldest ones do not have it. */
  code?: string;
  name: string;
  /** Pesos discounted. */
  amount: number;
}

/** `Descuento D-0001: Cliente frecuente` */
export function discountText({ code, name }: AppliedDiscount): string {
  return `Descuento${code ? ` ${code}` : ''}: ${name}`;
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
  /**
   * How many monthly payments what was left owed is split into, from 2 to 6; then it has no
   * `dueDate`, since each payment has its own.
   */
  installments?: number;
  /** How much the customer handed over, if it was in cash and it was entered. */
  received?: number;
  /** From oldest to newest; the lines and the total stay as they were sold. */
  returns?: SaleReturn[];
  /** The order it delivered, if it was one. */
  order?: { id: string; folio: string };
  /** Date it was canceled. */
  canceledAt?: string;
}

export function amount(line: { price: number; quantity: number; discount?: number }): number {
  return (toCents(unitPrice(line)) * line.quantity) / 100;
}

/** What each unit is charged, after the discount of that product. */
export function unitPrice({ price, discount = 0 }: { price: number; discount?: number }): number {
  return (toCents(price) - toCents(discount)) / 100;
}

/** What is wrong with the pesos taken off each unit of a product; empty if nothing is. */
export function checkLineDiscount(discount: number, price: number): string {
  if (!Number.isFinite(discount) || discount < 0) return 'Escribe una cantidad de 0 o más.';
  if (Math.abs(discount * 100 - toCents(discount)) > 1e-6) return 'Usa a lo más dos decimales.';
  return toCents(discount) > toCents(price) ? 'No puede ser más que el precio.' : '';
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

/** What has been given back of a sale. */
export function amountReturned(sale: Sale): number {
  return sum((sale.returns ?? []).map((r) => r.amount));
}

/** What the sale is worth after the returns. */
export function netSale(sale: Sale): number {
  return subtract(sale.total, amountReturned(sale));
}

/** Canceled ones do not count. */
export function sumSales(sales: Sale[]): { quantity: number; total: number } {
  const valid = sales.filter((s) => !s.canceledAt);
  return { quantity: valid.length, total: sum(valid.map(netSale)) };
}

export function returnedQuantity(sale: Sale, productId: string): number {
  return countItems(
    (sale.returns ?? []).flatMap((r) => r.lines).filter((l) => l.productId === productId),
  );
}

/** How many can still be returned. */
export function returnableQuantity(sale: Sale, productId: string): number {
  const sold = sale.lines.find((l) => l.productId === productId)?.quantity ?? 0;
  return sold - returnedQuantity(sale, productId);
}

/** Only what is already paid can be returned; otherwise its products are changed. */
export function canReturn(sale: Sale): boolean {
  return (
    !sale.canceledAt &&
    balance(sale) <= 0 &&
    sale.lines.some((l) => returnableQuantity(sale, l.productId) > 0)
  );
}

/** What to give back for those products, keyed by product, with their share of the discount. */
export function suggestedRefund(sale: Sale, quantities: ReadonlyMap<string, number>): number {
  const left = netSale(sale);
  const quantity = (line: SaleLine) => quantities.get(line.productId) ?? 0;
  if (sale.lines.every((l) => quantity(l) === returnableQuantity(sale, l.productId))) return left;
  const full = sum(sale.lines.map(amount));
  const returned = sum(sale.lines.map((l) => amount({ ...l, quantity: quantity(l) })));
  if (!full) return 0;
  return Math.min(left, Math.round((toCents(sale.total) * returned) / full) / 100);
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

/**
 * What is wrong with a quantity to sell; empty if nothing is. `stock` is what can be sold, and
 * `reserved` what is put aside for orders.
 */
export function checkQuantity(quantity: number, stock: number, reserved = 0): string {
  if (!Number.isInteger(quantity) || quantity < 1) return 'Escribe un número entero mayor que 0.';
  if (quantity <= stock) return '';
  if (reserved > 0) {
    const aside = reserved === 1 ? '1 está apartado' : `${reserved} están apartados`;
    return stock
      ? `Solo hay ${stock} libres; ${aside} para pedidos.`
      : 'Lo que hay está apartado para pedidos.';
  }
  return stock ? `Solo hay ${stock}.` : 'Ya no hay existencia.';
}

/**
 * What is wrong with how many of `quantity` are handed over now, when the rest is delivered later;
 * empty if nothing is. `available` is what there is that is not put aside for orders.
 */
export function checkHanded(handed: number, quantity: number, available: number): string {
  if (!Number.isInteger(handed) || handed < 0) return 'Escribe un número entero, 0 o mayor.';
  if (handed > quantity) return `No pueden ser más de ${quantity}.`;
  if (handed <= available) return '';
  return available ? `Solo hay ${available} para entregar ahora.` : 'No hay para entregar ahora.';
}

export function nextFolio(sales: Sale[]): string {
  const highest = Math.max(0, ...sales.map((v) => Number(v.folio.replace('V-', ''))));
  return `V-${String(highest + 1).padStart(4, '0')}`;
}

/** Works in cents so decimals do not accumulate errors. */
export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

/**
 * What is paid on the spot of a sale charged in parts: with several methods at once, or a part and
 * the rest left pending. Each one is more than zero, and together they are not more than what is
 * owed. Throws if they are not.
 */
export function paymentsNow(paid: readonly PaidNow[], owed: number, date: string): Payment[] {
  const payments = paid.map(({ amount, paymentMethod }): Payment => {
    const cents = toCents(amount);
    if (!(cents > 0) || !(paymentMethod in PAYMENT_METHODS)) {
      throw new Error('The payment is not valid.');
    }
    return { id: newId(), date, amount: cents / 100, paymentMethod, onSale: true };
  });
  if (!payments.length || toCents(sum(payments.map((p) => p.amount))) > toCents(owed)) {
    throw new Error('The payments are more than what is owed.');
  }
  return payments;
}
