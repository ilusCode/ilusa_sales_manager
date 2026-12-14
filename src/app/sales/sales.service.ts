import { ReservationsService } from '../orders/reservations.service';
import { formatCurrency, formatDate } from '@angular/common';
import { inject, Injectable, LOCALE_ID } from '@angular/core';
import { CustomersService } from '../customers/customers.service';
import { Store } from '../data/store.service';
import { isDay } from '../day';
import { DiscountableLine } from '../discounts/discount';
import { DiscountsService } from '../discounts/discounts.service';
import { HistoryService } from '../history/history.service';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { Order, OrderLine } from '../orders/order';
import {
  toCents,
  checkLineDiscount,
  unitPrice,
  PaymentMethod,
  PAYMENT_METHODS,
  SalePaymentMethod,
  amount,
  SaleLine,
  Payment,
  PaidNow,
  paymentsNow,
  paymentText,
  amountPaid,
  subtract,
  canReturn,
  countItems,
  netSale,
  returnableQuantity,
  SaleReturn,
  balance,
  nextFolio,
  sum,
  Sale,
} from './sale';
import { isInstallments, nextInstallment } from './installments';

export interface SaleInput {
  /** `discount`: pesos taken off each unit of that product. */
  lines: { productId: string; quantity: number; discount?: number }[];
  paymentMethod: SalePaymentMethod;
  /** The one that was shown; never silently charges another if something changed meanwhile. */
  total?: number;
  received?: number;
  discountId?: string;
  customerId?: string;
  /** The day it must be paid by; only for pending sales. */
  dueDate?: string;
  /** How many monthly payments what is left owed is split into, from 2 to 6; then no `dueDate`. */
  installments?: number;
  /**
   * With `pending`: what is paid on the spot, with one or more methods. If it covers the total,
   * the sale is paid with all of them; if not, the rest is left pending.
   */
  paidNow?: PaidNow[];
}

export interface ReturnInput {
  /** By product. */
  quantities: ReadonlyMap<string, number>;
  /** The money given back. */
  amount: number;
  paymentMethod: PaymentMethod;
  /** Whether the products go back to the inventory. */
  restock: boolean;
}

@Injectable({ providedIn: 'root' })
export class SalesService {
  private readonly store = inject(Store);
  private readonly customers = inject(CustomersService);
  private readonly discounts = inject(DiscountsService);
  private readonly history = inject(HistoryService);
  private readonly inventory = inject(InventoryService);
  private readonly reservations = inject(ReservationsService);
  private readonly notifications = inject(NotificationsService);
  private readonly locale = inject(LOCALE_ID);
  /** From oldest to newest. */
  readonly sales = this.store.list('sales');

  get(id: string): Sale | undefined {
    return this.sales().find((v) => v.id === id);
  }

  /** Records the sale and takes the products out of the inventory. */
  async record(input: SaleInput): Promise<Sale> {
    const sale = await this.store.save(() => {
      const newSale = this.create(input);
      this.store.put('sales', [...this.sales(), newSale]);
      this.inventory.takeSold(newSale, input.lines);
      // A part paid now of what is left pending is a payment like any other.
      if (balance(newSale) > 0)
        newSale.payments?.forEach((p) => this.logPayment('payment', newSale, p));
      return newSale;
    });
    const owed = balance(sale);
    this.notifications.show(
      `Se registró la venta ${sale.folio} por ${this.money(sale.total)}` +
        (sale.paymentMethod !== 'pending'
          ? '.'
          : owed === 0
            ? ` (${paymentText(sale)}).`
            : (sale.payments?.length
                ? `; abonó ${this.money(amountPaid(sale))} y falta ${this.money(owed)}`
                : ', pendiente de pago') +
              (sale.installments ? `, en ${sale.installments} pagos mensuales.` : '.')),
    );
    return sale;
  }

