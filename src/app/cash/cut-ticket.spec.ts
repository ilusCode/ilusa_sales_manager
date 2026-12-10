import { DayCut, Expense } from './cash-cut';
import { cutTicket } from './cut-ticket';

const cut: DayCut = {
  day: '2026-12-09',
  closed: true,
  totals: {
    sales: { cash: 500, card: 0, transfer: 876 },
    payments: { cash: 100, card: 0, transfer: 0 },
    refunds: { cash: 0, card: 0, transfer: 50 },
    expenses: 45.5,
    salesCount: 5,
    owed: 1089.98,
  },
};
const expenses: Expense[] = [
  {
    id: 'e',
    date: '',
    description: 'Bolsas para los envíos de toda la semana y cinta',
    amount: 45.5,
  },
];

function textsOf(changes: Partial<DayCut> = {}): string[] {
  const { rows, columns } = cutTicket({ ...cut, ...changes }, expenses, 'en-US');
  expect(Math.max(...rows.map((r) => r.text.length))).toBeLessThanOrEqual(columns);
  return rows.map((r) => r.text.replace(/\s+/g, ' ').trim());
}

describe('cutTicket', () => {
  it('includes what came in and went out', () => {
    const texts = textsOf();
    for (const text of [
      'Ventas del día 5',
      'Efectivo $554.50',
      'Pagos de pendientes $100.00',
      'Gastos -$45.50',
      'Tarjeta $0.00',
      'Transferencia $826.00',
      'Ventas canceladas -$50.00',
      'TOTAL $1,380.50',
      'semana y cinta $45.50',
      'Debe haber en efectivo $554.50',
      'Efectivo contado Sin contar',
    ]) {
      expect(texts).toContain(text);
    }
    expect(texts.join()).not.toContain('EN CURSO');
  });

  it('tells whether the cash matches', () => {
    expect(textsOf({ counted: 554.5 })).toContain('Diferencia $0.00');
    expect(textsOf({ counted: 550 })).toContain('Faltan $4.50');
    expect(textsOf({ counted: 560 })).toContain('Sobran $5.50');
  });

  it('tells if the day is not over', () => {
    expect(textsOf({ closed: false })).toContain('*** DÍA EN CURSO ***');
  });
});
