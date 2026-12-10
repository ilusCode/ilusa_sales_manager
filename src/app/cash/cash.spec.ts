import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../data/test-api';
import { HistoryService } from '../history/history.service';
import { Sale } from '../sales/sale';
import { activeDays, cashDifference, dayTotals, Expense, netOf, netTotal } from './cash-cut';
import { CashService } from './cash.service';

const base = { id: '', folio: '', lines: [], total: 100, paymentMethod: 'cash' } as const;
const at = (day: string, time = '12:00') => new Date(`${day}T${time}`).toISOString();

const sales: Sale[] = [
  { ...base, lines: [], date: at('2026-12-01', '00:00'), total: 10.1 },
  { ...base, lines: [], date: at('2026-12-01', '23:59'), total: 20.2 },
  { ...base, lines: [], date: at('2026-12-01'), paymentMethod: 'card', total: 50 },
  // Canceled the next day.
  { ...base, lines: [], date: at('2026-12-01'), total: 7, canceledAt: at('2026-12-02') },
  {
    ...base,
    lines: [],
    date: at('2026-12-01'),
    paymentMethod: 'pending',
    payments: [
      { id: 'a', date: at('2026-12-01'), amount: 30, paymentMethod: 'cash' },
      { id: 'b', date: at('2026-12-03'), amount: 25, paymentMethod: 'transfer' },
    ],
  },
];
const expenses: Expense[] = [
  { id: 'e', date: at('2026-12-01'), description: 'Envío', amount: 5.3 },
];

describe('dayTotals', () => {
  it('adds up what came in and went out each day', () => {
    expect(activeDays(sales, expenses)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);

    const first = dayTotals('2026-12-01', sales, expenses);
    expect(first).toEqual({
      sales: { cash: 37.3, card: 50, transfer: 0 },
      payments: { cash: 30, card: 0, transfer: 0 },
      refunds: { cash: 0, card: 0, transfer: 0 },
      expenses: 5.3,
      salesCount: 4,
      owed: 45,
    });
    expect([netOf(first, 'cash'), netOf(first, 'card'), netTotal(first)]).toEqual([62, 50, 112]);

    const second = dayTotals('2026-12-02', sales, expenses);
    expect([second.salesCount, netOf(second, 'cash')]).toEqual([0, -7]);
    expect(netOf(dayTotals('2026-12-03', sales, expenses), 'transfer')).toBe(25);
  });

  it('returns what was paid of a canceled pending sale', () => {
    const canceled = [{ ...sales[4], canceledAt: at('2026-12-03') }];
    const totals = dayTotals('2026-12-03', canceled, []);
    expect(totals.refunds).toEqual({ cash: 30, card: 0, transfer: 25 });
    expect([netOf(totals, 'cash'), netOf(totals, 'transfer')]).toEqual([-30, 0]);
  });
});

describe('returns', () => {
  it('take the money out the day they are made', () => {
    const line = { date: at('2026-12-05'), lines: [], restocked: true } as const;
    const returned: Sale = {
      ...base,
      lines: [],
      date: at('2026-12-01'),
      paymentMethod: 'card',
      returns: [{ ...line, id: 'r', lines: [], amount: 40, paymentMethod: 'cash' }],
    };
    expect(activeDays([returned], [])).toEqual(['2026-12-01', '2026-12-05']);
    expect(netTotal(dayTotals('2026-12-01', [returned], []))).toBe(100);
    expect(dayTotals('2026-12-05', [returned], []).refunds).toEqual({
      cash: 40,
      card: 0,
      transfer: 0,
    });
  });
});

