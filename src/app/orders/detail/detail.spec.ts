import { TestBed } from '@angular/core/testing';
import { CustomersService } from '../../customers/customers.service';
import { open, TestApi } from '../../data/test-api';
import { TestScreen } from '../../data/test-screen';
import { InventoryService } from '../../inventory/inventory.service';
import { Permissions, permissionsOf } from '../../users/permissions';
import { orderBalance, orderStatus } from '../order';
import { Deposit, OrderInput, OrdersService } from '../orders.service';
import { OrderDetail } from './detail';

describe('OrderDetail', () => {
  let api: TestApi;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 15, 12) });
    await open((api = new TestApi()));
  });
  afterEach(() => vi.useRealTimers());

  /** Opens an order of 3 mugs of $20, of 10 there are. */
  async function prepare(deposit?: Deposit, input: Partial<OrderInput> = {}) {
    const orders = TestBed.inject(OrdersService);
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
      price: 20,
      stock: 10,
      minStock: 0,
    });
    const { id } = await orders.record(
      { customerId, lines: [{ productId, quantity: 3 }], total: 60, ...input },
      deposit,
    );
    const screen = await TestScreen.open(OrderDetail, { id });
    return { screen, orders, productId, id, order: () => orders.get(id)! };
  }

  it('marks it as ready, and back', async () => {
    const { screen, order } = await prepare();
    expect(screen.text('h1')).toContain('Por preparar');
    await screen.press('Marcar como listo');
    expect(orderStatus(order())).toBe('ready');
    expect(screen.text('h1')).toContain('Listo para entregar');
    await screen.press('Regresar a por preparar');
    expect(orderStatus(order())).toBe('pending');
  });

  it('says so if it could not be marked', async () => {
    const { screen, order } = await prepare();
    api.offline = true;
    await screen.press('Marcar como listo');
    expect(screen.text('.ready-error')).toContain('No se pudo guardar');
    expect(orderStatus(order())).toBe('pending');
  });

  it('takes back that the customer was contacted', async () => {
    const { screen, orders, id, order } = await prepare(undefined, { deliveryDate: '2026-12-16' });
    await orders.recordContact(id, { result: 'contacted' });
    await screen.settle();
    expect(order().contactedFor).toBe('2026-12-16');
    await screen.press('Todavía no contacto al cliente');
    expect(order().contactedFor).toBeUndefined();
  });

  it('cancels it only after confirming, and gives back its deposit unless told not to', async () => {
    const { screen, order } = await prepare({ amount: 25, paymentMethod: 'cash' });
    await screen.press('Cancelar pedido');
    expect(screen.isOpen()).toBe(true);
    expect(screen.text()).toContain('Se le devuelve su anticipo de $25.00');
    await screen.press('Volver');
    expect(orderStatus(order())).toBe('pending');
    await screen.press('Cancelar pedido');
    await screen.press('Cancelar pedido');
    expect(order().cancellation).toMatchObject({ refunded: true });
    expect(screen.isOpen()).toBe(false);
    expect(screen.text('h1')).toContain('Cancelado');
  });

  it('keeps the deposit if it is not given back', async () => {
    const { screen, order } = await prepare({ amount: 25, paymentMethod: 'cash' });
    await screen.press('Cancelar pedido');
    await screen.choose('Se le devuelve su anticipo de $25.00');
    await screen.press('Cancelar pedido');
    expect(order().cancellation).toMatchObject({ refunded: false });
  });

  it('removes a deposit only after confirming', async () => {
    const { screen, order } = await prepare({ amount: 25, paymentMethod: 'cash' });
    await screen.press('Quitar el anticipo de $25.00');
    await screen.press('Cancelar');
    expect(orderBalance(order())).toBe(35);
    await screen.press('Quitar el anticipo de $25.00');
    api.offline = true;
    await screen.press('Quitar');
    expect(screen.isOpen()).toBe(true);
    expect(orderBalance(order())).toBe(35);
    api.offline = false;
    await screen.press('Quitar');
    expect(orderBalance(order())).toBe(60);
    expect(screen.isOpen()).toBe(false);
  });

  it('does not remove a deposit that went to a delivery', async () => {
    const { screen, orders, productId, id } = await prepare({ amount: 25, paymentMethod: 'cash' });
    await orders.deliver(id, { paymentMethod: 'cash', lines: [{ productId, quantity: 1 }] });
    await screen.settle();
    expect(screen.text('h1')).toContain('Entregado en parte');
    expect(screen.text()).toContain('1 × Taza');
    expect(screen.text()).toContain('Usado en una entrega');
    expect(() => screen.button('Quitar el anticipo de $25.00')).toThrow();
  });

  it('only shows what can be done to who may change orders', async () => {
    const { screen } = await prepare();
    expect(screen.button('Cancelar pedido').disabled).toBe(false);
    const permissions: Permissions = { ...permissionsOf(api.user()), orders: 'view' };
    api.user.set({ ...api.user()!, role: 'employee', permissions });
    await screen.settle();
    expect(screen.element.querySelector('.page-header [aria-label="Cancelar pedido"]')).toBeNull();
    expect(screen.button('Comprobante').disabled).toBe(false);
  });

  it('says so if it does not exist', async () => {
    const screen = await TestScreen.open(OrderDetail, { id: 'x' });
    expect(screen.text('h1')).toBe('Pedido no encontrado');
  });
});
