import { formatCurrency, formatDate } from '@angular/common';
import { inject, Injectable, LOCALE_ID } from '@angular/core';
import { CustomersService } from '../customers/customers.service';
import { Store } from '../data/store.service';
import { isDay, isTime } from '../day';
import { DiscountableLine } from '../discounts/discount';
import { DiscountsService } from '../discounts/discounts.service';
import { HistoryService } from '../history/history.service';
import { EntryType } from '../history/history-entry';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  amount,
  balance,
  checkLineDiscount,
  unitPrice,
  PaidNow,
  paymentsNow,
  Payment,
  PAYMENT_METHODS,
  PaymentMethod,
  Sale,
  SaleCustomer,
  SalePaymentMethod,
  subtract,
  sum,
  toCents,
} from '../sales/sale';
import { SalesService } from '../sales/sales.service';
import { ReservationsService } from './reservations.service';
import { REMINDER_INTERVALS } from './contact';
import {
  amountLeftDeposited,
  deliveredQuantity,
  deliveryAmount,
  ContactAttempt,
  depositsLeft,
  isOpen,
  nextOrderFolio,
  Order,
  orderBalance,
  OrderDelivery,
  OrderLine,
  pendingLines,
  splitDeposits,
} from './order';

interface ProductQuantity {
  productId: string;
  quantity: number;
  /** Pesos taken off each unit; only when it is ordered, and kept as agreed. */
  discount?: number;
}

export interface OrderInput {
  customerId: string;
  lines: ProductQuantity[];
  /** The one that was shown; never silently agrees on another if something changed meanwhile. */
  total: number;
  discountId?: string;
  deliveryDate?: string;
  /** Only with a date. */
  deliveryTime?: string;
  notes?: string;
}

export interface Deposit {
  amount: number;
  paymentMethod: PaymentMethod;
}

/** How contacting the customer went. */
export interface ContactInput {
  result: ContactAttempt['result'];
  note?: string;
  /** In minutes, one of `REMINDER_INTERVALS`; only used if they did not answer. */
  remindEvery?: number;
}

/** What is handed over in one delivery; without `lines`, all that is left. */
export interface DeliveryInput {
  paymentMethod: SalePaymentMethod;
  lines?: ProductQuantity[];
  /** When the rest is delivered; only if something is left. Without it, it has no date. */
  deliveryDate?: string;
  /** Only with a date. */
  deliveryTime?: string;
  /** With `pending`: what is paid on the spot, with one or more methods; the rest stays owed. */
  paidNow?: PaidNow[];
}

/** A sale of which only a part is handed over now; what is left becomes an order. */
export interface PartSaleInput extends OrderInput {
  /** What is handed over now, out of `lines`. */
  handed: ProductQuantity[];
  paymentMethod: SalePaymentMethod;
  /** With `pending`: what is paid on the spot, with one or more methods; the rest stays owed. */
  paidNow?: PaidNow[];
  /** The day what is owed of what is handed over must be paid by. */
  dueDate?: string;
}

/** What a delivery would be worth, and how it would be paid. */
export interface DeliveryQuote {
  lines: OrderLine[];
  /** With its share of the discount. */
  total: number;
  /** What of the deposits goes to it. */
  deposits: Payment[];
  /** What is left to pay of it. */
  due: number;
  /** Whether it is all that was left, so the order is delivered. */
  rest: boolean;
}

/** A product there is not enough of to deliver an order. */
export interface MissingProduct {
  productId: string;
  name: string;
  quantity: number;
  /** It is no longer in the inventory. */
  removed: boolean;
}

