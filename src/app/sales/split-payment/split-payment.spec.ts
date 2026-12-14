import { leftToPay, newRows, paidNowOf, PaymentRow, splitProblem } from './split-payment';

const rows = (...amounts: number[]): PaymentRow[] =>
  amounts.map((amount, i) => ({ paymentMethod: i ? 'card' : 'cash', amount }));

describe('split payment', () => {
  it('starts with cash and card when combined, and one empty amount when partial', () => {
    expect(newRows('combined').map((r) => r.paymentMethod)).toEqual(['cash', 'card']);
    expect(newRows('partial')).toHaveLength(1);
    expect(paidNowOf(newRows('combined'))).toEqual([]);
  });

  it('a combined payment must add up to exactly what is owed', () => {
    expect(splitProblem(rows(NaN, NaN), 100, 'combined')).toBe(
      'Escribe cuánto se paga con cada forma.',
    );
    expect(splitProblem(rows(60.1, NaN), 100, 'combined')).toBe('Todavía falta dinero.');
    expect(leftToPay(rows(60.1, NaN), 100)).toBe(39.9);
    expect(splitProblem(rows(60.1, 39.9), 100, 'combined')).toBe('');
    expect(splitProblem(rows(60, 50), 100, 'combined')).toBe('Las cantidades pasan del total.');
    expect(splitProblem(rows(100, 0), 100, 'combined')).toBe(
      'Escribe cantidades mayores que cero.',
    );
  });

  it('what is paid now of a pending sale must leave something owed', () => {
    expect(splitProblem(rows(NaN), 100, 'partial')).toBe('');
    expect(splitProblem(rows(40), 100, 'partial')).toBe('');
    expect(splitProblem(rows(100), 100, 'partial')).toContain('Pendiente de pago');
    expect(splitProblem(rows(-1), 100, 'partial')).toBe('Escribe cantidades mayores que cero.');
  });
});
