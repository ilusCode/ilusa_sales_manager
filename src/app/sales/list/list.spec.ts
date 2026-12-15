import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../../data/test-api';
import { addCustomer, addProduct } from '../../data/test-data';
import { TestScreen } from '../../data/test-screen';
import { SalesService } from '../sales.service';
import { SaleList } from './list';

describe('SaleList', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 20, 12) });
    await open(new TestApi());
  });
  afterEach(() => vi.useRealTimers());

  /**
   * On November 20, a mug in cash; on December 1, two mugs left owed by Ana, who paid $5 by
   * transfer; today, December 15, a plate by card.
   */
  async function prepare() {
    const sales = TestBed.inject(SalesService);
    const ana = await addCustomer();
    const mug = await addProduct();
    const plate = await addProduct({ name: 'Plato', price: 50 });
    const sell = (productId: string, quantity: number, more: object) =>
      sales.record({ lines: [{ productId, quantity }], paymentMethod: 'cash', ...more });
    const first = await sell(mug.id, 1, {});
    vi.setSystemTime(new Date(2026, 11, 1, 12));
    const second = await sell(mug.id, 2, { paymentMethod: 'pending', customerId: ana.id });
    await sales.recordPayment(second.id, 5, 'transfer');
    vi.setSystemTime(new Date(2026, 11, 15, 12));
    const third = await sell(plate.id, 1, { paymentMethod: 'card' });
    const screen = await TestScreen.open(SaleList);
    /** The folios listed, in order. */
    const listed = () => screen.texts('tbody td:first-child');
    return { screen, sales, listed, first, second, third };
  }

  const date = (which: number) => `label:nth-of-type(${which}) input`;

  it('says how to start without any sale', async () => {
    const screen = await TestScreen.open(SaleList);
    expect(screen.text()).toContain('Aún no hay ventas');
  });

  it('lists them from newest to oldest, with what was sold today and this month', async () => {
    const { screen, listed, first, second, third } = await prepare();
    expect(listed()).toEqual([third.folio, second.folio, first.folio]);
    const [today, month, list] = screen.texts('[appSummaryItem]');
    expect(today).toContain('$50.00');
    expect(today).toContain('1 venta');
    expect(month).toContain('$90.00');
    expect(month).toContain('2 ventas');
    expect(list).toContain('$110.00');
  });

  it('finds them by product or customer', async () => {
    const { screen, listed, second, third } = await prepare();
    await screen.write('input[type=search]', 'plato');
    expect(listed()).toEqual([third.folio]);
    await screen.write('input[type=search]', 'ANA');
    expect(listed()).toEqual([second.folio]);
  });

  it('finds them by how they were paid, also in part, or left owed', async () => {
    const { screen, listed, first, second } = await prepare();
    await screen.write('select', 'cash');
    expect(listed()).toEqual([first.folio]);
    await screen.write('select', 'transfer');
    expect(listed()).toEqual([second.folio]);
    await screen.write('select', 'pending');
    expect(listed()).toEqual([second.folio]);
  });

  it('finds them between two dates, both included', async () => {
    const { screen, listed, first, second, third } = await prepare();
    await screen.write(date(1), '2026-12-01');
    expect(listed()).toEqual([third.folio, second.folio]);
    await screen.write(date(2), '2026-12-01');
    expect(listed()).toEqual([second.folio]);
    await screen.write(date(1), '');
    expect(listed()).toEqual([second.folio, first.folio]);
  });

  it('removes the filters when nothing matches', async () => {
    const { screen, listed } = await prepare();
    await screen.write('input[type=search]', 'nada');
    await screen.write('select', 'cash');
    await screen.write(date(1), '2026-12-01');
    await screen.write(date(2), '2026-12-02');
    expect(screen.text()).toContain('Ninguna venta coincide');
    await screen.press('Quitar filtros');
    expect(listed()).toHaveLength(3);
    expect(screen.field('input[type=search]').value).toBe('');
  });

  it('marks the canceled and the returned ones, and shows their receipt', async () => {
    const { screen, sales, first, third } = await prepare();
    await sales.cancel(first.id);
    await sales.returnProducts(third.id, {
      quantities: new Map([[third.lines[0].productId, 1]]),
      amount: 50,
      paymentMethod: 'card',
      restock: true,
    });
    await screen.settle();
    expect(screen.texts().at(-1)).toContain('Cancelada');
    expect(screen.element.querySelector('[aria-label="Se devolvieron $50.00"]')).not.toBeNull();
    await screen.press(`Comprobante de la venta ${third.folio}`);
    expect(screen.text('app-receipt')).toContain(third.folio);
  });
});