@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly store = inject(Store);
  private readonly customers = inject(CustomersService);
  private readonly discounts = inject(DiscountsService);
  private readonly history = inject(HistoryService);
  private readonly inventory = inject(InventoryService);
  private readonly notifications = inject(NotificationsService);
  private readonly sales = inject(SalesService);
  private readonly reservations = inject(ReservationsService);
  private readonly locale = inject(LOCALE_ID);
  /** From oldest to newest. */
  readonly orders = this.store.list('orders');

  get(id: string): Order | undefined {
    return this.orders().find((o) => o.id === id);
  }

  /**
   * What those products would cost; `previous` is the order being changed, whose prices and discount
   * are kept.
   */
  quote(
    quantities: ProductQuantity[],
    discountId?: string,
    previous?: Order,
  ): Pick<Order, 'lines' | 'total' | 'discount'> {
    const lines = quantities.map(({ productId, quantity, discount }): OrderLine => {
      const agreed = previous?.lines.find((l) => l.productId === productId);
      if (agreed) return { ...agreed, quantity };
      const product = this.inventory.get(productId);
      if (!product) throw new Error('A product no longer exists.');
      const { sku, name, price } = product;
      if (discount !== undefined && checkLineDiscount(discount, price)) {
        throw new Error('The discount of a product is not valid.');
      }
      return { productId, sku, name, price, quantity, ...(discount && { discount }) };
    });
    const given = previous?.discount;
    const discount = !discountId
      ? undefined
      : previous && given?.id === discountId
        ? this.discounts.recalculate(
            given,
            this.discountable(previous.lines),
            this.discountable(lines),
          )
        : this.discounts.apply(discountId, this.discountable(lines));
    const total = subtract(sum(lines.map(amount)), discount?.amount ?? 0);
    return { lines, total, ...(discount && { discount }) };
  }

  /** What of what is left cannot be delivered with what there is in the inventory. */
  missing(order: Order): MissingProduct[] {
    return pendingLines(order).flatMap(({ productId, name, quantity }) => {
      const product = this.inventory.get(productId);
      const missing = quantity - (product?.stock ?? 0);
      return missing > 0 ? [{ productId, name, quantity: missing, removed: !product }] : [];
    });
  }

  /**
   * What handing over those products would be worth and how it would be paid; without `lines`, all
   * that is left. Fails if they are not left to deliver or there are not enough in the inventory.
   */
  deliveryQuote(order: Order, quantities?: ProductQuantity[]): DeliveryQuote {
    const pending = pendingLines(order);
    const chosen = new Map(
      (quantities ?? pending).map(({ productId, quantity }) => [productId, quantity]),
    );
    for (const [productId, quantity] of chosen) {
      const left = pending.find((l) => l.productId === productId)?.quantity ?? 0;
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > left) {
        throw new Error('The quantity is not valid.');
      }
      if (quantity > (this.inventory.get(productId)?.stock ?? 0)) {
        throw new Error('There is not enough in the inventory.');
      }
    }
    const lines = pending.flatMap((line) => {
      const quantity = chosen.get(line.productId) ?? 0;
      return quantity > 0 ? [{ ...line, quantity }] : [];
    });
    if (!lines.length) throw new Error('Nothing is handed over.');
    const rest = pending.every((l) => chosen.get(l.productId) === l.quantity);
    const total = deliveryAmount(order, lines, rest);
    const credit = amountLeftDeposited(order);
    const deposits = splitDeposits(depositsLeft(order), Math.min(credit, total)).taken;
    const due = subtract(total, sum(deposits.map((d) => d.amount)));
    return { lines, total, deposits, due, rest };
  }

  async record(input: OrderInput, deposit?: Deposit): Promise<Order> {
    const order = await this.store.save(() => {
      const customer = this.customers.get(input.customerId);
      if (!customer) throw new Error('The customer no longer exists.');
      const order: Order = {
        id: crypto.randomUUID(),
        folio: nextOrderFolio(this.orders()),
        date: new Date().toISOString(),
        ...this.content(input, { id: customer.id, name: customer.name }),
      };
      this.store.put('orders', [...this.orders(), order]);
      this.log('order', order, `Total: ${this.money(order.total)}`);
      return deposit ? this.addDeposit(order, deposit).order : order;
    });
    this.notifications.show(`Se registró el pedido ${order.folio} por ${this.money(order.total)}.`);
    return order;
  }

  async update(id: string, input: OrderInput): Promise<void> {
    const order = await this.store.save(() => {
      const previous = this.open(id);
      const { date, folio, deposits, deliveries, readyAt, contactedFor, contactAttempts } =
        previous;
      const found = this.customers.get(input.customerId);
      // Its customer may have been removed since then.
      const customer =
        input.customerId === previous.customer.id
          ? previous.customer
          : found && { id: found.id, name: found.name };
      if (!customer) throw new Error('The customer no longer exists.');
      const order: Order = {
        id,
        folio,
        date,
        ...this.content(input, customer, previous),
        ...(deposits && { deposits }),
        ...(deliveries && { deliveries }),
        ...(readyAt && { readyAt }),
        ...(contactedFor && { contactedFor }),
        ...(contactAttempts && { contactAttempts }),
      };
      if (orderBalance(order) < 0) throw new Error('The total does not cover the deposits.');
      for (const line of previous.lines) {
        const quantity = order.lines.find((l) => l.productId === line.productId)?.quantity ?? 0;
        if (quantity < deliveredQuantity(previous, line.productId)) {
          throw new Error('It cannot be less than what was handed over.');
        }
      }
      if (!pendingLines(order).length) throw new Error('Nothing would be left to deliver.');
      if (isSame(previous, order)) return order;
      this.put(order);
      const total =
        order.total === previous.total
          ? ''
          : `Total: ${this.money(previous.total)} → ${this.money(order.total)}`;
      this.log('orderUpdated', order, total);
      return order;
    });
    this.notifications.show(`Se modificó el pedido ${order.folio}.`);
  }

  /**
   * Writes down that the customer was reminded of the delivery, or that they did not answer and when
   * to try again.
   */
  async recordContact(id: string, { result, note, remindEvery }: ContactInput): Promise<void> {
    const order = await this.store.save(() => {
      const order = this.open(id);
      const { deliveryDate } = order;
      if (!deliveryDate) throw new Error('The order has no delivery date.');
      if (order.contactedFor === deliveryDate) throw new Error('They were already contacted.');
      const contacted = result === 'contacted';
      if (!contacted && !REMINDER_INTERVALS.some(([minutes]) => minutes === remindEvery)) {
        throw new Error('The time until the next reminder is not valid.');
      }
      const text = note?.trim();
      const attempt: ContactAttempt = {
        date: new Date().toISOString(),
        result,
        deliveryDate,
        ...(text && { note: text }),
        ...(!contacted && { remindEvery }),
      };
      this.put({
        ...order,
        contactAttempts: [...(order.contactAttempts ?? []), attempt],
        ...(contacted && { contactedFor: deliveryDate }),
      });
      const day = formatDate(deliveryDate, 'd MMM y', this.locale);
      this.log(
        contacted ? 'orderContacted' : 'orderNoAnswer',
        order,
        `Entrega: ${day}${text ? `. Nota: ${text}` : ''}`,
      );
      return order;
    });
    this.notifications.show(
      result === 'contacted'
        ? `Ya contactaste a ${order.customer.name} por el pedido ${order.folio}.`
        : `${order.customer.name} no contestó por el pedido ${order.folio}. Te avisaremos de nuevo.`,
    );
  }

  /** Takes back that the customer was contacted, marked by mistake. */
  async undoContact(id: string): Promise<void> {
    const order = await this.store.save(() => {
      const order = this.open(id);
      const { contactedFor, contactAttempts: attempts = [], ...data } = order;
      if (!contactedFor) return order;
      const left = attempts.at(-1)?.result === 'contacted' ? attempts.slice(0, -1) : attempts;
      this.put({ ...data, ...(left.length > 0 && { contactAttempts: left }) });
      return order;
    });
    this.notifications.show(
      `Falta contactar a ${order.customer.name} por el pedido ${order.folio}.`,
    );
  }

  /** Marks that its products are put together, or that they no longer are. */
  async setReady(id: string, ready: boolean): Promise<void> {
    const folio = await this.store.save(() => {
      const { readyAt: previous, ...data } = this.open(id);
      if (!!previous !== ready) {
        const order = { ...data, ...(ready && { readyAt: new Date().toISOString() }) };
        this.put(order);
        this.log(ready ? 'orderReady' : 'orderNotReady', order);
      }
      return data.folio;
    });
    this.notifications.show(
      ready ? `El pedido ${folio} está listo.` : `El pedido ${folio} quedó por preparar.`,
    );
  }

  /** Records what the customer pays before the delivery. */
  async recordDeposit(id: string, deposit: Deposit): Promise<void> {
    const { order, payment } = await this.store.save(() => this.addDeposit(this.open(id), deposit));
    const left = orderBalance(order);
    this.notifications.show(
      `Se registró un anticipo de ${this.money(payment.amount)} del pedido ${order.folio}. ` +
        (left > 0 ? `Falta ${this.money(left)}.` : 'Ya quedó pagado.'),
    );
  }

  /** Removes a deposit recorded by mistake. */
  async removeDeposit(id: string, depositId: string): Promise<void> {
    const removed = await this.store.save(() => {
      const order = this.open(id);
      const payment = order.deposits?.find((d) => d.id === depositId);
      if (!payment) return undefined;
      const left = depositsLeft(order).find((d) => d.id === depositId);
      if (left?.amount !== payment.amount) {
        throw new Error('That deposit already went to the sale of a delivery.');
      }
      const deposits = order.deposits?.filter((d) => d !== payment);
      const changed = { ...order, deposits };
      this.put(changed);
      this.logDeposit('depositRemoved', changed, payment);
      return { order, payment };
    });
    if (!removed) return;
    this.notifications.show(
      `Se quitó un anticipo de ${this.money(removed.payment.amount)} ` +
        `del pedido ${removed.order.folio}.`,
    );
  }

  /**
   * Hands over what is left of it, or part of it: that part becomes a sale and its products leave
   * the inventory. If something is left, it gets the date it will be delivered on and goes back to
   * be prepared.
   */
  async deliver(id: string, input: DeliveryInput): Promise<Sale> {
    const { order, sale, rest } = await this.store.save(() => {
      const order = this.open(id);
      const quote = this.deliveryQuote(order, input.lines);
      const { sale } = this.handOver(order, quote, input);
      return { order, sale, rest: quote.rest };
    });
    this.notifications.show(
      rest
        ? `Se entregó el pedido ${order.folio} y se registró la venta ${sale.folio}.`
        : `Se entregó una parte del pedido ${order.folio} y se registró la venta ${sale.folio}.`,
    );
    return sale;
  }

  /**
   * Sells some products but hands over only a part of them now: that part becomes a sale, and what
   * is left becomes an order of the customer, to be delivered later. What is paid now goes first to
   * the products handed over, and the rest is a deposit of the order.
   */
  async sellInPart(input: PartSaleInput): Promise<{ sale: Sale; order: Order }> {
    const { sale, order } = await this.store.save(() => {
      const { handed, paymentMethod, paidNow, dueDate, ...data } = input;
      // What is handed over now cannot be what is put aside for other orders.
      for (const { productId, quantity } of handed) {
        const product = this.inventory.get(productId);
        if (quantity > 0 && (!product || quantity > this.reservations.available(product))) {
          throw new Error('That much is not left besides what is put aside.');
        }
      }
      if (dueDate && !isDay(dueDate)) throw new Error('The due date is not valid.');
      if (paymentMethod !== 'pending' && paidNow?.length) {
        throw new Error('Only a pending sale is paid in parts.');
      }
      const customer = this.customers.get(data.customerId);
      if (!customer) throw new Error('The customer no longer exists.');
      const date = new Date().toISOString();
      const created: Order = {
        id: crypto.randomUUID(),
        folio: nextOrderFolio(this.orders()),
        date,
        ...this.content(data, { id: customer.id, name: customer.name }),
      };
      const quote = this.deliveryQuote(created, handed);
      if (quote.rest) throw new Error('Nothing would be left to deliver.');
      const paid: PaidNow[] =
        paymentMethod === 'pending' ? (paidNow ?? []) : [{ amount: created.total, paymentMethod }];
      const payments = paid.length ? paymentsNow(paid, created.total, date) : [];
      const { taken, left } = splitDeposits(payments, quote.total);
      this.store.put('orders', [...this.orders(), created]);
      this.log('order', created, `Total: ${this.money(created.total)}`);
      // Paid with one method, it is a sale like any other; if not, it is paid in parts.
      const { sale, order: rest } = this.handOver(created, quote, {
        ...data,
        paymentMethod,
        ...(paymentMethod === 'pending' && {
          paidNow: taken.map(({ amount, paymentMethod }) => ({ amount, paymentMethod })),
        }),
        dueDate,
      });
      const order = left.reduce(
        (order, { amount, paymentMethod }) =>
          this.addDeposit(order, { amount, paymentMethod }).order,
        rest,
      );
      return { sale, order };
    });
    const owed = sum([balance(sale), orderBalance(order)]);
    this.notifications.show(
      `Se registró la venta ${sale.folio} por ${this.money(sale.total)} y el pedido ` +
        `${order.folio} con lo que falta por entregar.` +
        (owed > 0 ? ` Falta pagar ${this.money(owed)}.` : ''),
    );
    return { sale, order };
  }

  /**
   * Records the sale of what is handed over and leaves the order with what is left; if nothing is,
   * it is delivered. Used inside `Store.save`.
   */
  private handOver(
    order: Order,
    quote: DeliveryQuote,
    input: DeliveryInput & { dueDate?: string },
  ): { sale: Sale; order: Order } {
    const { deliveryDate, deliveryTime } = input;
    if (!quote.rest) {
      if (deliveryTime && !isTime(deliveryTime)) throw new Error('The time is not valid.');
      if (deliveryDate && !isDay(deliveryDate)) throw new Error('The date is not valid.');
    }
    const sale = this.sales.recordOrder(
      order,
      quote,
      input.paymentMethod,
      input.paidNow,
      input.dueDate,
    );
    const reference = { id: sale.id, folio: sale.folio };
    const done: OrderDelivery = {
      date: sale.date,
      sale: reference,
      lines: quote.lines.map(({ productId, quantity }) => ({ productId, quantity })),
      amount: quote.total,
      deposit: subtract(quote.total, quote.due),
    };
    const deliveries = [...(order.deliveries ?? []), done];
    if (quote.rest) {
      const delivered = { ...order, deliveries, delivery: { date: sale.date, sale: reference } };
      this.put(delivered);
      this.log('orderDelivered', order, '', reference);
      return { sale, order: delivered };
    }
    // What is left has its own date, and has to be put together again.
    const changed: Order = { ...order, deliveries };
    delete changed.readyAt;
    delete changed.deliveryDate;
    delete changed.deliveryTime;
    if (deliveryDate) changed.deliveryDate = deliveryDate;
    if (deliveryDate && deliveryTime) changed.deliveryTime = deliveryTime;
    this.put(changed);
    const items = (lines: OrderLine[]) => lines.map((l) => `${l.name} (${l.quantity})`).join(', ');
    this.log(
      'orderPartlyDelivered',
      changed,
      `Entregado: ${items(quote.lines)}. Falta: ${items(pendingLines(changed))}`,
      reference,
    );
    return { sale, order: changed };
  }

  /** `refund` is whether its deposits are given back. */
  async cancel(id: string, refund: boolean): Promise<void> {
    const order = await this.store.save(() => {
      const order = this.open(id);
      const refunded = refund && amountLeftDeposited(order) > 0;
      this.put({ ...order, cancellation: { date: new Date().toISOString(), refunded } });
      this.log(
        'orderCanceled',
        order,
        amountLeftDeposited(order) > 0
          ? refunded
            ? 'Se devolvió el anticipo'
            : 'No se devolvió el anticipo'
          : '',
      );
      return order;
    });
    this.notifications.show(`Se canceló el pedido ${order.folio}.`);
  }

  private content(
    { lines, total, discountId, deliveryDate, deliveryTime, notes }: OrderInput,
    customer: SaleCustomer,
    previous?: Order,
  ) {
    if (!lines.length || lines.some((l) => !Number.isInteger(l.quantity) || l.quantity < 1)) {
      throw new Error('The quantity is not valid.');
    }
    if (deliveryTime && !isTime(deliveryTime)) throw new Error('The time is not valid.');
    if (deliveryDate && !isDay(deliveryDate)) throw new Error('The date is not valid.');
    const quote = this.quote(lines, discountId, previous);
    if (discountId && !quote.discount) throw new Error('The discount no longer applies.');
    if (quote.total !== total) throw new Error('The total changed.');
    const text = notes?.trim();
    return {
      customer,
      ...quote,
      ...(deliveryDate && { deliveryDate }),
      ...(deliveryDate && deliveryTime && { deliveryTime }),
      ...(text && { notes: text }),
    };
  }

  private addDeposit(order: Order, { amount, paymentMethod }: Deposit) {
    const cents = toCents(amount);
    if (!(cents > 0) || cents > toCents(orderBalance(order))) {
      throw new Error('The deposit is not valid.');
    }
    const payment: Payment = {
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      amount: cents / 100,
      paymentMethod,
    };
    const changed = { ...order, deposits: [...(order.deposits ?? []), payment] };
    this.put(changed);
    this.logDeposit('deposit', changed, payment);
    return { order: changed, payment };
  }

  /** Fails if it was already delivered or canceled. */
  private open(id: string): Order {
    const order = this.get(id);
    if (!order || !isOpen(order)) throw new Error('The order is not open.');
    return order;
  }

  /** Some discounts depend on the category and the cost. */
  private discountable(lines: OrderLine[]): DiscountableLine[] {
    return lines.map((l) => {
      const product = this.inventory.get(l.productId);
      return {
        ...l,
        price: unitPrice(l),
        category: product?.category ?? '',
        cost: product?.cost ?? 0,
      };
    });
  }

  private put(order: Order): void {
    this.store.put(
      'orders',
      this.orders().map((o) => (o.id === order.id ? order : o)),
    );
  }

  private logDeposit(type: 'deposit' | 'depositRemoved', order: Order, payment: Payment): void {
    this.log(
      type,
      order,
      `${this.money(payment.amount)} (${PAYMENT_METHODS[payment.paymentMethod]}). ` +
        `Falta: ${this.money(orderBalance(order))}`,
    );
  }

  private log(
    type: EntryType,
    { id, folio, customer }: Order,
    detail = '',
    sale?: Sale['order'],
  ): void {
    this.history.record({
      type,
      name: customer.name,
      order: { id, folio },
      ...(sale && { sale }),
      ...(detail && { detail }),
      changes: [],
    });
  }

  private money(amount: number): string {
    return formatCurrency(amount, this.locale, '$', 'MXN');
  }
}

/** Whether changing an order left it as it was, in whichever order its fields are. */
function isSame(before: Order, after: Order): boolean {
  return (
    JSON.stringify({ ...before, ...after }) === JSON.stringify(before) &&
    Object.keys(before).every((key) => key in after)
  );
}
