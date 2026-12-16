import { TestBed } from '@angular/core/testing';
import { open, setStock, TestApi } from '../../data/test-api';
import { addCustomer, addProduct } from '../../data/test-data';
import { TestScreen } from '../../data/test-screen';
import { Today } from '../../today.service';
import { Permissions, permissionsOf } from '../../users/permissions';
import { orderStatus } from '../order';
import { OrdersService } from '../orders.service';
import { OrderList } from './list';

describe('OrderList', () => {
  let api: TestApi;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 1, 12) });
    await open((api = new TestApi()));
  });
  afterEach(() => vi.useRealTimers());

  /**
   * Today, December 15: one of Ana without a date and a $5 deposit, one of Luis late since
   * December 10, and one canceled.
   */
  async function prepare() {
    const orders = TestBed.inject(OrdersService);
    const ana = await addCustomer();
    const luis = await addCustomer({ name: 'Luis' });
    const mug = await addProduct();
    const plate = await addProduct({ name: 'Plato', price: 50 });
    const order = (customerId: string, productId: string, total: number, more = {}) => ({
      customerId,
      lines: [{ productId, quantity: 1 }],
      total,
      ...more,
    });
    const undated = await orders.record(order(ana.id, mug.id, 20), {
      amount: 5,
      paymentMethod: 'cash',
    });
    const late = await orders.record(
      order(luis.id, plate.id, 50, { deliveryDate: '2026-12-10', deliveryTime: '17:00' }),
    );
    const canceled = await orders.record(order(ana.id, plate.id, 50));
    await orders.cancel(canceled.id, false);
    vi.setSystemTime(new Date(2026, 11, 15, 12));
    TestBed.inject(Today).refresh();
    const screen = await TestScreen.open(OrderList);
    const listed = () => screen.texts('app-contact-list ~ div tbody td:first-child');
    return { screen, orders, undated, late, canceled, mug, plate, listed };
  }

  it('says how to start without any order', async () => {
    const screen = await TestScreen.open(OrderList);
    expect(screen.text()).toContain('Aún no hay pedidos');
  });

  it('lists the ones to deliver, first the ones with a date, and adds them up', async () => {
    const { screen, listed, undated, late } = await prepare();
    expect(listed()).toEqual([late.folio, undated.folio]);
    const [open, overdue, owed] = screen.texts('[appSummaryItem]');
    expect(open).toContain('$70.00');
    expect(open).toContain('2 pedidos');
    expect(overdue).toContain('$50.00');
    expect(overdue).toContain('1 pedido');
    expect(owed).toContain('$65.00');
  });

  it('finds them by status, customer or product', async () => {
    const { screen, listed, undated, late, canceled } = await prepare();
    await screen.write('select', 'canceled');
    expect(listed()).toEqual([canceled.folio]);
    await screen.write('select', 'all');
    expect(listed()).toEqual([late.folio, undated.folio, canceled.folio]);
    await screen.write('input[type=search]', 'taza');
    expect(listed()).toEqual([undated.folio]);
    await screen.write('input[type=search]', 'luis');
    expect(listed()).toEqual([late.folio]);
  });

  it('shows all of them again when nothing matches', async () => {
    const { screen, listed } = await prepare();
    await screen.write('input[type=search]', 'nada');
    expect(screen.text()).toContain('Ningún pedido coincide con los filtros.');
    await screen.press('Ver todos los pedidos');
    expect(listed()).toHaveLength(3);
  });

  it('says so if none is left to deliver', async () => {
    const { screen, orders, undated, late } = await prepare();
    await orders.cancel(undated.id, true);
    await orders.cancel(late.id, true);
    await screen.settle();
    expect(screen.text()).toContain('No hay pedidos por entregar.');
  });

  it('marks one as ready, and back', async () => {
    const { screen, orders, undated } = await prepare();
    const status = () => orderStatus(orders.get(undated.id)!);
    await screen.press(`Marcar como listo el pedido ${undated.folio}`);
    expect(status()).toBe('ready');
    await screen.press(`Regresar a por preparar el pedido ${undated.folio}`);
    expect(status()).toBe('pending');
  });

  it('says so if it could not be marked', async () => {
    const { screen, undated } = await prepare();
    api.offline = true;
    await screen.press(`Marcar como listo el pedido ${undated.folio}`);
    expect(screen.errors()[0]).toContain('No se pudo guardar');
  });

  it('warns of what is missing to deliver one', async () => {
    const { screen, mug } = await prepare();
    await setStock(mug.id, 0);
    await screen.settle();
    expect(screen.element.querySelector('[aria-label="Falta mercancía: Taza (1)"]')).not.toBeNull();
  });

  it('cancels one only after confirming, and gives back its deposit', async () => {
    const { screen, orders, undated, late, listed } = await prepare();
    await screen.press(`Cancelar el pedido ${undated.folio}`);
    const dialog = screen.text('app-cancel-order');
    expect(dialog).toContain(undated.folio);
    expect(dialog).toContain('Se le devuelve su anticipo de $5.00');
    expect(orderStatus(orders.get(undated.id)!)).toBe('pending');
    await screen.press('Cancelar pedido');
    expect(orders.get(undated.id)?.cancellation).toMatchObject({ refunded: true });
    expect(listed()).toEqual([late.folio]);
  });

  it('does not offer it for the ones that are over, nor to who may only see the orders', async () => {
    const { screen, undated, canceled } = await prepare();
    const offered = (folio: string) =>
      !!screen.element.querySelector(`[aria-label="Cancelar el pedido ${folio}"]`);
    await screen.write('select', 'all');
    expect([offered(undated.folio), offered(canceled.folio)]).toEqual([true, false]);
    const permissions: Permissions = { ...permissionsOf(api.user()), orders: 'view' };
    api.user.set({ ...api.user()!, role: 'employee', permissions });
    await screen.settle();
    expect(offered(undated.folio)).toBe(false);
  });

  it('opens the delivery of one', async () => {
    const { screen, late } = await prepare();
    await screen.press(`Entregar el pedido ${late.folio}`);
    expect(screen.isOpen()).toBe(true);
    expect(screen.text('app-deliver-order')).toContain(late.folio);
  });
});
