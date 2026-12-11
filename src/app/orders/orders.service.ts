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
import { isOpen, nextOrderFolio, Order, orderBalance, OrderLine } from './order';

interface ProductQuantity {
  productId: string;
  quantity: number;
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
    const lines = quantities.map(({ productId, quantity }): OrderLine => {
      const agreed = previous?.lines.find((l) => l.productId === productId);
      if (agreed) return { ...agreed, quantity };
      const product = this.inventory.get(productId);
      if (!product) throw new Error('A product no longer exists.');
      const { sku, name, price } = product;
      return { productId, sku, name, price, quantity };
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

  /** What cannot be delivered with what there is in the inventory. */
  missing(order: Order): MissingProduct[] {
    return order.lines.flatMap(({ productId, name, quantity }) => {
      const product = this.inventory.get(productId);
      const missing = quantity - (product?.stock ?? 0);
      return missing > 0 ? [{ productId, name, quantity: missing, removed: !product }] : [];
    });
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
      const { date, folio, deposits, readyAt, contactedFor } = previous;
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
        ...(readyAt && { readyAt }),
        ...(contactedFor && { contactedFor }),
      };
      if (orderBalance(order) < 0) throw new Error('The total does not cover the deposits.');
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

  /** Marks that the customer was reminded of the delivery, or that they were not. */
  async setContacted(id: string, contacted: boolean): Promise<void> {
    const order = await this.store.save(() => {
      const order = this.open(id);
      const { contactedFor: previous, ...data } = order;
      const { deliveryDate } = data;
      if (!deliveryDate) throw new Error('The order has no delivery date.');
      if ((previous === deliveryDate) !== contacted) {
        this.put({ ...data, ...(contacted && { contactedFor: deliveryDate }) });
        if (contacted) {
          const day = formatDate(deliveryDate, 'd MMM y', this.locale);
          this.log('orderContacted', order, `Entrega: ${day}`);
        }
      }
      return order;
    });
    this.notifications.show(
      contacted
        ? `Ya contactaste a ${order.customer.name} por el pedido ${order.folio}.`
        : `Falta contactar a ${order.customer.name} por el pedido ${order.folio}.`,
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

  /** Turns it into a sale, and takes its products out of the inventory. */
  async deliver(id: string, paymentMethod: SalePaymentMethod): Promise<Sale> {
    const { order, sale } = await this.store.save(() => {
      const order = this.open(id);
      const sale = this.sales.recordOrder(order, paymentMethod);
      const reference = { id: sale.id, folio: sale.folio };
      this.put({ ...order, delivery: { date: sale.date, sale: reference } });
      this.log('orderDelivered', order, '', reference);
      return { order, sale };
    });
    this.notifications.show(
      `Se entregó el pedido ${order.folio} y se registró la venta ${sale.folio}.`,
    );
    return sale;
  }

  /** `refund` is whether its deposits are given back. */
  async cancel(id: string, refund: boolean): Promise<void> {
    const order = await this.store.save(() => {
      const order = this.open(id);
      const refunded = refund && !!order.deposits?.length;
      this.put({ ...order, cancellation: { date: new Date().toISOString(), refunded } });
      this.log(
        'orderCanceled',
        order,
        order.deposits?.length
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
      return { ...l, category: product?.category ?? '', cost: product?.cost ?? 0 };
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