  /**
   * Records the sale of what is handed over of an order, at the prices that were agreed on. `total`
   * is what those products are worth with their share of the discount, and `deposits` what of the
   * deposits goes to it; what is left to pay is charged as told. With `pending`, `paidNow` is what
   * is paid of it on the spot, with one or more methods, and `dueDate` the day what is left owed
   * must be paid by. Used inside `Store.save`.
   */
  recordOrder(
    order: Order,
    { lines: handed, total, deposits }: { lines: OrderLine[]; total: number; deposits: Payment[] },
    paymentMethod: SalePaymentMethod,
    paidNow?: PaidNow[],
    dueDate?: string,
  ): Sale {
    const { id, folio, customer, discount } = order;
    const lines = handed.map((line): SaleLine => {
      const product = this.inventory.get(line.productId);
      if (!product) throw new Error('A product no longer exists.');
      return { ...line, cost: product.cost };
    });
    const discounted = subtract(sum(lines.map(amount)), total);
    const date = new Date().toISOString();
    const left = subtract(total, sum(deposits.map((d) => d.amount)));
    const method = left > 0 ? paymentMethod : 'cash';
    if (paidNow?.length && method !== 'pending') {
      throw new Error('Only a pending sale is paid in parts.');
    }
    // With a deposit, it is paid in parts, each one on the day it was received.
    const paidOnDelivery: Payment[] = paidNow?.length
      ? paymentsNow(paidNow, left, date)
      : deposits.length && left > 0 && method !== 'pending'
        ? [{ id: crypto.randomUUID(), date, amount: left, paymentMethod: method, onSale: true }]
        : [];
    const payments = [...deposits, ...paidOnDelivery];
    const owed = subtract(total, sum(payments.map((p) => p.amount)));
    const sale: Sale = {
      id: crypto.randomUUID(),
      folio: nextFolio(this.sales()),
      date,
      customer,
      lines,
      total,
      ...(discount && discounted > 0 && { discount: { ...discount, amount: discounted } }),
      paymentMethod: payments.length ? 'pending' : method,
      ...(payments.length && { payments }),
      ...(method === 'pending' && owed > 0 && dueDate && { dueDate }),
      order: { id, folio },
    };
    this.store.put('sales', [...this.sales(), sale]);
    this.inventory.takeSold(sale, lines);
    paidOnDelivery.forEach((p) => this.logPayment('payment', sale, p));
    return sale;
  }

  private create({
    lines,
    total: expected,
    paymentMethod,
    received,
    discountId,
    customerId,
    dueDate,
    paidNow,
    installments,
  }: SaleInput): Sale {
    if (!lines.length) throw new Error('The sale has no products.');
    const customer = customerId ? this.customers.get(customerId) : undefined;
    if (customerId && !customer) throw new Error('The customer no longer exists.');
    const saleLines = lines.map(({ productId, quantity, discount }): SaleLine => {
      const product = this.inventory.get(productId);
      if (!product) throw new Error('A product no longer exists.');
      if (quantity > this.reservations.available(product)) {
        throw new Error('That much is not left besides what is put aside.');
      }
      const { sku, name, price, cost } = product;
      if (discount !== undefined && checkLineDiscount(discount, price)) {
        throw new Error('The discount of a product is not valid.');
      }
      return { productId, sku, name, price, cost, quantity, ...(discount && { discount }) };
    });
    const discount = discountId && this.discounts.apply(discountId, this.withCategory(saleLines));
    if (discountId && !discount) throw new Error('The discount no longer applies.');
    const total = subtract(sum(saleLines.map(amount)), discount ? discount.amount : 0);
    if (expected !== undefined && expected !== total) throw new Error('The total changed.');
    const date = new Date().toISOString();
    if (paidNow?.length && paymentMethod !== 'pending') {
      throw new Error('Only a pending sale is paid in parts.');
    }
    const payments = paidNow?.length ? paymentsNow(paidNow, total, date) : undefined;
    const owed = subtract(total, sum((payments ?? []).map((p) => p.amount)));
    if (paymentMethod === 'pending' && (total <= 0 || (owed > 0 && !customer))) {
      throw new Error('A pending sale needs a customer and a total.');
    }
    if (dueDate && !isDay(dueDate)) throw new Error('The due date is not valid.');
    if (installments !== undefined && !(isInstallments(installments) && owed > 0 && !dueDate)) {
      throw new Error('Only what is left owed is split into monthly payments.');
    }
    if (received !== undefined && subtract(received, total) < 0) {
      throw new Error('The payment does not cover the total.');
    }
    return {
      id: crypto.randomUUID(),
      folio: nextFolio(this.sales()),
      date,
      ...(customer && { customer: { id: customer.id, name: customer.name } }),
      lines: saleLines,
      total,
      ...(discount && { discount }),
      paymentMethod,
      ...(paymentMethod === 'cash' && received !== undefined && { received }),
      ...(paymentMethod === 'pending' && owed > 0 && dueDate && { dueDate }),
      ...(installments && { installments }),
      ...(payments && { payments }),
    };
  }

