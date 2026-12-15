import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { open, TestApi } from '../../data/test-api';
import { addCustomer, addProduct } from '../../data/test-data';
import { TestDownloads } from '../../data/test-downloads';
import { TestScreen } from '../../data/test-screen';
import { NotificationsService } from '../../notifications/notifications.service';
import { OrdersService } from '../../orders/orders.service';
import { PurchaseDraft } from '../purchase-draft.service';
import { ShoppingListPage } from './shopping-list';

describe('ShoppingListPage', () => {
  let downloads: TestDownloads;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 15, 12) });
    downloads = new TestDownloads();
    await open(new TestApi());
  });
  afterEach(() => {
    downloads.stop();
    vi.useRealTimers();
  });

  /** An order lacks 2 of the mugs, which cost $10, and the plates, at $4, are running out. */
  async function prepare() {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const mug = await addProduct({ stock: 1 });
    const plate = await addProduct({ name: 'Plato', cost: 4, stock: 3, minStock: 5 });
    await addProduct({ name: 'Vaso' });
    const { id: customerId } = await addCustomer();
    const order = await TestBed.inject(OrdersService).record({
      customerId,
      lines: [{ productId: mug.id, quantity: 3 }],
      total: 60,
    });
    return { navigate, mug, plate, order, screen: await TestScreen.open(ShoppingListPage) };
  }

  const quantity = (name: string) => `[aria-label="Cuántos comprar de ${name}"]`;
  const tick = async (screen: TestScreen<unknown>, label: string) => {
    screen.field(`[aria-label="${label}"]`).click();
    await screen.settle();
  };

  it('says so if nothing has to be bought', async () => {
    const screen = await TestScreen.open(ShoppingListPage);
    expect(screen.text()).toContain('No hace falta comprar nada');
  });

  it('lists what the orders lack and what is running out, with how many to buy', async () => {
    const { screen, order } = await prepare();
    const [mug, plate, ...others] = screen.texts();
    expect(others).toEqual([]);
    expect(mug).toContain(`Faltan 2 para el pedido ${order.folio}`);
    expect(mug).toContain('1 apartado');
    expect(plate).toContain('Existencia baja');
    // 2 for the order and 1 to be above the minimum, of 0; and 3 to be above 5.
    expect(screen.field(quantity('Taza')).value).toBe('3');
    expect(screen.field(quantity('Plato')).value).toBe('3');
    expect(screen.texts('[appSummaryItem]')[1]).toContain('$42.00');
  });

  it('passes to the purchase only what is chosen, with the quantities written', async () => {
    const { screen, navigate, mug } = await prepare();
    const update = vi.spyOn(TestBed.inject(PurchaseDraft), 'update');
    await tick(screen, 'Comprar Plato');
    await screen.write(quantity('Taza'), '8');
    expect(screen.texts('[appSummaryItem]')[0]).toContain('1 producto elegido');
    await screen.press('Registrar entrada con lo elegido');
    expect(update.mock.calls).toEqual([[mug.id, { quantity: 8, cost: 10 }]]);
    expect(navigate).toHaveBeenCalledWith(['/inventory/purchases/new']);
    expect(TestBed.inject(NotificationsService).current()).toContain('Se pasó 1 producto');
  });

  it('cannot pass a quantity that is not valid, nor nothing', async () => {
    const { screen, navigate } = await prepare();
    const pass = () => screen.button('Registrar entrada con lo elegido');
    await screen.write(quantity('Taza'), '0');
    expect(pass().disabled).toBe(true);
    await screen.write(quantity('Taza'), '2');
    expect(pass().disabled).toBe(false);
    await tick(screen, 'Elegir todos');
    expect(pass().disabled).toBe(true);
    expect(screen.button('Descargar lista').disabled).toBe(true);
    await tick(screen, 'Elegir todos');
    await screen.press('Registrar entrada con lo elegido');
    expect(navigate).toHaveBeenCalledOnce();
    expect(TestBed.inject(NotificationsService).current()).toContain('Se pasaron 2 productos');
  });

  it('downloads the list for Excel', async () => {
    const { screen } = await prepare();
    await screen.press('Descargar lista');
    expect(downloads.files[0].name).toBe('lista-de-compras-2026-12-15.xlsx');
    expect(await downloads.text()).toContain('Lista de compras');
  });
});
