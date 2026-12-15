import {
  amount,
  AppliedDiscount,
  Payment,
  SaleCustomer,
  SaleLine,
  subtract,
  sum,
  toCents,
} from '../sales/sale';

/** Copies the product data, so the agreed price does not change. */
export type OrderLine = Omit<SaleLine, 'cost'>;

/** What was handed over on one occasion, and the sale it became. */
export interface OrderDelivery {
  date: string;
  sale: { id: string; folio: string };
  lines: { productId: string; quantity: number }[];
  /** What that sale is worth. */
  amount: number;
  /** What of the deposits went to that sale. */
  deposit: number;
}

/** Each time the customer was contacted, or tried to be, about a delivery. */
export interface ContactAttempt {
  date: string;
  result: 'contacted' | 'noAnswer';
  /** The delivery date it was about. */
  deliveryDate?: string;
  note?: string;
  /** Only if they did not answer: every how many minutes there is another reminder. */
  remindEvery?: number;
}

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
  /** From oldest to newest. */
  contactAttempts?: ContactAttempt[];
  /** Date its products were put together. */
  readyAt?: string;
  /**
   * Each time products were handed over, from oldest to newest, the last one included. The oldest
   * orders, delivered all at once, only have `delivery`.
   */
  deliveries?: OrderDelivery[];
  /** When the last of it was delivered, and the sale of that delivery. */
  delivery?: { date: string; sale: { id: string; folio: string } };
  /** When it was canceled, and whether its deposits were given back. */
  cancellation?: { date: string; refunded: boolean };
}

export const ORDER_STATUSES = {
  pending: 'Por preparar',
  ready: 'Listo para entregar',
  partial: 'Entregado en parte',
  delivered: 'Entregado',
  canceled: 'Cancelado',
} as const;

export type OrderStatus = keyof typeof ORDER_STATUSES;

export function orderStatus({ readyAt, delivery, deliveries, cancellation }: Order): OrderStatus {
  if (cancellation) return 'canceled';
  if (delivery) return 'delivered';
  if (readyAt) return 'ready';
  return deliveries?.length ? 'partial' : 'pending';
}

/** Whether it is still to be delivered. */
export function isOpen({ delivery, cancellation }: Order): boolean {
  return !delivery && !cancellation;
}

export function amountDeposited(order: Order): number {
  return sum((order.deposits ?? []).map((d) => d.amount));
}

/** How many of that product were already handed over. */
export function deliveredQuantity(order: Order, productId: string): number {
  if (order.delivery && !order.deliveries) {
    return order.lines.find((l) => l.productId === productId)?.quantity ?? 0;
  }
  return (order.deliveries ?? [])
    .flatMap((d) => d.lines)
    .filter((l) => l.productId === productId)
    .reduce((total, l) => total + l.quantity, 0);
}

/** What is still to be handed over; nothing once it is delivered or canceled. */
export function pendingLines(order: Order): OrderLine[] {
  if (!isOpen(order)) return [];
  return order.lines.flatMap((line) => {
    const quantity = line.quantity - deliveredQuantity(order, line.productId);
    return quantity > 0 ? [{ ...line, quantity }] : [];
  });
}

/** What the sales of its deliveries are worth. */
export function deliveredAmount(order: Order): number {
  return sum((order.deliveries ?? []).map((d) => d.amount));
}

/** What is still to be handed over, in money; nothing once it is delivered or canceled. */
export function pendingTotal(order: Order): number {
  return isOpen(order) ? subtract(order.total, deliveredAmount(order)) : 0;
}

/**
 * Takes `used` pesos from the deposits, oldest first, and gives what was taken and what is left;
 * a deposit taken only in part is split in two, both on the day it was received.
 */
export function splitDeposits(
  deposits: Payment[],
  used: number,
): { taken: Payment[]; left: Payment[] } {
  let cents = toCents(used);
  const taken: Payment[] = [];
  const left: Payment[] = [];
  for (const deposit of deposits) {
    const amount = toCents(deposit.amount);
    const take = Math.min(cents, amount);
    cents -= take;
    if (take > 0) taken.push({ ...deposit, amount: take / 100 });
    if (take < amount) left.push({ ...deposit, amount: (amount - take) / 100 });
  }
  return { taken, left };
}

/** The deposits, or the part of them, that have not gone to the sale of a delivery yet. */
export function depositsLeft(order: Order): Payment[] {
  if (order.delivery) return [];
  const used = sum((order.deliveries ?? []).map((d) => d.deposit));
  return splitDeposits(order.deposits ?? [], used).left;
}

export function amountLeftDeposited(order: Order): number {
  return sum(depositsLeft(order).map((d) => d.amount));
}

/**
 * What will be left to pay of what is still to be handed over; what was handed over is charged in
 * its sales.
 */
export function orderBalance(order: Order): number {
  return isOpen(order) ? subtract(pendingTotal(order), amountLeftDeposited(order)) : 0;
}

/**
 * What the products handed over are worth, at the agreed prices and with their share of the
 * discount. When it is the rest of the order, whatever is left, so the sales add up to its total.
 */
export function deliveryAmount(order: Order, lines: OrderLine[], rest: boolean): number {
  const left = pendingTotal(order);
  if (rest) return left;
  const subtotal = sum(lines.map(amount));
  const full = sum(order.lines.map(amount));
  if (!order.discount || !full) return Math.min(subtotal, left);
  const share = Math.round((toCents(order.total) * toCents(subtotal)) / toCents(full)) / 100;
  return Math.min(share, left);
}

export function nextOrderFolio(orders: Order[]): string {
  const highest = Math.max(0, ...orders.map((o) => Number(o.folio.replace('P-', ''))));
  return `P-${String(highest + 1).padStart(4, '0')}`;
}
