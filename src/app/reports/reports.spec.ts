import { TestBed } from '@angular/core/testing';
import { CashService } from '../cash/cash.service';
import { open, TestApi } from '../data/test-api';
import { addCustomer, addProduct } from '../data/test-data';
import { TestDownloads } from '../data/test-downloads';
import { TestScreen } from '../data/test-screen';
import { NotificationsService } from '../notifications/notifications.service';
import { PurchasesService } from '../purchases/purchases.service';
import { SalesService } from '../sales/sales.service';
import { Today } from '../today.service';
import { Bucket } from './report';
import { ReportsPage } from './reports';
import { niceStep, SalesChart } from './sales-chart';

describe('ReportsPage', () => {
  let downloads: TestDownloads;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 5, 12) });
    downloads = new TestDownloads();
    await open(new TestApi());
  });
  afterEach(() => {
    downloads.stop();
    vi.useRealTimers();
  });

  /**
   * In November, Ana bought $40. In December, up to today, the 15th, she bought $60, half of it
   * owed; $15 were spent and $24 of merchandise was bought.
   */
  async function prepare() {
    const sales = TestBed.inject(SalesService);
    const { id: customerId } = await addCustomer();
    const { id: productId } = await addProduct();
    const sell = (quantity: number, paymentMethod: 'cash' | 'pending') =>
      sales.record({ customerId, lines: [{ productId, quantity }], paymentMethod });
    await sell(2, 'cash');
    vi.setSystemTime(new Date(2026, 11, 2, 12));
    const owed = await sell(3, 'pending');
    await sales.recordPayment(owed.id, 30, 'card');
    await TestBed.inject(CashService).addExpense({ description: 'Bolsas', amount: 15 });
    vi.setSystemTime(new Date(2026, 11, 15, 12));
    TestBed.inject(Today).refresh();
    await TestBed.inject(PurchasesService).record({
      supplier: 'Mayorista',
      lines: [{ productId, quantity: 2, cost: 12 }],
      paidWithCash: false,
    });
    const screen = await TestScreen.open(ReportsPage);
    const summary = (name: string) =>
      screen.texts('[appSummaryItem]').find((t) => t.startsWith(name));
    return { screen, summary, customerId };
  }

  it('shows this month, compared with the days before', async () => {
    const { screen, summary, customerId } = await prepare();
    expect(summary('Ventas')).toContain('$60.00');
    // $60 sold, less $30 they cost and $15 spent.
    expect(summary('Ganancia')).toContain('$15.00');
    expect(summary('Ganancia')).toContain('Margen de 25%');
    expect(summary('Gastos')).toContain('1 gasto');
    expect(summary('Compras de mercancía')).toContain('$24.00');
    expect(summary('Por cobrar')).toContain('$30.00');
    expect(screen.text('.money, section:nth-of-type(2)')).toContain('Dinero');
    expect(screen.texts().some((r) => r.startsWith('Taza 3 $60.00 $30.00'))).toBe(true);
    expect(screen.texts().some((r) => r.startsWith('Mayorista 1 2 $24.00'))).toBe(true);
    expect(screen.texts().some((r) => r.startsWith('Bolsas'))).toBe(true);
    expect(screen.element.querySelector(`a[href="/customers/${customerId}"]`)).not.toBeNull();
    expect(screen.element.querySelector('app-sales-chart')).not.toBeNull();
  });

  it('changes the period, and says how it compares with the previous one', async () => {
    const { screen, summary } = await prepare();
    await screen.write('select', 'lastMonth');
    expect(summary('Ventas')).toContain('$40.00');
    expect(screen.text()).toContain('No hubo gastos en este periodo.');
    expect(screen.text()).toContain('No se compró mercancía en este periodo.');
    await screen.write('select', 'last30');
    expect(summary('Ventas')).toContain('50% más que el periodo anterior');
    await screen.write('select', 'today');
    expect(summary('Ventas')).toContain('$0.00');
    expect(screen.text()).toContain('No se vendieron productos en este periodo.');
    expect(screen.text()).toContain('Ninguna venta del periodo tiene cliente registrado.');
    expect(screen.text()).toContain('Vendido por día');
  });

  it('takes any dates, and keeps them in order', async () => {
    const { screen, summary } = await prepare();
    const from = 'label:nth-of-type(1) input';
    const to = 'label:nth-of-type(2) input';
    const choice = () => screen.field('select').value;
    await screen.write('select', 'custom');
    expect(screen.field(from).value).toBe('2026-12-01');
    await screen.write('select', 'month');
    await screen.write(from, '2026-11-01');
    expect(choice()).toBe('custom');
    expect(summary('Ventas')).toContain('$100.00');
    const end = screen.field(to).value;
    await screen.write(to, '2026-10-31');
    expect(screen.field(from).value).toBe('2026-10-31');
    expect(end >= '2026-12-15').toBe(true);
    await screen.write(from, '2026-12-20');
    expect(screen.field(to).value).toBe('2026-12-20');
    await screen.write(from, '');
    await screen.write(to, '');
    expect(screen.text()).toContain('No se vendieron productos');
  });

  it('downloads it for Excel', async () => {
    const { screen } = await prepare();
    const notice = () => TestBed.inject(NotificationsService).current();
    await screen.write('select', 'today');
    await screen.press('Descargar en Excel');
    expect(downloads.files[0].name).toBe('reporte-2026-12-15.xlsx');
    expect(await downloads.text()).toMatch(/^PK/);
    expect(notice()).toContain('Reporte descargado en Excel');
    await screen.write('select', 'lastMonth');
    await screen.press('Descargar en Excel');
    expect(downloads.files[1].name).toBe('reporte-2026-11-01-a-2026-11-30.xlsx');
    downloads.broken = true;
    await screen.press('Descargar en Excel');
    expect(notice()).toContain('No se pudo crear el archivo');
  });

  it('prints it', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    const screen = await TestScreen.open(ReportsPage);
    await screen.press('Imprimir o guardar en PDF');
    expect(print).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });
});

describe('SalesChart', () => {
  const bucket = (key: string, sales: number): Bucket => ({
    key,
    count: 1,
    sales,
    cost: 0,
    expenses: 0,
    profit: sales / 2,
  });
  const show = (size: string, ...buckets: Bucket[]) =>
    TestScreen.open(SalesChart, { buckets, size, title: 'Vendido' });

  it('says what each bar is, for who cannot see it', async () => {
    const screen = await show('day', bucket('2026-12-01', 100), bucket('2026-12-02', 50));
    expect(screen.element.innerHTML).toContain('vendido $50.00, ganancia $25.00');
    expect(screen.text()).toContain('$100');
    expect(screen.text()).toContain('1 Dec');
  });

  it('names the months and the years, and shortens large amounts', async () => {
    const months = await show('month', bucket('2026-11', 50_000), bucket('2026-12', 20_000));
    expect(months.text()).toContain('Nov 26');
    expect(months.text()).toContain('$60K');
    const years = await show('year', bucket('2025', 10), bucket('2026', 20));
    expect(years.text()).toContain('2025');
  });

  it('draws nothing without sales', async () => {
    const screen = await show('day', bucket('2026-12-01', 0));
    expect(screen.element.innerHTML).not.toContain('ganancia');
  });

  it('rounds the steps of its scale', () => {
    expect([4, 7, 9, 18, 35, 100, 1000].map(niceStep)).toEqual([1, 2, 2.5, 5, 10, 25, 250]);
  });
});
