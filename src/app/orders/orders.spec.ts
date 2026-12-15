import { TestBed } from '@angular/core/testing';
import { CashService } from '../cash/cash.service';
import { dayTotals, orderMovements } from '../cash/cash-cut';
import { CustomersService } from '../customers/customers.service';
import { open, setStock, TestApi } from '../data/test-api';
import { DiscountsService } from '../discounts/discounts.service';
import { HistoryService } from '../history/history.service';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import { balance } from '../sales/sale';
import { SalesService } from '../sales/sales.service';
import { Today } from '../today.service';
import { momentText, nextReminder, remindersSince, unanswered } from './contact';
import { byDeliveryDate, deliveryStatus, deliveryText, needsReminder } from './delivery';
import {
  amountLeftDeposited,
  isOpen,
  Order,
  orderBalance,
  orderStatus,
  pendingLines,
  pendingTotal,
} from './order';
import { OrderAlerts } from './order-alerts.service';
import { OrderDraft } from './order-draft.service';
import { deliveryReminder, orderMessage } from './order-message';
import { orderTicket } from './order-ticket';
import { OrderInput, OrdersService } from './orders.service';
import { ReservationsService } from './reservations.service';

const today = '2026-12-10';
const now = `${today}T09:00`;
const order = (data: Partial<Order> = {}): Order => ({
  id: 'a',
  folio: 'P-0001',
  date: '2026-12-01T12:00:00.000Z',
  customer: { id: 'c', name: 'Ana' },
  lines: [{ productId: 'p', sku: 'HOG-1', name: 'Taza', price: 20, quantity: 3 }],
  total: 60,
  ...data,
});
const deposit = (amount: number, date = '2026-12-02T12:00:00.000Z') =>
  ({ id: date, date, amount, paymentMethod: 'cash' }) as const;
const sale = { id: 's', folio: 'V-0001' };

