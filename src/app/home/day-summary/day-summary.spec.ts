import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Api } from '../../data/api';
import { TestApi } from '../../data/test-api';
import { Store } from '../../data/store.service';
import { InventoryService } from '../../inventory/inventory.service';
import { Order } from '../../orders/order';
import { Sale } from '../../sales/sale';
import { Today } from '../../today.service';
import { DaySummary } from './day-summary';

const sale = (id: string, date: string, data: Partial<Sale> = {}): Sale => ({
  id,
  folio: id,
  date: new Date(date).toISOString(),
  lines: [],
  total: 100.1,
  paymentMethod: 'cash',
  ...data,
});
const order = (folio: string, deliveryDate?: string, data: Partial<Order> = {}): Order => ({
  id: folio,
  folio,
  date: '2026-12-01T12:00:00.000Z',
  customer: { id: 'c', name: 'Ana' },
  lines: [],
  total: 60,
  ...(deliveryDate && { deliveryDate }),
  ...data,
});

describe('DaySummary', () => {
  const api = new TestApi();

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-11T12:00') });
    Object.assign(api, new TestApi());
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Api, useValue: api }],
    });
    await TestBed.inject(Store).load();
    TestBed.inject(Today).refresh();
  });
  afterEach(() => void vi.useRealTimers());

  async function cards(): Promise<string[]> {
    const fixture = TestBed.createComponent(DaySummary);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    return [...element.querySelectorAll('.card')].map((c) =>
      (c.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
  }

  it('tells when there is nothing yet', async () => {
    const [sold, orders, stock] = await cards();
    expect(sold).toContain('Aún no hay ventas');
    expect(orders).toContain('No hay entregas pendientes para hoy.');
    expect(stock).toContain('Todos los productos tienen suficiente existencia.');
  });

  it('adds up what was sold today', async () => {
    const store = TestBed.inject(Store);
    await store.save(() =>
      store.put('sales', [
        sale('V-1', '2026-12-10T23:59'),
        sale('V-2', '2026-12-11T00:00'),
        sale('V-3', '2026-12-11T11:00', { canceledAt: '2026-12-11T12:00:00.000Z' }),
        sale('V-4', '2026-12-11T11:30'),
      ]),
    );
    const [sold] = await cards();
    expect(sold).toContain('200.20');
    expect(sold).toContain('2 ventas');
  });

  it('lists the orders to deliver, with the late ones first', async () => {
    const store = TestBed.inject(Store);
    await store.save(() =>
      store.put('orders', [
        order('P-1', '2026-12-12'),
        order('P-2'),
        order('P-3', '2026-12-11'),
        order('P-4', '2026-12-11', { deliveryTime: '17:00' }),
        order('P-5', '2026-12-11', { deliveryTime: '09:00' }),
        order('P-6', '2026-12-09'),
        order('P-7', '2026-12-11', { delivery: { date: '', sale: { id: 's', folio: 'V-1' } } }),
      ]),
    );
    const [, orders] = await cards();
    expect(orders).toBe(
      'Pedidos por entregar hoy4P-6AnaAtrasadoP-5AnaAtrasadoP-4Ana5:00 PMVer 1 más',
    );
  });

  it('lists the products that are running out, with the fewest first', async () => {
    const inventory = TestBed.inject(InventoryService);
    const data = { category: 'Hogar', description: '', cost: 10, price: 20, minStock: 2 };
    for (const [name, stock] of [
      ['Taza', 2],
      ['Plato', 3],
      ['Vaso', 0],
      ['Olla', 1],
    ] as const) {
      await inventory.add({ ...data, name, stock });
    }
    const [, , stock] = await cards();
    expect(stock).toBe('Productos por agotarse3VasoAgotadoOllaQueda 1TazaQuedan 2');
  });
});
