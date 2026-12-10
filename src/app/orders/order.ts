import { AppliedDiscount, Payment, SaleCustomer, SaleLine, subtract, sum } from '../sales/sale';

/** Copies the product data, so the agreed price does not change. */
export type OrderLine = Omit<SaleLine, 'cost'>;

/** What a customer asked for, to be delivered later. */
export interface Order {
  id: string;
  folio: string;
  date: string;
  customer: SaleCustomer;
  lines: OrderLine[];
  /** What will be charged, after the discount. */
  total: number;
  discount?: AppliedDiscount;
  /** The day it must be delivered, as `yyyy-MM-dd`. */
  deliveryDate?: string;
  /** The time of that day, as `HH:mm`. */
  deliveryTime?: string;
  notes?: string;
  /** What was paid before the delivery, from oldest to newest. */
  deposits?: Payment[];
  /**
   * The delivery date the customer was already reminded of; if it is put off, they are reminded
   * again.
   */
  contactedFor?: string;
  /** Date its products were put together. */
  readyAt?: string;
  /** When it was delivered, and the sale it became. */
  delivery?: { date: string; sale: { id: string; folio: string } };
  /** When it was canceled, and whether its deposits were given back. */
  cancellation?: { date: string; refunded: boolean };
}

export const ORDER_STATUSES = {
  pending: 'Por preparar',
  ready: 'Listo para entregar',
  delivered: 'Entregado',
  canceled: 'Cancelado',
} as const;

export type OrderStatus = keyof typeof ORDER_STATUSES;

export function orderStatus({ readyAt, delivery, cancellation }: Order): OrderStatus {
  if (cancellation) return 'canceled';
  if (delivery) return 'delivered';
  return readyAt ? 'ready' : 'pending';
}

/** Whether it is still to be delivered. */
export function isOpen({ delivery, cancellation }: Order): boolean {
  return !delivery && !cancellation;
}

export function amountDeposited(order: Order): number {
  return sum((order.deposits ?? []).map((d) => d.amount));
}

/** What will be left to pay when it is delivered; after that, its sale is what counts. */
export function orderBalance(order: Order): number {
  return isOpen(order) ? subtract(order.total, amountDeposited(order)) : 0;
}

export function nextOrderFolio(orders: Order[]): string {
  const highest = Math.max(0, ...orders.map((o) => Number(o.folio.replace('P-', ''))));
  return `P-${String(highest + 1).padStart(4, '0')}`;
}