describe('CashService', () => {
  let api: TestApi;

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-03T20:00') });
    api = new TestApi();
    api.data.sales = structuredClone(sales);
    await open(api);
  });
  afterEach(() => vi.useRealTimers());

  it('closes the days that are over, only once', async () => {
    const cash = TestBed.inject(CashService);
    await cash.closeDays();
    await cash.closeDays();
    expect(api.data.cashCuts.map((c) => c.id)).toEqual(['2026-12-01', '2026-12-02']);
    expect(api.revision).toBe(1);
    expect(cash.days().map((c) => [c.day, c.closed])).toEqual([
      ['2026-12-03', false],
      ['2026-12-02', true],
      ['2026-12-01', true],
    ]);
    expect(
      TestBed.inject(HistoryService)
        .entries()
        .map((m) => m.type),
    ).toEqual(['cashCut', 'cashCut']);

    vi.setSystemTime(new Date('2026-12-04T00:00'));
    await cash.closeDays();
    expect(api.data.cashCuts.at(-1)).toMatchObject({
      id: '2026-12-03',
      totals: { payments: { transfer: 25 } },
    });
  });

  it('keeps the totals of a closed day', async () => {
    await TestBed.inject(CashService).closeDays();
    api.data.sales = [];
    await open(api);
    expect(netTotal(TestBed.inject(CashService).get('2026-12-01')!.totals)).toBe(117.3);
  });

  it('compares the cash with what was counted', async () => {
    const cash = TestBed.inject(CashService);
    const difference = (day: string) => cashDifference(cash.get(day)!);
    expect(difference('2026-12-01')).toBeUndefined();
    await cash.count('2026-12-01', 60);
    await cash.closeDays();
    expect(difference('2026-12-01')).toBe(-7.3);
    await cash.count('2026-12-01', 67.3);
    expect(difference('2026-12-01')).toBe(0);
    expect(cash.get('2026-12-01')?.closed).toBe(true);
    await expect(cash.count('2026-12-01', NaN)).rejects.toThrow();
    await expect(cash.count('2026-12-01', -1)).rejects.toThrow();
  });

  it('expenses can be changed and removed', async () => {
    const cash = TestBed.inject(CashService);
    await expect(cash.addExpense({ description: ' ', amount: 5 })).rejects.toThrow();
    await expect(cash.addExpense({ description: 'Bolsas', amount: 0 })).rejects.toThrow();
    await cash.addExpense({ description: ' Bolsas ', amount: 12.5 });
    await cash.addExpense({ description: 'Envío', amount: 80 });
    const [first, second] = cash.expenses();
    expect(first.description).toBe('Bolsas');
    expect(netOf(cash.get('2026-12-03')!.totals, 'cash')).toBe(-92.5);
    await cash.updateExpense(second.id, { description: 'Envíos', amount: 80 });
    await cash.updateExpense(first.id, { description: 'Bolsas', amount: 20 });
    await cash.updateExpense(first.id, { description: 'Bolsas', amount: 20 });
    expect(netOf(cash.get('2026-12-03')!.totals, 'cash')).toBe(-100);
    const entries = TestBed.inject(HistoryService).entries();
    expect(entries.map((m) => m.type)).toEqual([
      'expenseAdded',
      'expenseAdded',
      'expenseUpdated',
      'expenseUpdated',
    ]);
    await expect(
      cash.updateExpense(first.id, { description: 'Bolsas', amount: -1 }),
    ).rejects.toThrow();
    await cash.removeExpense(first.id);
    vi.setSystemTime(new Date('2026-12-04T09:00'));
    await cash.closeDays();
    const cut = () => cash.get('2026-12-03')!;
    expect(cut()).toMatchObject({ closed: true, totals: { expenses: 80 } });

    // Once the day is over, its cash cut is corrected.
    await cash.updateExpense(second.id, { description: 'Envíos', amount: 75 });
    expect(cut()).toMatchObject({
      closed: true,
      totals: { expenses: 75, payments: { transfer: 25 } },
    });
    await cash.removeExpense(second.id);
    expect(api.data.cashCuts.find((c) => c.id === '2026-12-03')?.totals?.expenses).toBe(0);
  });
});