  /**
   * How a sale would be with only those products and quantities, at the prices it was sold. The
   * quantities are keyed by product.
   */
  revise(sale: Sale, quantities: ReadonlyMap<string, number>): Sale {
    const { discount: previous, ...data } = sale;
    const lines = sale.lines.flatMap((l) => {
      const quantity = quantities.get(l.productId);
      return quantity === undefined ? [] : [{ ...l, quantity }];
    });
    const discount =
      previous &&
      this.discounts.recalculate(previous, this.withCategory(sale.lines), this.withCategory(lines));
    const total = subtract(sum(lines.map(amount)), discount?.amount ?? 0);
    return { ...data, lines, total, ...(discount && { discount }) };
  }

  /**
   * Changes the quantities of a pending sale, or takes products off it, and adjusts the inventory.
   * `expected` is the total that was shown.
   */
  async updateProducts(
    id: string,
    quantities: ReadonlyMap<string, number>,
    expected: number,
  ): Promise<void> {
    const sale = await this.store.save(() => {
      const previous = this.get(id);
      if (!previous || balance(previous) <= 0) throw new Error('The sale is not pending.');
      const sale = this.revise(previous, quantities);
      if (!sale.lines.length) throw new Error('The sale has no products.');
      if (sale.lines.some((l) => !Number.isInteger(l.quantity) || l.quantity < 1)) {
        throw new Error('The quantity is not valid.');
      }
      if (sale.total !== expected) throw new Error('The total changed.');
      if (sale.total <= 0 || balance(sale) < 0) {
        throw new Error('The total does not cover what was already paid.');
      }
      const moved = previous.lines
        .map(({ productId, quantity }) => ({
          productId,
          quantity: (quantities.get(productId) ?? 0) - quantity,
        }))
        .filter((l) => l.quantity);
      if (!moved.length) return undefined;
      for (const { productId, quantity } of moved) {
        const product = this.inventory.get(productId);
        if (quantity > 0 && (!product || quantity > this.reservations.available(product))) {
          throw new Error('That much is not left besides what is put aside.');
        }
      }
      this.inventory.adjustSold(sale, moved);
      return this.update(sale);
    });
    if (!sale) return;
    this.notifications.show(
      `Se modificó la venta ${sale.folio}. ` +
        (balance(sale) > 0 ? `Ahora el total es ${this.money(sale.total)}.` : 'Ya quedó pagada.'),
    );
  }

  /** Cancels the sale and returns its products to the inventory. */
  async cancel(id: string): Promise<void> {
    const sale = await this.store.save(() => {
      const sale = this.get(id);
      if (!sale || sale.canceledAt) return undefined;
      if (sale.returns?.length) throw new Error('Part of the sale was already returned.');
      this.update({ ...sale, canceledAt: new Date().toISOString() });
      this.inventory.returnSold('cancellation', sale, sale.lines);
      return sale;
    });
    if (!sale) return;
    this.notifications.show(
      `Se canceló la venta ${sale.folio} y sus productos volvieron al inventario.`,
    );
  }

  /** Records that the customer gave back products they had already paid for. */
  async returnProducts(id: string, input: ReturnInput): Promise<void> {
    const { paymentMethod, restock } = input;
    const { sale, amount } = await this.store.save(() => {
      const sale = this.get(id);
      if (!sale || !canReturn(sale)) throw new Error('The sale cannot be returned.');
      const lines = [...input.quantities].map(([productId, quantity]) => ({ productId, quantity }));
      const valid = lines.every(
        ({ productId, quantity }) =>
          Number.isInteger(quantity) &&
          quantity > 0 &&
          quantity <= returnableQuantity(sale, productId),
      );
      if (!lines.length || !valid) throw new Error('The quantity is not valid.');
      const cents = toCents(input.amount);
      if (!(cents >= 0) || cents > toCents(netSale(sale))) {
        throw new Error('The amount is not valid.');
      }
      const amount = cents / 100;
      const saleReturn: SaleReturn = {
        id: crypto.randomUUID(),
        date: new Date().toISOString(),
        lines,
        amount,
        paymentMethod,
        restocked: restock,
      };
      this.update({ ...sale, returns: [...(sale.returns ?? []), saleReturn] });
      const items = countItems(lines);
      this.history.record({
        type: 'return',
        name: sale.customer?.name ?? sale.folio,
        sale: { id: sale.id, folio: sale.folio },
        detail:
          `${items} ${items === 1 ? 'artículo' : 'artículos'}. Se devolvieron ` +
          `${this.money(amount)} (${PAYMENT_METHODS[paymentMethod]})`,
        changes: [],
      });
      if (restock) this.inventory.returnSold('return', sale, lines);
      return { sale, amount };
    });
    this.notifications.show(
      `Se registró la devolución de la venta ${sale.folio} por ${this.money(amount)}.`,
    );
  }

