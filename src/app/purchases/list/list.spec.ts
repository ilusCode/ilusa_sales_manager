import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../../data/test-api';
import { addProduct } from '../../data/test-data';
import { TestScreen } from '../../data/test-screen';
import { Today } from '../../today.service';
import { PurchasesService } from '../purchases.service';
import { PurchaseList } from './list';

describe('PurchaseList', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 20, 12) });
    await open(new TestApi());
  });
  afterEach(() => vi.useRealTimers());

  /** $10 in November, $20 on December 1 and $30, with two products, today, December 15. */
  async function prepare() {
    const purchases = TestBed.inject(PurchasesService);
    const mug = await addProduct();
    const plate = await addProduct({ name: 'Plato' });
    const buy = (supplier: string, ...ids: string[]) =>
      purchases.record({
        supplier,
        lines: ids.map((productId) => ({ productId, quantity: 1, cost: 10 })),
        paidWithCash: false,
      });
    const first = await buy('Mayorista', mug.id);
    vi.setSystemTime(new Date(2026, 11, 1, 12));
    const second = await buy('Fábrica', plate.id);
    vi.setSystemTime(new Date(2026, 11, 15, 12));
    TestBed.inject(Today).refresh();
    const third = await buy('Mayorista', mug.id, plate.id);
    const screen = await TestScreen.open(PurchaseList);
    const listed = () => screen.texts('tbody td:first-child');
    return { screen, purchases, listed, first, second, third };
  }

  const date = (which: number) => `label:nth-of-type(${which}) input`;

  it('says how to start without any purchase', async () => {
    const screen = await TestScreen.open(PurchaseList);
    expect(screen.text()).toContain('Aún no hay entradas');
  });

  it('lists them from newest to oldest and adds them up, without the canceled ones', async () => {
    const { screen, purchases, listed, first, second, third } = await prepare();
    expect(listed()).toEqual([third.folio, second.folio, first.folio]);
    expect(screen.texts()[0]).toContain('Taza y 1 más');
    const summary = () => screen.texts('[appSummaryItem]');
    expect(summary()[0]).toContain('$20.00');
    expect(summary()[0]).toContain('1 entrada');
    expect(summary()[1]).toContain('$30.00');
    expect(summary()[2]).toContain('$40.00');
    await purchases.cancel(second.id);
    await screen.settle();
    expect(summary()[1]).toContain('$20.00');
    expect(screen.texts()[1]).toContain('Cancelada');
  });

  it('finds them by supplier, product or date', async () => {
    const { screen, listed, first, second, third } = await prepare();
    await screen.write('input[type=search]', 'fabrica');
    expect(listed()).toEqual([second.folio]);
    await screen.write('input[type=search]', 'taza');
    expect(listed()).toEqual([third.folio, first.folio]);
    await screen.write(date(2), '2026-12-01');
    expect(listed()).toEqual([first.folio]);
    await screen.write(date(1), '2026-11-21');
    expect(screen.text()).toContain('Ninguna entrada coincide');
    await screen.press('Quitar filtros');
    expect(listed()).toHaveLength(3);
  });
});
