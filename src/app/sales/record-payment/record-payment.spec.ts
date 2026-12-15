import { TestBed } from '@angular/core/testing';
import { CustomersService } from '../../customers/customers.service';
import { open, TestApi } from '../../data/test-api';
import { TestScreen } from '../../data/test-screen';
import { InventoryService } from '../../inventory/inventory.service';
import { orderBalance } from '../../orders/order';
import { OrdersService } from '../../orders/orders.service';
import { balance } from '../sale';
import { SaleInput, SalesService } from '../sales.service';
import { RecordPayment } from './record-payment';

describe('RecordPayment', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  const amount = '#payment-amount';

  async function customerAndProduct() {
    const { id: customerId } = await TestBed.inject(CustomersService).add({
      name: 'Ana',
      phone: '',
      email: '',
      address: '',
    });
    const { id: productId } = await TestBed.inject(InventoryService).add({
      name: 'Taza',
      category: 'Hogar',
      description: '',
      cost: 10,
      price: 50,
      stock: 5,
      minStock: 0,
    });
    return { customerId, lines: [{ productId, quantity: 2 }] };
  }

  /** Opens it for a sale of $100 left pending. */
  async function forSale(input: Partial<SaleInput> = {}) {
    const sales = TestBed.inject(SalesService);
    const sale = await sales.record({
      ...(await customerAndProduct()),
      paymentMethod: 'pending',
      ...input,
    });
    const screen = await TestScreen.open(RecordPayment);
    screen.component.open(sale);
    await screen.settle();
    return { screen, sale: () => sales.get(sale.id)! };
  }

  async function forOrder() {
    const orders = TestBed.inject(OrdersService);
    const order = await orders.record({ ...(await customerAndProduct()), total: 100 });
    const screen = await TestScreen.open(RecordPayment);
    screen.component.openOrder(order);
    await screen.settle();
    return { screen, orders, order: () => orders.get(order.id)! };
  }

  it('suggests all that is owed, and leaves the sale paid', async () => {
    const { screen, sale } = await forSale();
    expect(screen.isOpen()).toBe(true);
    expect(screen.field(amount).value).toBe('100');
    await screen.press('Registrar pago');
    expect(balance(sale())).toBe(0);
    expect(sale().payments).toMatchObject([{ amount: 100, paymentMethod: 'cash' }]);
    expect(screen.isOpen()).toBe(false);
  });

  it('records a part, with the method chosen', async () => {
    const { screen, sale } = await forSale();
    await screen.write(amount, '30.5');
    await screen.choose('Transferencia');
    await screen.press('Registrar pago');
    expect(sale().payments).toMatchObject([{ amount: 30.5, paymentMethod: 'transfer' }]);
    expect(balance(sale())).toBe(69.5);
  });

  it.each([
    ['100.01', 'No puede ser más de lo que falta.'],
    ['0', 'Escribe un número mayor que 0.'],
    ['-5', 'Escribe un número mayor que 0.'],
    ['', 'Escribe un número mayor que 0.'],
  ])('does not record «%s»', async (value, error) => {
    const { screen, sale } = await forSale();
    await screen.write(amount, value);
    await screen.press('Registrar pago');
    expect(screen.errors()).toEqual([error]);
    expect(sale().payments ?? []).toEqual([]);
    expect(screen.isOpen()).toBe(true);
    await screen.write(amount, '10');
    expect(screen.errors()).toEqual([]);
  });

  it('suggests what is left of the next monthly payment', async () => {
    const { screen, sale } = await forSale({ installments: 4 });
    expect(screen.field(amount).value).toBe('25');
    await screen.write(amount, '10');
    await screen.press('Registrar pago');
    screen.component.open(sale());
    await screen.settle();
    expect(screen.field(amount).value).toBe('15');
    expect(screen.text('.note')).toContain('Pago 1 de 4');
  });

  it('stays open with the reason if it could not be saved', async () => {
    const { screen, sale } = await forSale();
    api.offline = true;
    await screen.press('Registrar pago');
    expect(screen.errors()[0]).toContain('No se pudo guardar');
    expect(screen.isOpen()).toBe(true);
    expect(sale().payments ?? []).toEqual([]);
  });

  it('suggests no amount for the first deposit of an order, and then what is left', async () => {
    const { screen, order } = await forOrder();
    expect(screen.field(amount).value).toBe('');
    await screen.write(amount, '40');
    await screen.choose('Tarjeta');
    await screen.press('Registrar anticipo');
    expect(order().deposits).toMatchObject([{ amount: 40, paymentMethod: 'card' }]);
    expect(orderBalance(order())).toBe(60);
    screen.component.openOrder(order());
    await screen.settle();
    expect(screen.field(amount).value).toBe('60');
    await screen.write(amount, '60.01');
    await screen.press('Registrar anticipo');
    expect(screen.errors()).toEqual(['No puede ser más de lo que falta.']);
    expect(orderBalance(order())).toBe(60);
  });
});
