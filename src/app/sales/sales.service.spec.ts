import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../data/test-api';
import { CustomersService } from '../customers/customers.service';
import { DiscountsService } from '../discounts/discounts.service';
import { HistoryService } from '../history/history.service';
import { InventoryService } from '../inventory/inventory.service';
import { movementsOf } from '../cash/cash-cut';
import { CartService } from './cart.service';
import { saleTicket } from './sale-ticket';
import {
  amount,
  unitPrice,
  amountPaid,
  balance,
  canReturn,
  netSale,
  paymentText,
  returnableQuantity,
  suggestedRefund,
} from './sale';
import { SalesService } from './sales.service';

const data = {
  name: 'Taza',
  category: 'Hogar',
  description: '',
  cost: 10,
  price: 19.9,
  stock: 5,
  minStock: 0,
};

describe('SalesService', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  async function prepare() {
    const inventory = TestBed.inject(InventoryService);
    const sales = TestBed.inject(SalesService);
    const { id } = await inventory.add(data);
    const sell = (quantity: number, received?: number) =>
      sales.record({
        lines: [{ productId: id, quantity }],
        paymentMethod: 'cash',
        received,
      });
    return { inventory, sales, id, sell };
  }

  it('records the sale, reduces the stock and keeps it on reload', async () => {
    const { inventory, id, sell } = await prepare();
    const sale = await sell(3, 100);
    expect(sale).toMatchObject({ folio: 'V-0001', total: 59.7, received: 100 });
    expect(inventory.get(id)?.stock).toBe(2);
    expect((await sell(1)).folio).toBe('V-0002');
    await open(api);
    expect(TestBed.inject(SalesService).get(sale.id)?.lines[0].name).toBe('Taza');
    expect(TestBed.inject(InventoryService).get(id)?.stock).toBe(1);
  });

  it('does not sell more than the stock, invalid quantities or with incomplete payments', async () => {
    const { inventory, sales, id, sell } = await prepare();
    for (const quantity of [6, 0, -1, 1.5, NaN]) await expect(sell(quantity)).rejects.toThrow();
    await expect(sell(1, 19)).rejects.toThrow();
    await expect(sales.record({ lines: [], paymentMethod: 'card' })).rejects.toThrow();
    expect(sales.sales()).toEqual([]);
    expect(api.data.sales).toEqual([]);
    expect(inventory.get(id)?.stock).toBe(5);
  });

  it('canceling returns the stock only once', async () => {
    const { inventory, sales, id, sell } = await prepare();
    const sale = await sell(5);
    await sales.cancel(sale.id);
    await sales.cancel(sale.id);
    expect(sales.get(sale.id)?.canceledAt).toBeDefined();
    expect(inventory.get(id)?.stock).toBe(5);
    const entries = TestBed.inject(HistoryService).entries().slice(1);
    expect(entries.map((m) => [m.type, m.sale?.folio, m.changes])).toEqual([
      ['sale', 'V-0001', [{ field: 'stock', before: 5, after: 0 }]],
      ['cancellation', 'V-0001', [{ field: 'stock', before: 0, after: 5 }]],
    ]);
  });

  it('can be canceled even if the product no longer exists', async () => {
    const { inventory, sales, id, sell } = await prepare();
    const sale = await sell(5);
    await inventory.remove(id);
    await sales.cancel(sale.id);
    expect(sales.get(sale.id)?.canceledAt).toBeDefined();
  });

  it('keeps the customer name even if the customer is later removed', async () => {
    const { sales, id } = await prepare();
    const customers = TestBed.inject(CustomersService);
    const customer = await customers.add({
      name: 'Ana',
      phone: '',
      email: '',
      address: '',
    });
    const cart = TestBed.inject(CartService);
    cart.customerId.set(customer.id);
    expect(cart.customer()?.name).toBe('Ana');
    const input = {
      lines: [{ productId: id, quantity: 1 }],
      paymentMethod: 'card' as const,
      customerId: customer.id,
    };
    const sale = await sales.record(input);
    await customers.remove(customer.id);
    expect(cart.customer()).toBeUndefined();
    expect(sales.get(sale.id)?.customer).toEqual({ id: customer.id, name: 'Ana' });
    await expect(sales.record(input)).rejects.toThrow();
    expect((await sales.record({ ...input, customerId: undefined })).customer).toBeUndefined();
  });

  it('collects a pending sale in parts', async () => {
    const { sales, id } = await prepare();
    const customer = await TestBed.inject(CustomersService).add({
      name: 'Ana',
      phone: '',
      email: '',
      address: '',
    });
    const input = {
      lines: [{ productId: id, quantity: 2 }],
      paymentMethod: 'pending' as const,
    };
    await expect(sales.record(input)).rejects.toThrow();
    const { id: saleId, total } = await sales.record({ ...input, customerId: customer.id });
    const current = () => sales.get(saleId)!;
    expect([total, balance(current()), paymentText(current())]).toEqual([
      39.8,
      39.8,
      'Pendiente de pago',
    ]);

    for (const amount of [0, -1, NaN, 0.004, 39.81]) {
      await expect(sales.recordPayment(saleId, amount, 'cash')).rejects.toThrow();
    }
    await sales.recordPayment(saleId, 10.1, 'cash');
    expect([amountPaid(current()), balance(current())]).toEqual([10.1, 29.7]);
    await sales.recordPayment(saleId, 29.7, 'card');
    expect([balance(current()), paymentText(current())]).toEqual([0, 'Efectivo, Tarjeta']);
    await expect(sales.recordPayment(saleId, 1, 'cash')).rejects.toThrow();

    await sales.removePayment(saleId, current().payments![0].id);
    await open(api);
    const reloaded = TestBed.inject(SalesService);
    expect(balance(reloaded.get(saleId)!)).toBe(10.1);
    await reloaded.cancel(saleId);
    expect(balance(reloaded.get(saleId)!)).toBe(0);
    const payments = TestBed.inject(HistoryService)
      .entries()
      .filter((m) => m.type.startsWith('payment'));
    expect(payments.map((m) => [m.type, m.name])).toEqual([
      ['payment', 'Ana'],
      ['payment', 'Ana'],
      ['paymentRemoved', 'Ana'],
    ]);
  });

  async function preparePending() {
    const prepared = await prepare();
    const { sales, inventory, id } = prepared;
    const other = await inventory.add({ ...data, name: 'Plato', price: 100, cost: 60 });
    const customer = await TestBed.inject(CustomersService).add({
      name: 'Ana',
      phone: '',
      email: '',
      address: '',
    });
    const sell = (discountId?: string) =>
      sales.record({
        lines: [
          { productId: id, quantity: 2 },
          { productId: other.id, quantity: 3 },
        ],
        paymentMethod: 'pending',
        customerId: customer.id,
        discountId,
      });
    return { ...prepared, otherId: other.id, sellPending: sell };
  }

  it('charges with several methods at once, without a customer', async () => {
    const { sales, id } = await prepare();
    // 2 cups: 39.80.
    const sale = await sales.record({
      lines: [{ productId: id, quantity: 2 }],
      paymentMethod: 'pending',
      paidNow: [
        { amount: 20, paymentMethod: 'cash' },
        { amount: 19.8, paymentMethod: 'card' },
      ],
    });
    expect([balance(sale), amountPaid(sale), paymentText(sale)]).toEqual([
      0,
      39.8,
      'Efectivo, Tarjeta',
    ]);
    // Both count as sales in the cash cut, each with its method.
    expect(movementsOf(sale).map((m) => [m.type, m.paymentMethod, m.amount])).toEqual([
      ['sales', 'cash', 20],
      ['sales', 'card', 19.8],
    ]);
    // Paid in full, it leaves nothing in the history besides the sale itself.
    expect(
      TestBed.inject(HistoryService)
        .entries()
        .map((e) => e.type),
    ).not.toContain('payment');
    // Without a customer, none of its payments can be taken off, or it would owe without a name.
    await expect(sales.removePayment(sale.id, sale.payments![0].id)).rejects.toThrow();
    expect(balance(sales.get(sale.id)!)).toBe(0);
  });

  it('pays a part on the spot and leaves the rest pending', async () => {
    const { sales, id } = await prepare();
    const customer = await TestBed.inject(CustomersService).add({
      name: 'Ana',
      phone: '',
      email: '',
      address: '',
    });
    const input = {
      lines: [{ productId: id, quantity: 2 }],
      paymentMethod: 'pending' as const,
      paidNow: [{ amount: 15, paymentMethod: 'transfer' as const }],
      dueDate: '2026-12-31',
    };
    // Something stays owed, so it needs a customer.
    await expect(sales.record(input)).rejects.toThrow();
    const sale = await sales.record({ ...input, customerId: customer.id });
    expect([balance(sale), amountPaid(sale), sale.dueDate]).toEqual([24.8, 15, '2026-12-31']);
    expect(TestBed.inject(HistoryService).entries().at(-1)).toMatchObject({
      type: 'payment',
      detail: '$15.00 (Transferencia). Saldo: $24.80',
    });
  });

  it('does not take payments on the spot that are wrong or more than the total', async () => {
    const { sales, id } = await prepare();
    const lines = [{ productId: id, quantity: 2 }];
    for (const paidNow of [
      [{ amount: 0, paymentMethod: 'cash' as const }],
      [{ amount: -5, paymentMethod: 'cash' as const }],
      [{ amount: NaN, paymentMethod: 'cash' as const }],
      [
        { amount: 30, paymentMethod: 'cash' as const },
        { amount: 10, paymentMethod: 'card' as const },
      ],
    ]) {
      await expect(sales.record({ lines, paymentMethod: 'pending', paidNow })).rejects.toThrow();
    }
    await expect(
      sales.record({
        lines,
        paymentMethod: 'cash',
        paidNow: [{ amount: 1, paymentMethod: 'card' }],
      }),
    ).rejects.toThrow();
    expect(sales.sales()).toEqual([]);
  });

  it('changes the products of a pending sale, at the prices it was sold', async () => {
    const { inventory, sales, id, otherId, sellPending } = await preparePending();
    const sale = await sellPending();
    await inventory.update(id, { ...data, price: 50, stock: 3 }, 'Merma');
    const previousEntries = TestBed.inject(HistoryService).entries().length;

    await sales.updateProducts(sale.id, new Map([[id, 5]]), 99.5);
    expect(sales.get(sale.id)).toMatchObject({ total: 99.5, lines: [{ quantity: 5 }] });
    expect(inventory.get(id)?.stock).toBe(0);
    expect(inventory.get(otherId)?.stock).toBe(5);
    const entries = TestBed.inject(HistoryService).entries().slice(previousEntries);
    expect(entries.map((m) => [m.type, m.productId, m.sale?.folio, m.changes])).toEqual([
      ['saleUpdated', id, 'V-0001', [{ field: 'stock', before: 3, after: 0 }]],
      ['saleUpdated', otherId, 'V-0001', [{ field: 'stock', before: 2, after: 5 }]],
    ]);

    await open(api);
    const reloaded = TestBed.inject(SalesService);
    expect(reloaded.get(sale.id)?.total).toBe(99.5);
    await reloaded.cancel(sale.id);
    expect(TestBed.inject(InventoryService).get(id)?.stock).toBe(5);
  });

  it('does not allow invalid changes, nor changes to sales that are not pending', async () => {
    const { inventory, sales, id, otherId, sell, sellPending } = await preparePending();
    const sale = await sellPending();
    await sales.recordPayment(sale.id, 100, 'cash');
    const before = structuredClone(api.data);
    const attempts: [[string, number][], number][] = [
      [[], 0],
      [[[id, 0]], 0],
      [
        [
          [id, 1.5],
          [otherId, 3],
        ],
        329.85,
      ],
      [
        [
          [id, 6],
          [otherId, 3],
        ],
        419.4,
      ],
      [[[id, 2]], 39.8],
      [
        [
          [id, 1],
          [otherId, 3],
        ],
        339.8,
      ],
    ];
    for (const [quantities, total] of attempts) {
      await expect(sales.updateProducts(sale.id, new Map(quantities), total)).rejects.toThrow();
    }
    expect(api.data).toEqual(before);

    // Down to what was paid: it is settled, and can no longer be changed.
    await sales.updateProducts(sale.id, new Map([[otherId, 1]]), 100);
    expect(balance(sales.get(sale.id)!)).toBe(0);
    await expect(sales.updateProducts(sale.id, new Map([[otherId, 2]]), 200)).rejects.toThrow();
    const paid = await sell(2);
    await expect(sales.updateProducts(paid.id, new Map([[id, 1]]), 19.9)).rejects.toThrow();
    expect(inventory.get(id)?.stock).toBe(3);
  });

  it('can take off a product that no longer exists', async () => {
    const { inventory, sales, id, otherId, sellPending } = await preparePending();
    const sale = await sellPending();
    await inventory.update(id, { ...data, stock: 0 }, 'Merma');
    await inventory.remove(id);
    await expect(
      sales.updateProducts(
        sale.id,
        new Map([
          [id, 3],
          [otherId, 3],
        ]),
        359.7,
      ),
    ).rejects.toThrow();
    await sales.updateProducts(sale.id, new Map([[otherId, 3]]), 300);
    expect(sales.get(sale.id)?.lines.map((l) => l.productId)).toEqual([otherId]);
  });

  it('recalculates the discount of a pending sale', async () => {
    const { sales, id, otherId, sellPending } = await preparePending();
    const discounts = TestBed.inject(DiscountsService);
    const promo = await discounts.add({
      name: 'Promo',
      type: 'percentage',
      value: 10,
      scope: 'sale',
      category: '',
      products: [],
      minPurchase: 200,
      from: '',
      to: '',
      active: true,
    });
    const sale = await sellPending(promo.id);
    const amountWith = (quantities: [string, number][]) =>
      sales.revise(sale, new Map(quantities)).discount?.amount;
    // It was already given, so it stays even if it is no longer current.
    await discounts.setActive(promo.id, false);
    expect(sale.discount?.amount).toBe(33.98);
    expect(
      amountWith([
        [id, 2],
        [otherId, 3],
      ]),
    ).toBe(33.98);
    expect(amountWith([[otherId, 2]])).toBe(20);
    expect(amountWith([[otherId, 1]])).toBeUndefined();
    // Without its data, it keeps the proportion.
    await discounts.remove(promo.id);
    expect(amountWith([[otherId, 1]])).toBe(10);
    await sales.updateProducts(sale.id, new Map([[otherId, 2]]), 180);
    expect(sales.get(sale.id)).toMatchObject({ total: 180, discount: { amount: 20 } });
  });

  it('the cart respects the stock and skips removed products', async () => {
    const { inventory, id, sell } = await prepare();
    const cart = TestBed.inject(CartService);
    for (let i = 0; i < 7; i++) cart.add(inventory.get(id)!);
    expect(cart.quantity(id)).toBe(5);
    expect(cart.total()).toBe(99.5);
    expect(cart.valid()).toBe(true);
    await sell(5);
    expect(cart.valid()).toBe(false);
    await inventory.remove(id);
    expect(cart.lines()).toEqual([]);
  });

  it('the due date can be set, changed and removed while the sale is pending', async () => {
    const { sales, id, sell } = await prepare();
    const customers = TestBed.inject(CustomersService);
    const customer = await customers.add({ name: 'Ana', phone: '', email: '', address: '' });
    const sale = await sales.record({
      lines: [{ productId: id, quantity: 1 }],
      paymentMethod: 'pending',
      customerId: customer.id,
      dueDate: '2026-12-15',
    });
    const dueDate = () => sales.get(sale.id)?.dueDate;
    expect(dueDate()).toBe('2026-12-15');
    await sales.setDueDate(sale.id, '2026-12-20');
    await sales.setDueDate(sale.id, '2026-12-20');
    expect(dueDate()).toBe('2026-12-20');
    await expect(sales.setDueDate(sale.id, '2026-13-40')).rejects.toThrow();
    await sales.setDueDate(sale.id, undefined);
    expect('dueDate' in sales.get(sale.id)!).toBe(false);
    const entries = TestBed.inject(HistoryService).entries();
    expect(entries.filter((e) => e.type === 'dueDate').length).toBe(2);

    const paid = await sell(1);
    await expect(sales.setDueDate(paid.id, '2026-12-20')).rejects.toThrow();
  });

  it('the cart can sell more than there is if the rest is handed over later', async () => {
    const { inventory, id } = await prepare();
    const cart = TestBed.inject(CartService);
    const product = inventory.get(id)!;
    cart.update(id, 7);
    expect(cart.valid()).toBe(false);
    cart.setLater(true);
    expect(cart.canAdd(product)).toBe(true);
    expect(cart.lines().map((l) => [l.handed, l.handedError])).toEqual([[5, '']]);
    expect([cart.owedItems(), cart.valid()]).toEqual([2, true]);
    cart.setHanded(id, 6);
    expect(cart.lines()[0].handedError).toBe('Solo hay 5 para entregar ahora.');
    cart.setHanded(id, 0);
    expect(cart.laterProblem()).toContain('al menos un artículo');
    cart.update(id, 2);
    cart.setHanded(id, 2);
    expect(cart.laterProblem()).toContain('Deja algo');
    expect(cart.valid()).toBe(false);
    cart.clear();
    expect(cart.later()).toBe(false);
  });

  it('takes pesos off each unit of a product, before the discount of the whole sale', async () => {
    const { inventory, sales, id } = await prepare();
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
    // 2 × (19.90 − 4.90) = 30, and 10% off: 27.
    const sale = await sales.record({
      lines: [{ productId: id, quantity: 2, discount: 4.9 }],
      paymentMethod: 'cash',
      discountId,
      total: 27,
    });
    expect(sale.lines[0]).toMatchObject({ price: 19.9, discount: 4.9 });
    expect([unitPrice(sale.lines[0]), amount(sale.lines[0]), sale.discount?.amount]).toEqual([
      15, 30, 3,
    ]);
    expect(saleTicket(sale, 'en-US').rows.map((r) => r.text)).toContain('  Descuento: -$4.90 c/u');
    for (const discount of [-1, 20, 1.234]) {
      await expect(
        sales.record({ lines: [{ productId: id, quantity: 1, discount }], paymentMethod: 'cash' }),
      ).rejects.toThrow();
    }
    expect(inventory.get(id)?.stock).toBe(3);

    // The cart shows it as it is typed; an empty field takes nothing off.
    const cart = TestBed.inject(CartService);
    cart.update(id, 2);
    cart.setDiscount(id, NaN);
    expect([cart.hasDiscount(id), cart.total(), cart.valid()]).toEqual([true, 39.8, true]);
    cart.setDiscount(id, 25);
    expect([cart.lines()[0].discountError, cart.valid()]).toEqual([
      'No puede ser más que el precio.',
      false,
    ]);
    cart.setDiscount(id, 9.9);
    expect(cart.total()).toBe(20);
    cart.setDiscount(id, undefined);
    expect(cart.total()).toBe(39.8);
  });

  it('products already paid can be returned little by little', async () => {
    const { inventory, sales, id, sell } = await prepare();
    const { id: otherId } = await inventory.add({ ...data, name: 'Plato', price: 60.3 });
    const { id: saleId } = await sales.record({
      lines: [
        { productId: id, quantity: 2 },
        { productId: otherId, quantity: 1 },
      ],
      paymentMethod: 'card',
    });
    const sale = () => sales.get(saleId)!;
    const giveBack = (quantities: [string, number][], amount: number, restock = true) =>
      sales.returnProducts(saleId, {
        quantities: new Map(quantities),
        amount,
        paymentMethod: 'cash',
        restock,
      });
    expect(suggestedRefund(sale(), new Map([[id, 1]]))).toBe(19.9);

    for (const quantity of [0, 3, -1, 1.5]) {
      await expect(giveBack([[id, quantity]], 10)).rejects.toThrow();
    }
    await expect(giveBack([], 10)).rejects.toThrow();
    await expect(giveBack([[id, 1]], 100.11)).rejects.toThrow();
    await expect(giveBack([[id, 1]], -1)).rejects.toThrow();

    await giveBack([[id, 1]], 19.9);
    expect(inventory.get(id)?.stock).toBe(4);
    expect([sale().total, netSale(sale()), returnableQuantity(sale(), id)]).toEqual([
      100.1, 80.2, 1,
    ]);
    await expect(giveBack([[id, 2]], 10)).rejects.toThrow();
    await expect(sales.cancel(saleId)).rejects.toThrow();

    // Damaged: it does not go back to the inventory.
    await giveBack([[otherId, 1]], 0, false);
    expect(inventory.get(otherId)?.stock).toBe(4);
    // Whatever was kept is returned with the last one.
    expect(suggestedRefund(sale(), new Map([[id, 1]]))).toBe(80.2);
    await giveBack([[id, 1]], 80.2);
    expect(netSale(sale())).toBe(0);
    expect(canReturn(sale())).toBe(false);
    const entries = TestBed.inject(HistoryService).entries();
    expect(entries.filter((e) => e.type === 'return').map((e) => e.changes.length)).toEqual([
      0, 1, 0, 0, 1,
    ]);

    const canceled = await sell(1);
    await sales.cancel(canceled.id);
    expect(canReturn(sales.get(canceled.id)!)).toBe(false);
  });

  it('suggests giving back the share of the discount', () => {
    const line = { sku: '', name: '', cost: 0 };
    const sale = {
      id: '',
      folio: '',
      date: '',
      paymentMethod: 'cash',
      lines: [
        { ...line, productId: 'a', price: 100, quantity: 2 },
        { ...line, productId: 'b', price: 50, quantity: 2 },
      ],
      total: 270,
    } as const;
    const refund = (a: number, b: number) =>
      suggestedRefund(
        { ...sale, lines: [...sale.lines] },
        new Map([
          ['a', a],
          ['b', b],
        ]),
      );
    expect([refund(0, 0), refund(1, 0), refund(0, 1), refund(2, 2)]).toEqual([0, 90, 45, 270]);
  });
});
