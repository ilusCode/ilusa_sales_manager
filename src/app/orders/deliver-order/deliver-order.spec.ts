import { TestBed } from '@angular/core/testing';
import { CustomersService } from '../../customers/customers.service';
import { open, setStock, TestApi } from '../../data/test-api';
import { TestScreen } from '../../data/test-screen';
import { InventoryService } from '../../inventory/inventory.service';
import { balance } from '../../sales/sale';
import { SalesService } from '../../sales/sales.service';
import { orderStatus, pendingLines } from '../order';
import { Deposit, OrderInput, OrdersService } from '../orders.service';
import { DeliverOrder } from './deliver-order';

describe('DeliverOrder', () => {
  let api: TestApi;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 15, 12) });
    await open((api = new TestApi()));
  });
  afterEach(() => vi.useRealTimers());

  /** Opens it for an order of 3 mugs of $20. */
  async function prepare({
    stock = 10,
    deposit,
    ...input
  }: Partial<OrderInput> & { stock?: number; deposit?: Deposit } = {}) {
    const inventory = TestBed.inject(InventoryService);
    const orders = TestBed.inject(OrdersService);
    const { id: customerId } = await TestBed.inject(CustomersService).add({
      name: 'Ana',
      phone: '',
      email: '',
      address: '',
    });
    const { id } = await inventory.add({
      name: 'Taza',
      category: 'Hogar',
      description: '',
      cost: 10,
      price: 20,
      stock,
      minStock: 0,
    });
    const order = await orders.record(
      { customerId, lines: [{ productId: id, quantity: 3 }], total: 60, ...input },
      deposit,
    );
    const screen = await TestScreen.open(DeliverOrder);
    screen.component.open(order);
    await screen.settle();
    return {
      screen,
      id,
      order: () => orders.get(order.id)!,
      sales: TestBed.inject(SalesService).sales,
      stock: () => inventory.get(id)!.stock,
    };
  }

  it('hands over all of it: it becomes a sale and leaves the inventory', async () => {
    const { screen, order, sales, stock } = await prepare();
    await screen.choose('Tarjeta');
    await screen.press('Entregar');
    expect(orderStatus(order())).toBe('delivered');
    expect(sales()).toMatchObject([
      { total: 60, paymentMethod: 'card', lines: [{ quantity: 3 }], customer: { name: 'Ana' } },
    ]);
    expect(stock()).toBe(7);
    expect(screen.isOpen()).toBe(false);
  });

  it('charges only what the deposit does not cover', async () => {
    const { screen, sales } = await prepare({ deposit: { amount: 45, paymentMethod: 'cash' } });
    expect(screen.text()).toContain('¿Cómo paga $15.00?');
    await screen.choose('Transferencia');
    await screen.press('Entregar');
    expect(sales()[0].total).toBe(60);
    expect(balance(sales()[0])).toBe(0);
    expect(sales()[0].payments).toMatchObject([
      { amount: 45, paymentMethod: 'cash' },
      { amount: 15, paymentMethod: 'transfer' },
    ]);
  });

  it('asks for no money if the deposit covers it', async () => {
    const { screen, sales } = await prepare({ deposit: { amount: 60, paymentMethod: 'cash' } });
    expect(screen.text()).toContain('ya está pagada con el anticipo');
    expect(screen.element.querySelector('[name="deliver-payment-method"]')).toBeNull();
    await screen.press('Entregar');
    expect(balance(sales()[0])).toBe(0);
    expect(sales()[0].payments).toMatchObject([{ amount: 60 }]);
  });

  it('hands over a part, and leaves the rest in the order with its date', async () => {
    const { screen, order, sales, stock } = await prepare();
    await screen.press('Quitar uno de Taza');
    await screen.write('#rest-date', '2026-12-20');
    await screen.write('#rest-time', '17:30');
    await screen.press('Entregar una parte');
    expect(sales()).toMatchObject([{ total: 40, lines: [{ quantity: 2 }] }]);
    expect(pendingLines(order())).toMatchObject([{ quantity: 1 }]);
    expect(order()).toMatchObject({ deliveryDate: '2026-12-20', deliveryTime: '17:30' });
    expect(stock()).toBe(8);
  });

  it('does not leave the rest for a moment that has passed', async () => {
    const { screen, sales } = await prepare();
    await screen.press('Quitar uno de Taza');
    await screen.write('#rest-date', '2026-12-14');
    expect(screen.errors()).toEqual(['Elige hoy o un día posterior.']);
    await screen.press('Entregar una parte');
    await screen.write('#rest-date', '2026-12-15');
    await screen.write('#rest-time', '11:59');
    expect(screen.errors()).toEqual(['Esa hora ya pasó.']);
    await screen.press('Entregar una parte');
    expect(sales()).toEqual([]);
    await screen.write('#rest-time', '12:01');
    await screen.press('Entregar una parte');
    expect(sales().length).toBe(1);
  });

  it('removes the time with the date', async () => {
    const { screen, order } = await prepare({ deliveryDate: '2026-12-20', deliveryTime: '10:00' });
    await screen.press('Quitar uno de Taza');
    expect(screen.field('#rest-time').value).toBe('10:00');
    await screen.write('#rest-date', '');
    expect(screen.field('#rest-time').value).toBe('');
    await screen.press('Entregar una parte');
    expect(order().deliveryDate).toBeUndefined();
    expect(order().deliveryTime).toBeUndefined();
  });

  it('hands over no more than there are', async () => {
    const { screen, sales } = await prepare({ stock: 2 });
    expect(screen.text('output')).toBe('2');
    expect(screen.text()).toContain('Solo hay 2');
    expect(screen.button('Agregar uno de Taza').disabled).toBe(true);
    await screen.press('Entregar una parte');
    expect(sales()).toMatchObject([{ total: 40 }]);
  });

  it('hands over nothing if there are none, and says what is missing', async () => {
    const { screen, id } = await prepare({ stock: 0 });
    expect(screen.text()).toContain('falta mercancía');
    expect(screen.text('.missing')).toContain('faltan 3');
    expect(screen.element.querySelector('form')).toBeNull();
    await setStock(id, 3);
    await screen.settle();
    expect(screen.button('Entregar').disabled).toBe(false);
  });

  it('needs at least one product', async () => {
    const { screen, sales } = await prepare();
    for (let i = 0; i < 3; i++) await screen.press('Quitar uno de Taza');
    await screen.press('Entregar');
    expect(screen.errors()).toEqual(['Elige cuántos artículos se entregan.']);
    expect(sales()).toEqual([]);
  });

  it('is paid with several methods only if they add up to what is owed', async () => {
    const { screen, sales } = await prepare();
    await screen.choose('Combinado');
    await screen.write('[aria-label="Cantidad en Efectivo"]', '20');
    await screen.write('[aria-label="Cantidad en Tarjeta"]', '39.99');
    await screen.press('Entregar');
    expect(sales()).toEqual([]);
    await screen.write('[aria-label="Cantidad en Tarjeta"]', '40');
    await screen.press('Entregar');
    expect(balance(sales()[0])).toBe(0);
    expect(sales()[0].payments).toMatchObject([
      { amount: 20, paymentMethod: 'cash' },
      { amount: 40, paymentMethod: 'card' },
    ]);
  });

  it('can be left pending, with a part paid now', async () => {
    const { screen, sales } = await prepare();
    await screen.choose('Pendiente de pago');
    await screen.write('[aria-label="Cantidad en Efectivo"]', '60');
    await screen.press('Entregar');
    expect(sales()).toEqual([]);
    await screen.write('[aria-label="Cantidad en Efectivo"]', '25');
    await screen.press('Entregar');
    expect(sales()[0].paymentMethod).toBe('pending');
    expect(balance(sales()[0])).toBe(35);
  });

  it('stays open with the reason if it could not be saved', async () => {
    const { screen, order, sales, stock } = await prepare();
    api.offline = true;
    await screen.press('Entregar');
    expect(screen.errors()[0]).toContain('No se pudo entregar');
    expect(screen.isOpen()).toBe(true);
    expect(orderStatus(order())).toBe('pending');
    expect(sales()).toEqual([]);
    expect(stock()).toBe(10);
  });
});
