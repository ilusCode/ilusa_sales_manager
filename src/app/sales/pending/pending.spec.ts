import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../../data/test-api';
import { addCustomer, addProduct } from '../../data/test-data';
import { TestScreen } from '../../data/test-screen';
import { Today } from '../../today.service';
import { SalesService } from '../sales.service';
import { PendingSales } from './pending';

describe('PendingSales', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 1, 12) });
    await open(new TestApi());
  });
  afterEach(() => vi.useRealTimers());

  /** Ana owes $20 since December 10 and Luis $35 in two payments; today is December 15. */
  async function prepare() {
    const sales = TestBed.inject(SalesService);
    const ana = await addCustomer({ phone: '5512345678' });
    const luis = await addCustomer({ name: 'Luis' });
    const { id: productId } = await addProduct();
    const sell = (quantity: number, more: object) =>
      sales.record({
        lines: [{ productId, quantity }],
        paymentMethod: 'pending',
        ...more,
      });
    const toLuis = await sell(2, { customerId: luis.id, installments: 2 });
    await sales.recordPayment(toLuis.id, 5, 'cash');
    const toAna = await sell(1, { customerId: ana.id, dueDate: '2026-12-10' });
    await sell(1, { paymentMethod: 'cash' });
    vi.setSystemTime(new Date(2026, 11, 15, 12));

    TestBed.inject(Today).refresh();
    return { sales, toAna, toLuis, screen: await TestScreen.open(PendingSales) };
  }

  it('says so if nothing is owed', async () => {
    const screen = await TestScreen.open(PendingSales);
    expect(screen.text()).toContain('No hay ventas pendientes de pago');
  });

  it('lists only what is owed, first what is due first, and adds it up', async () => {
    const { screen, toAna, toLuis } = await prepare();
    const [first, second, ...others] = screen.texts();
    expect(others).toEqual([]);
    expect(first).toContain(toAna.folio);
    expect(first).toContain('$20.00');
    expect(second).toContain(toLuis.folio);
    expect(second).toContain('Pago 1 de 2');
    const [total, overdue] = screen.texts('[appSummaryItem]');
    expect(total).toContain('$55.00');
    expect(overdue).toContain('$20.00');
    expect(overdue).toContain('1 venta');
  });

  it('lets only who has a phone be called or written to', async () => {
    const { screen } = await prepare();
    const hrefs = [...screen.element.querySelectorAll('a[href]')].map((a) =>
      a.getAttribute('href'),
    );
    expect(hrefs.filter((h) => h?.startsWith('tel:'))).toEqual(['tel:+525512345678']);
    expect(screen.element.querySelectorAll('app-reminder-link a')).toHaveLength(1);
  });

  it('finds them by customer', async () => {
    const { screen, toLuis } = await prepare();
    await screen.write('input[type=search]', 'luis');
    expect(screen.texts()).toHaveLength(1);
    expect(screen.texts()[0]).toContain(toLuis.folio);
    await screen.write('input[type=search]', 'nadie');
    expect(screen.text()).toContain('Ninguna venta pendiente coincide');
    await screen.press('Quitar búsqueda');
    expect(screen.texts()).toHaveLength(2);
  });

  it('is no longer listed once it is paid', async () => {
    const { screen, sales, toAna } = await prepare();
    await sales.recordPayment(toAna.id, 20, 'cash');
    await screen.settle();
    expect(screen.texts()).toHaveLength(1);
    expect(screen.texts()[0]).not.toContain(toAna.folio);
  });
});