  /** Records a payment, full or partial, for a pending sale. */
  async recordPayment(id: string, amount: number, paymentMethod: PaymentMethod): Promise<void> {
    const { sale, payment } = await this.store.save(() => {
      const previous = this.get(id);
      if (!previous) throw new Error('The sale no longer exists.');
      const cents = toCents(amount);
      if (!(cents > 0) || cents > toCents(balance(previous))) {
        throw new Error('The payment is not valid.');
      }
      const payment: Payment = {
        id: crypto.randomUUID(),
        date: new Date().toISOString(),
        amount: cents / 100,
        paymentMethod,
      };
      const sale = this.update({ ...previous, payments: [...(previous.payments ?? []), payment] });
      this.logPayment('payment', sale, payment);
      return { sale, payment };
    });
    const remaining = balance(sale);
    const next = nextInstallment(sale);
    this.notifications.show(
      `Se registró un pago de ${this.money(payment.amount)} de la venta ${sale.folio}. ` +
        (remaining <= 0
          ? 'Ya quedó pagada.'
          : `Falta ${this.money(remaining)}` +
            (next
              ? `; el siguiente pago es de ${this.money(subtract(next.amount, next.paid))} ` +
                `el ${this.dayText(next.date)}.`
              : '.')),
    );
  }

  /** Removes a payment recorded by mistake. */
  async removePayment(id: string, paymentId: string): Promise<void> {
    const removed = await this.store.save(() => {
      const sale = this.get(id);
      const payment = sale?.payments?.find((p) => p.id === paymentId);
      if (!sale?.payments || !payment || sale.canceledAt) return undefined;
      if (sale.returns?.length) throw new Error('Part of the sale was already returned.');
      if (!sale.customer) throw new Error('Without a customer, nothing can be left owed.');
      const newSale = this.update({
        ...sale,
        payments: sale.payments.filter((p) => p !== payment),
      });
      this.logPayment('paymentRemoved', newSale, payment);
      return { sale, payment };
    });
    if (!removed) return;
    this.notifications.show(
      `Se quitó un pago de ${this.money(removed.payment.amount)} de la venta ${removed.sale.folio}.`,
    );
  }

  /** Sets the day a pending sale must be paid by, or removes it. */
  async setDueDate(id: string, dueDate: string | undefined): Promise<void> {
    const changed = await this.store.save(() => {
      const sale = this.get(id);
      if (!sale || balance(sale) <= 0) throw new Error('The sale is not pending.');
      if (dueDate && !isDay(dueDate)) throw new Error('The due date is not valid.');
      if (sale.installments) throw new Error('Each monthly payment has its own date.');
      const { dueDate: previous, ...data } = sale;
      if (previous === dueDate) return false;
      this.update({ ...data, ...(dueDate && { dueDate }) });
      const text = (day?: string) => (day ? this.dayText(day) : 'sin fecha');
      this.history.record({
        type: 'dueDate',
        name: sale.customer?.name ?? sale.folio,
        sale: { id: sale.id, folio: sale.folio },
        detail: `${text(previous)} → ${text(dueDate)}`,
        changes: [],
      });
      return true;
    });
    if (!changed) return;
    this.notifications.show(
      dueDate
        ? `La fecha límite de pago es el ${this.dayText(dueDate)}.`
        : 'Se quitó la fecha límite de pago.',
    );
  }

  /** Some discounts depend on it. */
  private withCategory(lines: SaleLine[]): DiscountableLine[] {
    // The discount of the whole sale goes on what is left after the discount of each product.
    return lines.map((l) => ({
      ...l,
      price: unitPrice(l),
      category: this.inventory.get(l.productId)?.category ?? '',
    }));
  }

  private update(sale: Sale): Sale {
    this.store.put(
      'sales',
      this.sales().map((v) => (v.id === sale.id ? sale : v)),
    );
    return sale;
  }

  private logPayment(type: 'payment' | 'paymentRemoved', sale: Sale, payment: Payment): void {
    this.history.record({
      type,
      name: sale.customer?.name ?? sale.folio,
      sale: { id: sale.id, folio: sale.folio },
      detail:
        `${this.money(payment.amount)} (${PAYMENT_METHODS[payment.paymentMethod]}). ` +
        `Saldo: ${this.money(balance(sale))}`,
      changes: [],
    });
  }

  private dayText(day: string): string {
    return formatDate(day, 'd MMM y', this.locale);
  }

  private money(amount: number): string {
    return formatCurrency(amount, this.locale, '$', 'MXN');
  }
}