describe('order', () => {
  it('tells how it is going', () => {
    const delivered = order({ deposits: [deposit(10)], delivery: { date: '', sale } });
    const canceled = order({ readyAt: 'x', cancellation: { date: '', refunded: false } });
    expect([order(), order({ readyAt: 'x' }), delivered, canceled].map(orderStatus)).toEqual([
      'pending',
      'ready',
      'delivered',
      'canceled',
    ]);
    expect(orderBalance(order({ deposits: [deposit(10.1), deposit(20.2)] }))).toBe(29.7);
    expect([orderBalance(delivered), orderBalance(canceled)]).toEqual([0, 0]);
  });

  it('tells how close its delivery is', () => {
    const status = (deliveryDate?: string) => deliveryStatus(order({ deliveryDate }), now);
    expect(status()).toBeUndefined();
    expect([status('2026-12-09'), status(today), status('2026-12-30')]).toEqual([
      'overdue',
      'today',
      'later',
    ]);
    const delivered = order({ deliveryDate: '2026-12-09', delivery: { date: '', sale } });
    expect(deliveryStatus(delivered, now)).toBeUndefined();
    const text = (deliveryDate: string, deliveryTime?: string) =>
      deliveryText({ deliveryDate, deliveryTime }, now, 'en-US');
    expect(text('2026-12-08')).toBe('Debió entregarse hace 2 días');
    expect(text('2026-12-11')).toBe('Se entrega mañana');
    expect(text('2026-12-11', '17:00')).toBe('Se entrega mañana a las 5:00 PM');
    expect(text(today, '13:30')).toBe('Se entrega hoy a la 1:30 PM');
    expect(text(today, '08:59')).toBe('Debió entregarse hoy a las 8:59 AM');
    const orders = [order({ id: 'none' }), order({ id: 'late', deliveryDate: '2026-12-01' })];
    orders.push(order({ id: 'noon', deliveryDate: '2026-12-01', deliveryTime: '12:00' }));
    expect(orders.sort(byDeliveryDate).map((o) => o.id)).toEqual(['noon', 'late', 'none']);
    const at = (deliveryTime: string) =>
      deliveryStatus(order({ deliveryDate: today, deliveryTime }), now);
    expect([at('08:59'), at('09:00')]).toEqual(['overdue', 'today']);
  });

  it('counts its deposits until it is delivered, and when they are given back', () => {
    const deposits = [deposit(25)];
    const date = '2026-12-05T12:00:00.000Z';
    expect(orderMovements(order({ deposits }))).toMatchObject([{ type: 'payments', amount: 25 }]);
    expect(orderMovements(order({ deposits, delivery: { date, sale } }))).toEqual([]);
    const kept = order({ deposits, cancellation: { date, refunded: false } });
    expect(orderMovements(kept).length).toBe(1);
    const refunded = order({ deposits, cancellation: { date, refunded: true } });
    expect(dayTotals('2026-12-02', [], [], [refunded]).payments.cash).toBe(25);
    expect(dayTotals('2026-12-05', [], [], [refunded]).refunds.cash).toBe(25);
  });

  it('is confirmed to the customer, who is told when it is ready', () => {
    const data = { deposits: [deposit(20)], deliveryDate: '2026-12-15' };
    const text = orderMessage(order(data), 'en-US');
    expect(text).toContain('• 3 × Taza: $60.00\nTotal: $60.00\nAnticipo: $20.00\n');
    expect(text).toContain('Falta por pagar: $40.00\nEntrega: 15 de');
    expect(orderMessage(order({ ...data, readyAt: 'x' }), 'en-US')).toContain(
      'tu pedido P-0001 ya está listo. Falta por pagar $40.00. ¡Gracias!',
    );
    expect(orderMessage(order(), 'en-US')).not.toContain('Anticipo');
  });

  it('its customer is to be contacted 24 hours before, until they are', () => {
    const needs = (data: Partial<Order>) => needsReminder(order(data), now);
    expect(
      [undefined, '2026-12-09', today, '2026-12-11', '2026-12-12'].map((deliveryDate) =>
        needs({ deliveryDate }),
      ),
    ).toEqual([false, false, true, true, false]);
    const tomorrow = { deliveryDate: '2026-12-11' };
    expect(needs({ ...tomorrow, contactedFor: '2026-12-11' })).toBe(false);
    // It was put off after contacting them.
    expect(needs({ ...tomorrow, contactedFor: '2026-12-08' })).toBe(true);
    expect(needs({ ...tomorrow, delivery: { date: '', sale } })).toBe(false);
    expect(needs({ ...tomorrow, cancellation: { date: '', refunded: false } })).toBe(false);
    expect(needs({ deliveryDate: today, date: new Date(`${today}T08:00`).toISOString() })).toBe(
      false,
    );
    const at = (deliveryDate: string, deliveryTime: string) =>
      needs({ deliveryDate, deliveryTime });
    expect([at('2026-12-11', '09:00'), at('2026-12-11', '09:01')]).toEqual([true, false]);
    expect([at(today, '09:00'), at(today, '08:59')]).toEqual([true, false]);
    const data = order({ ...tomorrow, deposits: [deposit(20)] });
    expect(deliveryReminder(data, 'en-US', now)).toContain(
      'recordarte que mañana, 11 de December, se entrega tu pedido P-0001. Falta por pagar $40.00.',
    );
    expect(deliveryReminder(data, 'en-US', '2026-12-11T09:00')).toContain('que hoy, 11');
    expect(deliveryReminder({ ...data, deliveryTime: '17:00' }, 'en-US', now)).toContain(
      '11 de December, a las 5:00 PM, se entrega',
    );
  });

  it('has a receipt', () => {
    const { rows, columns } = orderTicket(
      order({ deposits: [deposit(20)], deliveryDate: '2026-12-15', notes: 'Azul\ncon moño' }),
      'en-US',
    );
    const text = rows.map((r) => r.text).join('\n');
    expect(text).toMatch(/Anticipo +\$20\.00\nFalta por pagar +\$40\.00/);
    expect(text).toMatch(/Fecha de entrega +15 Dec 2026/);
    expect(rows.every((r) => r.text.length <= columns)).toBe(true);
  });
});

