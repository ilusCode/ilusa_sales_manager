import { formatCurrency, formatDate, formatNumber } from '@angular/common';
import { PdfRow } from '../downloads/pdf';
import { BLANK, centered, COLUMNS, SEPARATOR, spread, Ticket, wrap } from '../downloads/ticket';
import { PAYMENT_METHODS, PaymentMethod } from '../sales/sale';
import { cashDifference, DayCut, Expense, netOf, netTotal } from './cash-cut';

/** A day's cash cut, with the expenses of that day. */
export function cutTicket(
  cut: DayCut,
  expenses: Expense[],
  locale: string,
  now = new Date(),
): Ticket {
  const { day, closed, totals, counted } = cut;
  const money = (amount: number) => formatCurrency(amount, locale, '$', 'MXN');
  const dayText = formatDate(day, 'd MMM y', locale);

  /** What adds up to a payment method's total; nothing if it did not move. */
  const breakdown = (method: PaymentMethod): PdfRow[] => {
    const entries: [string, number][] = [
      ['Ventas', totals.sales[method]],
      ['Pagos de pendientes', totals.payments[method]],
      ['Ventas canceladas', -totals.refunds[method]],
      ['Gastos', method === 'cash' ? -totals.expenses : 0],
    ];
    return entries
      .filter(([, amount]) => amount)
      .flatMap(([name, amount]) => spread(`  ${name}`, money(amount)));
  };

  const difference = cashDifference(cut);
  const rows: PdfRow[] = [
    ...centered('ILUSIA VENTAS', true),
    ...centered('Corte de caja'),
    ...(closed ? [] : [BLANK, ...centered('*** DÍA EN CURSO ***', true)]),
    BLANK,
    ...spread('Día', dayText),
    ...(closed ? [] : spread('Hasta', formatDate(now, 'd MMM y, h:mm a', locale))),
    ...spread('Ventas del día', formatNumber(totals.salesCount, locale)),
    ...spread('Pendiente de pago', money(totals.owed)),
    SEPARATOR,
    ...(Object.entries(PAYMENT_METHODS) as [PaymentMethod, string][]).flatMap(([method, name]) => [
      ...spread(name, money(netOf(totals, method)), true),
      ...breakdown(method),
    ]),
    SEPARATOR,
    ...spread('TOTAL', money(netTotal(totals)), true),
    SEPARATOR,
    ...(expenses.length
      ? [
          ...centered('Gastos', true),
          ...expenses.flatMap(({ description, amount }) => {
            const lines = wrap(description);
            const last = lines.pop() ?? '';
            return [...lines.map((text) => ({ text })), ...spread(last, money(amount))];
          }),
          SEPARATOR,
        ]
      : []),
    ...spread('Debe haber en efectivo', money(netOf(totals, 'cash')), true),
    ...spread('Efectivo contado', counted === undefined ? 'Sin contar' : money(counted)),
    ...(difference === undefined
      ? []
      : difference === 0
        ? spread('Diferencia', money(0))
        : spread(difference < 0 ? 'Faltan' : 'Sobran', money(Math.abs(difference)), true)),
  ];
  return {
    title: `Corte del ${dayText}`,
    fileName: `corte-${day}.pdf`,
    subject: `del corte del ${dayText}`,
    columns: COLUMNS,
    rows,
  };
}
