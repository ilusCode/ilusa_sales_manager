import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../data/test-api';
import { addCustomer, addProduct } from '../data/test-data';
import { TestScreen } from '../data/test-screen';
import { InventoryService } from '../inventory/inventory.service';
import { OrdersService } from '../orders/orders.service';
import { SalesService } from '../sales/sales.service';
import { HistoryPage } from './history';

describe('HistoryPage', () => {
  let api: TestApi;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 1, 12) });
    await open((api = new TestApi()));
  });
  afterEach(() => vi.useRealTimers());

  /** On December 1 a mug is added; on the 2nd its price changes; on the 3rd one is sold. */
  async function prepare() {
    const mug = await addProduct();
    vi.setSystemTime(new Date(2026, 11, 2, 12));
    await TestBed.inject(InventoryService).update(mug.id, {
      ...mug,
      price: 25,
      description: 'Azul',
    });
    vi.setSystemTime(new Date(2026, 11, 3, 12));
    const sale = await TestBed.inject(SalesService).record({
      lines: [{ productId: mug.id, quantity: 1 }],
      paymentMethod: 'cash',
    });
    return { mug, sale, screen: await TestScreen.open(HistoryPage) };
  }

  const date = (which: number) => `label:nth-of-type(${which}) input`;
  const kinds = (screen: TestScreen<unknown>) => screen.texts('tbody td:nth-child(3)');

  it('says so if nothing happened yet', async () => {
    const screen = await TestScreen.open(HistoryPage);
    expect(screen.text()).toContain('Aún no hay movimientos');
  });

  it('lists each change from newest to oldest, with what changed', async () => {
    const { screen, mug, sale } = await prepare();
    expect(kinds(screen)).toEqual(['Venta', 'Producto modificado', 'Producto agregado']);
    const [sold, changed, added] = screen.texts();
    expect(sold).toContain(sale.folio);
    expect(changed).toContain('Precio de venta: $20.00 → $25.00');
    expect(changed).toContain('Descripción: vacío → Azul');
    expect(added).toContain('Ver datos');
    expect(added).toContain('Existencia: 10');
    expect(screen.element.querySelector(`a[href="/inventory/${mug.id}"]`)).not.toBeNull();
    expect(screen.element.querySelector(`a[href="/sales/${sale.id}"]`)).not.toBeNull();
  });

  it('finds them by text, kind and date', async () => {
    const { screen, sale } = await prepare();
    await screen.write('input[type=search]', sale.folio);
    expect(kinds(screen)).toEqual(['Venta']);
    await screen.write('input[type=search]', '');
    await screen.write('select', 'add');
    expect(kinds(screen)).toEqual(['Producto agregado']);
    await screen.write('select', '');
    await screen.write(date(1), '2026-12-02');
    await screen.write(date(2), '2026-12-02');
    expect(kinds(screen)).toEqual(['Producto modificado']);
    await screen.write('select', 'sale');
    expect(screen.text()).toContain('Ningún movimiento coincide');
    await screen.press('Quitar filtros');
    expect(kinds(screen)).toHaveLength(3);
  });

  it('links to the orders, and keeps the name of what was removed', async () => {
    const mug = await addProduct();
    const { id: customerId } = await addCustomer();
    const order = await TestBed.inject(OrdersService).record({
      customerId,
      lines: [{ productId: mug.id, quantity: 1 }],
      total: 20,
    });
    api.data.history[0] = { ...api.data.history[0], user: 'Ana', username: 'ana' };
    api.data.history.push({
      id: 'photos',
      date: new Date().toISOString(),
      type: 'image',
      name: 'Plato',
      productId: 'gone',
      changes: [{ field: 'images', before: 1, after: 3 }],
    });
    await open(api);
    const screen = await TestScreen.open(HistoryPage);
    expect(screen.element.querySelector(`a[href="/orders/${order.id}"]`)).not.toBeNull();
    expect(screen.texts()[0]).toContain('Imágenes: 1 → 3');
    expect(screen.element.querySelector('a[href="/inventory/gone"]')).toBeNull();
    expect(screen.texts().at(-1)).toContain('Ana');
  });
});