describe('OrdersService', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  async function prepare() {
    const inventory = TestBed.inject(InventoryService);
    const orders = TestBed.inject(OrdersService);
    const customer = await TestBed.inject(CustomersService).add({
      name: 'Ana',
      phone: '',
      email: '',
      address: '',
    });
    const data = { category: 'Hogar', description: '', cost: 10, minStock: 0 };
    const cup = await inventory.add({ ...data, name: 'Taza', price: 20, stock: 2 });
    const plate = await inventory.add({ ...data, name: 'Plato', price: 5.5, stock: 0 });
    const input: OrderInput = {
      customerId: customer.id,
      lines: [
        { productId: cup.id, quantity: 3 },
        { productId: plate.id, quantity: 2 },
      ],
      total: 71,
      deliveryDate: '2026-12-20',
      notes: ' Azul ',
    };
    return { inventory, orders, customer, cup, plate, input };
  }
  const types = () =>
    TestBed.inject(HistoryService)
      .entries()
      .map((e) => e.type);

  it('records an order without touching the inventory, even if there is not enough', async () => {
    const { inventory, orders, cup, plate, input } = await prepare();
    const recorded = await orders.record(input, { amount: 30, paymentMethod: 'card' });
    expect(recorded).toMatchObject({
      folio: 'P-0001',
      customer: { name: 'Ana' },
      total: 71,
      deliveryDate: '2026-12-20',
      notes: 'Azul',
    });
    expect(orderBalance(recorded)).toBe(41);
    expect([inventory.get(cup.id)?.stock, inventory.get(plate.id)?.stock]).toEqual([2, 0]);
    expect(orders.missing(recorded)).toMatchObject([
      { name: 'Taza', quantity: 1, removed: false },
      { name: 'Plato', quantity: 2, removed: false },
    ]);
    expect(TestBed.inject(CashService).days()[0].totals.payments.card).toBe(30);
    expect(types().slice(-2)).toEqual(['order', 'deposit']);
    expect((await orders.record({ ...input, notes: ' ' })).folio).toBe('P-0002');
    expect(api.data.orders[1]).not.toHaveProperty('notes');
    await open(api);
    expect(TestBed.inject(OrdersService).get(recorded.id)?.deposits?.length).toBe(1);
  });

  it('rejects invalid orders without changing anything', async () => {
    const { orders, cup, input } = await prepare();
    const line = (quantity: number) => ({ lines: [{ productId: cup.id, quantity }], total: 20 });
    for (const change of [
      { customerId: 'x' },
      { lines: [] },
      line(0),
      line(1.5),
      line(NaN),
      { total: 70 },
      { deliveryDate: 'x' },
      { discountId: 'x' },
      { lines: [{ productId: 'x', quantity: 1 }] },
    ]) {
      await expect(orders.record({ ...input, ...change })).rejects.toThrow();
    }
    for (const amount of [0, -1, NaN, 71.01]) {
      await expect(orders.record(input, { amount, paymentMethod: 'cash' })).rejects.toThrow();
    }
    expect(api.data.orders).toEqual([]);
  });

  it('keeps the agreed prices when it is changed', async () => {
    const { inventory, orders, cup, plate, input } = await prepare();
    const { id } = await orders.record(input, { amount: 30, paymentMethod: 'cash' });
    await inventory.update(cup.id, { ...cup, price: 100 });
    await inventory.update(plate.id, { ...plate, price: 6 });
    const only = (productId: string, quantity: number, total: number) =>
      orders.update(id, { ...input, lines: [{ productId, quantity }], total });
    await only(cup.id, 2, 40);
    expect(orders.get(id)).toMatchObject({ total: 40, lines: [{ price: 20, quantity: 2 }] });
    // Less than what was already paid.
    await expect(only(cup.id, 1, 20)).rejects.toThrow();
    // What was taken off is added again at its current price.
    const lines = [...input.lines.slice(0, 1), { productId: plate.id, quantity: 1 }];
    await orders.update(id, { ...input, lines, total: 66, deliveryDate: undefined });
    expect(orders.get(id)).toMatchObject({ total: 66, deposits: [{ amount: 30 }] });
    expect(orders.get(id)).not.toHaveProperty('deliveryDate');
    const revision = api.revision;
    await orders.update(id, { ...input, lines, total: 66, deliveryDate: undefined });
    expect(api.revision).toBe(revision);
  });

  it('keeps its discount when it is changed', async () => {
    const { orders, cup, input } = await prepare();
    const discounts = TestBed.inject(DiscountsService);
    const { id: discountId } = await discounts.add({
      name: 'Navidad',
      type: 'percentage',
      value: 10,
      scope: 'sale',
      category: '',
      products: [],
      minPurchase: 0,
      from: '',
      to: '',
      active: true,
    });
    const lines = (quantity: number) => [{ productId: cup.id, quantity }];
    const { id } = await orders.record({ ...input, lines: lines(2), discountId, total: 36 });
    await discounts.setActive(discountId, false);
    const draft = TestBed.inject(OrderDraft);
    draft.load(orders.get(id)!);
    draft.update(cup.id, 3);
    expect([draft.subtotal(), draft.total()]).toEqual([60, 54]);
    await orders.update(id, { ...input, lines: lines(3), discountId, total: 54 });
    expect(orders.get(id)?.discount?.amount).toBe(6);
    await expect(
      orders.record({ ...input, lines: lines(2), discountId, total: 36 }),
    ).rejects.toThrow();
  });

  it('becomes a sale when it is delivered', async () => {
    const { inventory, orders, cup, plate, input } = await prepare();
    const sales = TestBed.inject(SalesService);
    const { id } = await orders.record(input);
    await expect(orders.deliver(id, { paymentMethod: 'cash' })).rejects.toThrow();
    expect(isOpen(orders.get(id)!)).toBe(true);
    expect(sales.sales()).toEqual([]);

    await inventory.update(cup.id, { ...cup, price: 100, cost: 12 });
    await setStock(cup.id, 5);
    await setStock(plate.id, 2);
    const delivered = await orders.deliver(id, { paymentMethod: 'card' });
    expect(delivered).toMatchObject({
      folio: 'V-0001',
      customer: { name: 'Ana' },
      total: 71,
      paymentMethod: 'card',
      order: { id, folio: 'P-0001' },
      lines: [{ price: 20, cost: 12 }, { price: 5.5 }],
    });
    expect(delivered).not.toHaveProperty('payments');
    expect(orders.get(id)?.delivery?.sale).toEqual({ id: delivered.id, folio: 'V-0001' });
    expect([inventory.get(cup.id)?.stock, inventory.get(plate.id)?.stock]).toEqual([2, 0]);
    expect(types().at(-1)).toBe('orderDelivered');

    await expect(orders.deliver(id, { paymentMethod: 'card' })).rejects.toThrow();
    await expect(orders.cancel(id, true)).rejects.toThrow();
    await expect(orders.update(id, input)).rejects.toThrow();
    expect(sales.sales().length).toBe(1);
  });

  it('its deposits count only once in the cash cut', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-10T10:00') });
    const { orders, cup, input } = await prepare();
    const cash = TestBed.inject(CashService);
    const lines = [{ productId: cup.id, quantity: 2 }];
    const data = { ...input, lines, total: 40 };
    const { id } = await orders.record(data, { amount: 15, paymentMethod: 'cash' });
    const other = await orders.record({ ...data, customerId: input.customerId });
    vi.setSystemTime(new Date('2026-12-11T10:00'));
    await cash.closeDays();
    const delivered = await orders.deliver(id, { paymentMethod: 'transfer' });
    expect(balance(delivered)).toBe(0);
    expect(delivered.payments).toMatchObject([
      { amount: 15, paymentMethod: 'cash' },
      { amount: 25, paymentMethod: 'transfer' },
    ]);
    expect(cash.get('2026-12-10')?.totals.payments.cash).toBe(15);
    // What was paid on delivery is part of the sale.
    expect(cash.get('2026-12-11')?.totals.sales).toEqual({ cash: 0, card: 0, transfer: 25 });
    expect(cash.get('2026-12-11')?.totals.payments).toEqual({ cash: 0, card: 0, transfer: 0 });

    await setStock(cup.id, 2);
    await orders.recordDeposit(other.id, { amount: 10, paymentMethod: 'card' });
    const pending = await orders.deliver(other.id, { paymentMethod: 'pending' });
    expect([pending.paymentMethod, balance(pending)]).toEqual(['pending', 30]);
    vi.useRealTimers();
  });

  it('on delivery, what is due can be paid with several methods, or a part of it', async () => {
    const { orders, cup, input } = await prepare();
    const lines = [{ productId: cup.id, quantity: 1 }];
    const data = { ...input, lines, total: 20 };
    const first = await orders.record(data, { amount: 5, paymentMethod: 'cash' });
    const combined = await orders.deliver(first.id, {
      paymentMethod: 'pending',
      paidNow: [
        { amount: 10, paymentMethod: 'cash' },
        { amount: 5, paymentMethod: 'card' },
      ],
    });
    expect(balance(combined)).toBe(0);
    expect(combined.payments?.map((p) => [p.amount, p.paymentMethod, !!p.onSale])).toEqual([
      [5, 'cash', false],
      [10, 'cash', true],
      [5, 'card', true],
    ]);

    const second = await orders.record(data);
    // More than what is due.
    await expect(
      orders.deliver(second.id, {
        paymentMethod: 'pending',
        paidNow: [{ amount: 21, paymentMethod: 'cash' }],
      }),
    ).rejects.toThrow();
    const part = await orders.deliver(second.id, {
      paymentMethod: 'pending',
      paidNow: [{ amount: 8, paymentMethod: 'transfer' }],
    });
    expect([part.paymentMethod, balance(part)]).toEqual(['pending', 12]);
  });

  it('can be canceled, giving back its deposits or not', async () => {
    const { orders, input } = await prepare();
    const cash = TestBed.inject(CashService);
    const first = await orders.record(input, { amount: 10, paymentMethod: 'cash' });
    const second = await orders.record(input, { amount: 5, paymentMethod: 'cash' });
    const third = await orders.record(input);
    await orders.cancel(first.id, true);
    await orders.cancel(second.id, false);
    await orders.cancel(third.id, true);
    expect(cash.days()[0].totals.refunds.cash).toBe(10);
    expect(orders.get(third.id)?.cancellation?.refunded).toBe(false);
    await expect(
      orders.recordDeposit(first.id, { amount: 1, paymentMethod: 'cash' }),
    ).rejects.toThrow();
  });

  it('can be handed over in parts, each one a sale, until nothing is left', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-10T10:00') });
    const { inventory, orders, cup, plate, input } = await prepare();
    const sales = TestBed.inject(SalesService);
    const reservations = TestBed.inject(ReservationsService);
    const { id } = await orders.record(input, { amount: 50, paymentMethod: 'cash' });
    await orders.setReady(id, true);
    await setStock(plate.id, 2);

    // 2 cups now; the rest, another day.
    const lines = [
      { productId: cup.id, quantity: 2 },
      { productId: plate.id, quantity: 0 },
    ];
    const quote = orders.deliveryQuote(orders.get(id)!, lines);
    expect([quote.total, quote.due, quote.rest]).toEqual([40, 0, false]);
    const first = await orders.deliver(id, {
      paymentMethod: 'card',
      lines,
      deliveryDate: '2026-12-22',
      deliveryTime: '17:00',
    });
    expect(first).toMatchObject({
      total: 40,
      lines: [{ name: 'Taza', quantity: 2 }],
      payments: [{ amount: 40, paymentMethod: 'cash' }],
      order: { id, folio: 'P-0001' },
    });
    expect(balance(first)).toBe(0);
    let order = orders.get(id)!;
    expect(orderStatus(order)).toBe('partial');
    expect(isOpen(order)).toBe(true);
    expect(order).toMatchObject({ deliveryDate: '2026-12-22', deliveryTime: '17:00' });
    expect(order).not.toHaveProperty('readyAt');
    expect(pendingLines(order).map((l) => [l.name, l.quantity])).toEqual([
      ['Taza', 1],
      ['Plato', 2],
    ]);
    expect([pendingTotal(order), amountLeftDeposited(order), orderBalance(order)]).toEqual([
      31, 10, 21,
    ]);
    expect([inventory.get(cup.id)?.stock, reservations.wanted().get(cup.id)]).toEqual([0, 1]);
    expect(types().at(-1)).toBe('orderPartlyDelivered');
    expect(TestBed.inject(HistoryService).entries().at(-1)?.detail).toBe(
      'Entregado: Taza (2). Falta: Taza (1), Plato (2)',
    );
    // The deposit counts once: 40 in the sale and 10 still in the order.
    expect(TestBed.inject(CashService).days().at(-1)?.totals.payments.cash).toBe(50);
    await expect(orders.removeDeposit(id, order.deposits![0].id)).rejects.toThrow();

    // What there is of the rest; cups ran out.
    await expect(orders.deliver(id, { paymentMethod: 'cash' })).rejects.toThrow();
    await setStock(cup.id, 1);
    const last = await orders.deliver(id, { paymentMethod: 'transfer' });
    expect(last).toMatchObject({
      total: 31,
      payments: [
        { amount: 10, paymentMethod: 'cash' },
        { amount: 21, paymentMethod: 'transfer' },
      ],
    });
    order = orders.get(id)!;
    expect(orderStatus(order)).toBe('delivered');
    expect(order.delivery?.sale.folio).toBe(last.folio);
    expect(order.deliveries?.map((d) => [d.sale.folio, d.amount, d.deposit])).toEqual([
      [first.folio, 40, 40],
      [last.folio, 31, 10],
    ]);
    expect(pendingLines(order)).toEqual([]);
    expect(sales.sales().map((s) => s.total)).toEqual([40, 31]);
    // The deposit came in as a payment; what was paid on delivery, with the sale.
    const totals = TestBed.inject(CashService).days().at(-1)?.totals;
    expect(totals?.payments).toEqual({ cash: 50, card: 0, transfer: 0 });
    expect(totals?.sales).toEqual({ cash: 0, card: 0, transfer: 21 });
    vi.useRealTimers();
  });

  it('sells and hands over a part now, leaving the rest as an order', async () => {
    const { inventory, orders, cup, customer } = await prepare();
    const sales = TestBed.inject(SalesService);
    const sold = {
      customerId: customer.id,
      lines: [{ productId: cup.id, quantity: 3 }],
      total: 60,
    };
    const handed = [{ productId: cup.id, quantity: 2 }];

    // Paid in full: the 2 cups are a sale, and what was paid for the third, its deposit.
    const first = await orders.sellInPart({ ...sold, handed, paymentMethod: 'cash' });
    expect(first.sale).toMatchObject({
      total: 40,
      paymentMethod: 'cash',
      lines: [{ quantity: 2 }],
    });
    expect(first.sale.order?.folio).toBe(first.order.folio);
    expect(pendingLines(first.order).map((l) => l.quantity)).toEqual([1]);
    expect([amountLeftDeposited(first.order), orderBalance(first.order)]).toEqual([20, 0]);
    expect(orderStatus(first.order)).toBe('partial');
    expect(inventory.get(cup.id)?.stock).toBe(0);
    let totals = TestBed.inject(CashService).days().at(-1)?.totals;
    expect([totals?.sales.cash, totals?.payments.cash]).toEqual([40, 20]);

    // A part paid now: it goes first to what is handed over. The cup of the first order is put aside.
    await setStock(cup.id, 5);
    const second = await orders.sellInPart({
      ...sold,
      handed,
      paymentMethod: 'pending',
      paidNow: [
        { amount: 25, paymentMethod: 'card' },
        { amount: 5, paymentMethod: 'cash' },
      ],
      dueDate: '2026-12-31',
    });
    expect(second.sale.payments?.map((p) => [p.amount, p.paymentMethod])).toEqual([
      [25, 'card'],
      [5, 'cash'],
    ]);
    expect([balance(second.sale), second.sale.dueDate]).toEqual([10, '2026-12-31']);
    expect([amountLeftDeposited(second.order), orderBalance(second.order)]).toEqual([0, 20]);
    // Paid only up to what is handed over, the rest of the payment is a deposit.
    const third = await orders.sellInPart({
      ...sold,
      handed: [{ productId: cup.id, quantity: 1 }],
      paymentMethod: 'pending',
      paidNow: [{ amount: 48, paymentMethod: 'transfer' }],
    });
    expect([balance(third.sale), amountLeftDeposited(third.order)]).toEqual([0, 28]);
    expect(orderBalance(third.order)).toBe(12);
    totals = TestBed.inject(CashService).days().at(-1)?.totals;
    expect(totals?.sales).toEqual({ cash: 45, card: 25, transfer: 20 });
    expect(totals?.payments).toEqual({ cash: 20, card: 0, transfer: 28 });

    const count = [sales.sales().length, orders.orders().length];
    // All of it handed over, more than there is, nothing paid in full, or more paid than the total.
    for (const wrong of [
      { ...sold, lines: handed, total: 40, handed, paymentMethod: 'cash' as const },
      { ...sold, handed: [{ productId: cup.id, quantity: 9 }], paymentMethod: 'cash' as const },
      {
        ...sold,
        handed,
        paymentMethod: 'pending' as const,
        paidNow: [{ amount: 61, paymentMethod: 'cash' as const }],
      },
      { ...sold, customerId: 'x', handed, paymentMethod: 'cash' as const },
    ]) {
      await expect(orders.sellInPart(wrong)).rejects.toThrow();
    }
    expect([sales.sales().length, orders.orders().length]).toEqual(count);
  });

  it('keeps the discount of each product in the order and the sales of its deliveries', async () => {
    const { orders, cup, customer } = await prepare();
    const { sale, order } = await orders.sellInPart({
      customerId: customer.id,
      lines: [{ productId: cup.id, quantity: 3, discount: 5 }],
      total: 45,
      handed: [{ productId: cup.id, quantity: 2 }],
      paymentMethod: 'cash',
    });
    expect([sale.total, sale.lines[0].discount, order.lines[0].discount]).toEqual([30, 5, 5]);
    expect([amountLeftDeposited(order), orderBalance(order)]).toEqual([15, 0]);
  });

  it('shares its discount among the sales of its deliveries', async () => {
    const { orders, cup, input } = await prepare();
    const { id: discountId } = await TestBed.inject(DiscountsService).add({
      name: 'Navidad',
      type: 'percentage',
      value: 10,
      scope: 'sale',
      category: '',
      products: [],
      minPurchase: 0,
      from: '',
      to: '',
      active: true,
    });
    const { id } = await orders.record({
      ...input,
      lines: [{ productId: cup.id, quantity: 3 }],
      discountId,
      total: 54,
    });
    await setStock(cup.id, 3);
    const one = [{ productId: cup.id, quantity: 1 }];
    const first = await orders.deliver(id, { paymentMethod: 'cash', lines: one });
    expect([first.total, first.discount?.amount]).toEqual([18, 2]);
    const last = await orders.deliver(id, { paymentMethod: 'cash' });
    expect([last.total, last.discount?.amount]).toEqual([36, 4]);
  });

  it('only hands over what is left and there is, and keeps what was handed over', async () => {
    const { orders, cup, plate, input } = await prepare();
    const { id } = await orders.record(input, { amount: 10, paymentMethod: 'cash' });
    const part = (quantity: number, productId = cup.id) => ({
      paymentMethod: 'cash' as const,
      lines: [{ productId, quantity }],
    });
    for (const wrong of [
      part(3), // Only 2 in stock.
      part(0),
      part(1.5),
      part(-1),
      part(1, 'x'),
      part(1, plate.id), // None in stock.
      { ...part(1), deliveryDate: 'x' },
      { ...part(1), deliveryDate: '2026-12-20', deliveryTime: '25:00' },
    ]) {
      await expect(orders.deliver(id, wrong)).rejects.toThrow();
    }
    expect(orders.get(id)).not.toHaveProperty('deliveries');

    await orders.deliver(id, part(2));
    // Without a date for the rest, it has none.
    expect(orders.get(id)).not.toHaveProperty('deliveryDate');
    const change = (cups: number, plates: number, total: number) =>
      orders.update(id, {
        ...input,
        lines: [
          { productId: cup.id, quantity: cups },
          { productId: plate.id, quantity: plates },
        ],
        total,
      });
    await expect(change(1, 2, 31)).rejects.toThrow();
    await expect(change(2, 0, 40)).rejects.toThrow();
    await change(2, 2, 51);
    expect(orders.get(id)?.deliveries?.length).toBe(1);
    expect(pendingLines(orders.get(id)!).map((l) => l.name)).toEqual(['Plato']);

    const draft = TestBed.inject(OrderDraft);
    draft.load(orders.get(id)!);
    draft.update(cup.id, 1);
    expect(draft.valid()).toBe(false);

    await orders.cancel(id, true);
    expect(orders.get(id)?.cancellation?.refunded).toBe(false);
    expect(orderStatus(orders.get(id)!)).toBe('canceled');
  });

  it('can be marked as ready, and its deposits removed', async () => {
    const { orders, input } = await prepare();
    const { id } = await orders.record(input, { amount: 10, paymentMethod: 'cash' });
    await orders.setReady(id, true);
    await orders.setReady(id, true);
    expect(orderStatus(orders.get(id)!)).toBe('ready');
    await orders.setReady(id, false);
    expect(orderStatus(orders.get(id)!)).toBe('pending');
    await orders.removeDeposit(id, orders.get(id)!.deposits![0].id);
    await orders.removeDeposit(id, 'x');
    expect(orderBalance(orders.get(id)!)).toBe(71);
    expect(types().slice(-3)).toEqual(['orderReady', 'orderNotReady', 'depositRemoved']);
  });

  it('the draft points out what is missing', async () => {
    const { inventory, orders, cup, plate, input } = await prepare();
    const draft = TestBed.inject(OrderDraft);
    draft.add(plate.id);
    draft.add(plate.id);
    expect([draft.valid(), draft.total()]).toEqual([true, 11]);
    draft.deposit.set(12);
    expect(draft.depositError()).not.toBe('');
    draft.update(plate.id, NaN);
    expect([draft.valid(), draft.total()]).toEqual([false, 0]);

    const recorded = await orders.record(input, { amount: 30, paymentMethod: 'cash' });
    await inventory.remove(plate.id);
    draft.load(recorded);
    expect(draft.valid()).toBe(false);
    draft.remove(plate.id);
    expect([draft.valid(), draft.total(), draft.excess()]).toEqual([true, 60, 0]);
    draft.update(cup.id, 1);
    expect(draft.excess()).toBe(30);
  });

  it('warns about what is late or for today', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${today}T09:00`) });
    api.data.orders = ['2026-12-01', today, '2026-12-11'].map((deliveryDate, i) =>
      order({ id: String(i), deliveryDate }),
    );
    api.data.orders[2].deliveryTime = '09:00';
    await open(api);
    const alerts = TestBed.inject(OrderAlerts);
    expect(alerts.count()).toBe(3);
    expect(alerts.text()).toBe('1 pedido atrasado, 1 para hoy y 2 clientes por contactar');
    expect(alerts.alerts().map((a) => a.text)).toEqual([
      '1 pedido atrasado y 1 para hoy',
      'Ana (hoy) y Ana (mañana a las 9:00 AM)',
    ]);

    const orders = TestBed.inject(OrdersService);
    // Only what comes up later is announced.
    const notifications = TestBed.inject(NotificationsService);
    alerts.announce();
    expect(notifications.current()).toBe('');
    vi.setSystemTime(new Date('2026-12-11T09:01'));
    TestBed.inject(Today).refresh();
    alerts.announce();
    expect(notifications.current()).toBe('Tienes pedidos por entregar. Revisa la campana.');
    vi.setSystemTime(new Date(`${today}T09:00`));
    TestBed.inject(Today).refresh();
    await orders.recordContact('2', { result: 'contacted' });
    await expect(orders.recordContact('2', { result: 'contacted' })).rejects.toThrow();
    expect([alerts.count(), alerts.toContact().length]).toEqual([2, 1]);
    expect(types().filter((t) => t === 'orderContacted').length).toBe(1);
    await orders.undoContact('2');
    expect(orders.get('2')).not.toHaveProperty('contactAttempts');
    expect(alerts.toContact().length).toBe(2);
    vi.useRealTimers();
  });

  it('reminds again and again about who did not answer, until they are contacted', async () => {
    const at = (time: string) => {
      vi.setSystemTime(new Date(`${today}T${time}`));
      TestBed.inject(Today).refresh();
      alerts.announce();
    };
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${today}T09:00:40`) });
    api.data.orders = [order({ deliveryDate: today, deliveryTime: '18:00' })];
    await open(api);
    const alerts = TestBed.inject(OrderAlerts);
    const orders = TestBed.inject(OrdersService);
    const notifications = TestBed.inject(NotificationsService);
    const reminders = () =>
      notifications.recent().filter((n) => n.message === 'Vuelve a contactar a Ana (P-0001).');
    alerts.announce();
    for (const remindEvery of [undefined, 0, 7]) {
      await expect(
        orders.recordContact('a', { result: 'noAnswer', remindEvery }),
      ).rejects.toThrow();
    }
    await orders.recordContact('a', { result: 'noAnswer', note: ' Buzón ', remindEvery: 60 });
    expect(orders.get('a')?.contactAttempts).toEqual([
      {
        date: new Date(`${today}T09:00:40`).toISOString(),
        result: 'noAnswer',
        deliveryDate: today,
        note: 'Buzón',
        remindEvery: 60,
      },
    ]);
    expect(types().at(-1)).toBe('orderNoAnswer');
    expect(TestBed.inject(HistoryService).entries().at(-1)?.detail).toContain('Nota: Buzón');

    // Until then it is only in the list.
    at('09:59');
    expect([alerts.toContact().length, alerts.notContacted().length]).toEqual([0, 1]);
    expect(reminders().length).toBe(0);
    at('10:00');
    expect(alerts.toContact().length).toBe(1);
    expect(alerts.alerts().at(-1)?.text).toBe('Ana (hoy a las 6:00 PM, no contestó)');
    expect(reminders().length).toBe(1);
    at('10:30');
    expect(reminders().length).toBe(1);
    at('11:00');
    expect(reminders().length).toBe(2);

    // Changing something else keeps the attempts; another attempt starts over.
    await orders.update('a', {
      customerId: 'c',
      lines: [{ productId: 'p', quantity: 3 }],
      total: 60,
      deliveryDate: today,
      deliveryTime: '18:00',
      notes: 'Azul',
    });
    expect(orders.get('a')?.contactAttempts?.length).toBe(1);
    await orders.recordContact('a', { result: 'noAnswer', remindEvery: 15 });
    expect(alerts.toContact().length).toBe(0);
    at('11:15');
    expect(reminders().length).toBe(3);

    await orders.recordContact('a', { result: 'contacted', note: 'Pasa a las 5' });
    at('12:00');
    expect([alerts.notContacted().length, reminders().length]).toEqual([0, 3]);
    expect(orders.get('a')?.contactAttempts?.length).toBe(3);
    await orders.undoContact('a');
    expect(orders.get('a')?.contactAttempts?.length).toBe(2);
    at('18:01');
    expect(alerts.toContact().length).toBe(0);
    vi.useRealTimers();
  });

  it('what did not work for a delivery date does not count for another', () => {
    const attempt = {
      date: new Date(`${today}T08:00`).toISOString(),
      result: 'noAnswer',
      deliveryDate: today,
      remindEvery: 60,
    } as const;
    const data = { deliveryDate: today, contactAttempts: [attempt] };
    expect(unanswered(order(data))).toEqual(attempt);
    expect(unanswered(order({ ...data, deliveryDate: '2026-12-11' }))).toBeUndefined();
    expect([remindersSince(attempt, `${today}T08:59`), remindersSince(attempt, now)]).toEqual([
      0, 1,
    ]);
    expect(nextReminder(attempt, now)).toBe(`${today}T10:00`);
    expect(momentText(nextReminder(attempt, now), now, 'en-US')).toBe('10:00 AM');
    expect(momentText('2026-12-11T10:00', now, 'en-US')).toBe('11 Dec, 10:00 AM');
  });
});
