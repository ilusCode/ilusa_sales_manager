import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { CustomersService } from '../../customers/customers.service';
import { open, TestApi } from '../../data/test-api';
import { TestScreen } from '../../data/test-screen';
import { InventoryService } from '../../inventory/inventory.service';
import { orderBalance } from '../order';
import { OrderDraft } from '../order-draft.service';
import { Deposit, OrderInput, OrdersService } from '../orders.service';
import { OrderForm } from './form';

describe('OrderForm', () => {
  let api: TestApi;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 15, 12) });
    await open((api = new TestApi()));
  });
  afterEach(() => vi.useRealTimers());

  const quantity = '[aria-label="Cantidad de Taza"]';

  /** With one mug of $20 and a customer. */
  async function prepare() {
    const inventory = TestBed.inject(InventoryService);
    const orders = TestBed.inject(OrdersService);
    const mug = await inventory.add({
      name: 'Taza',
      category: 'Hogar',
      description: '',
      cost: 10,
      price: 20,
      stock: 1,
      minStock: 0,
    });
    const ana = await TestBed.inject(CustomersService).add({
      name: 'Ana',
      phone: '',
      email: '',
      address: '',
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    /** Records an order of 3 mugs, and opens the form to change it. */
    const change = async (input: Partial<OrderInput> = {}, deposit?: Deposit) => {
      const { id } = await orders.record(
        { customerId: ana.id, lines: [{ productId: mug.id, quantity: 3 }], total: 60, ...input },
        deposit,
      );
      const screen = await TestScreen.open(OrderForm, { id });
      return { id, screen, order: () => orders.get(id)! };
    };
    return { inventory, orders, mug, ana, navigate, change };
  }

  it('records the order, with more than there are, and opens it', async () => {
    const { inventory, orders, mug, ana, navigate } = await prepare();
    const screen = await TestScreen.open(OrderForm);
    await screen.press('Taza');
    await screen.write(quantity, '3');
    expect(screen.text('.missing')).toContain('hay que conseguir 2');
    expect(screen.button('Registrar pedido').disabled).toBe(true);
    await screen.write('#customer', ana.id);
    await screen.write('#delivery-date', '2026-12-20');
    await screen.write('#delivery-time', '17:30');
    await screen.write('#notes', ' Azul ');
    await screen.press('Registrar pedido');
    expect(orders.orders()).toMatchObject([
      {
        customer: { name: 'Ana' },
        lines: [{ quantity: 3, price: 20 }],
        total: 60,
        deliveryDate: '2026-12-20',
        deliveryTime: '17:30',
        notes: 'Azul',
      },
    ]);
    expect(orders.orders()[0].deposits ?? []).toEqual([]);
    expect(inventory.get(mug.id)?.stock).toBe(1);
    expect(navigate).toHaveBeenCalledWith(['/orders', orders.orders()[0].id], {
      replaceUrl: true,
    });
    expect(TestBed.inject(OrderDraft).lines()).toEqual([]);
  });

  it('records the deposit with its method, if it is no more than the total', async () => {
    const { orders, ana } = await prepare();
    const screen = await TestScreen.open(OrderForm);
    await screen.press('Taza');
    await screen.write('#customer', ana.id);
    await screen.write('#deposit', '20.01');
    expect(screen.errors()).toEqual(['No puede ser más que el total.']);
    expect(screen.button('Registrar pedido').disabled).toBe(true);
    await screen.write('#deposit', '0');
    expect(screen.errors()).toEqual(['Escribe un número mayor que 0.']);
    expect(screen.button('Registrar pedido').disabled).toBe(true);
    await screen.write('#deposit', '12.5');
    await screen.choose('Transferencia');
    await screen.press('Registrar pedido');
    const [order] = orders.orders();
    expect(order.deposits).toMatchObject([{ amount: 12.5, paymentMethod: 'transfer' }]);
    expect(orderBalance(order)).toBe(7.5);
  });

  it('is not for a moment that has passed', async () => {
    const { orders, ana } = await prepare();
    const screen = await TestScreen.open(OrderForm);
    await screen.press('Taza');
    await screen.write('#customer', ana.id);
    await screen.write('#delivery-date', '2026-12-14');
    expect(screen.errors()).toEqual(['Elige hoy o un día posterior.']);
    expect(screen.button('Registrar pedido').disabled).toBe(true);
    await screen.write('#delivery-date', '2026-12-15');
    await screen.write('#delivery-time', '11:59');
    expect(screen.errors()).toEqual(['Esa hora ya pasó.']);
    expect(screen.button('Registrar pedido').disabled).toBe(true);
    await screen.write('#delivery-time', '12:01');
    expect(screen.button('Registrar pedido').disabled).toBe(false);
    // Without a date, it has no time.
    await screen.write('#delivery-date', '');
    expect(screen.field('#delivery-time').value).toBe('');
    await screen.press('Registrar pedido');
    expect(orders.orders()[0].deliveryDate).toBeUndefined();
    expect(orders.orders()[0].deliveryTime).toBeUndefined();
  });

  it('changes an order and keeps the price that was agreed on', async () => {
    const { inventory, mug, change, navigate } = await prepare();
    const { id, screen, order } = await change({ notes: 'Azul' });
    await inventory.update(mug.id, { ...mug, price: 35 });
    await screen.settle();
    expect(screen.field('#notes').value).toBe('Azul');
    expect(screen.element.querySelector('#deposit')).toBeNull();
    await screen.write(quantity, '4');
    await screen.press('Guardar cambios');
    expect(order()).toMatchObject({ total: 80, lines: [{ price: 20, quantity: 4 }] });
    expect(navigate).toHaveBeenCalledWith(['/orders', id], { replaceUrl: true });
  });

  it('cannot cost less than what was already paid', async () => {
    const { change } = await prepare();
    const { screen, order } = await change({}, { amount: 50, paymentMethod: 'cash' });
    await screen.write(quantity, '2');
    expect(screen.errors()[0]).toContain('El cliente ya pagó $50.00');
    expect(screen.button('Guardar cambios').disabled).toBe(true);
    await screen.write(quantity, '3');
    expect(screen.button('Guardar cambios').disabled).toBe(false);
    expect(order().total).toBe(60);
  });

  it('cannot have less than what was already handed over', async () => {
    const { orders, mug, change } = await prepare();
    const { id } = await change();
    await orders.deliver(id, {
      paymentMethod: 'cash',
      lines: [{ productId: mug.id, quantity: 1 }],
    });
    const screen = await TestScreen.open(OrderForm, { id });
    expect(screen.text()).toContain('Ya se entregaron 1.');
    expect(screen.button('Quitar Taza').disabled).toBe(true);
    await screen.write(quantity, '0');
    expect(screen.errors()).toContain('Ya se entregaron 1: no puede ser menos.');
    expect(screen.button('Guardar cambios').disabled).toBe(true);
  });

  it('keeps the date it had even if it has passed', async () => {
    const { change } = await prepare();
    const { screen, order } = await change({ deliveryDate: '2026-12-10' });
    expect(screen.errors()).toEqual([]);
    await screen.write('#notes', 'Rojo');
    await screen.press('Guardar cambios');
    expect(order()).toMatchObject({ deliveryDate: '2026-12-10', notes: 'Rojo' });
  });

  it('does not change one that is canceled or does not exist', async () => {
    const { orders, change } = await prepare();
    const { id } = await change();
    await orders.cancel(id, false);
    for (const missing of [id, 'x']) {
      const screen = await TestScreen.open(OrderForm, { id: missing });
      expect(screen.text('h1')).toBe('Pedido no encontrado');
      expect(screen.element.querySelector('button')).toBeNull();
    }
  });

  it('keeps the order with the reason if it could not be saved', async () => {
    const { orders, ana, navigate } = await prepare();
    const screen = await TestScreen.open(OrderForm);
    await screen.press('Taza');
    await screen.write('#customer', ana.id);
    api.offline = true;
    await screen.press('Registrar pedido');
    expect(screen.errors()[0]).toContain('No se pudo registrar el pedido');
    expect(orders.orders()).toEqual([]);
    expect(navigate).not.toHaveBeenCalled();
    expect(TestBed.inject(OrderDraft).lines().length).toBe(1);
  });
});
