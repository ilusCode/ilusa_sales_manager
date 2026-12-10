import { formatCurrency, formatDate, formatNumber } from '@angular/common';
import { PdfRow } from '../downloads/pdf';
import {
  BLANK,
  centered,
  COLUMNS,
  labeled,
  SEPARATOR,
  spread,
  Ticket,
  wrap,
} from '../downloads/ticket';
import {
  countItems,
  amount,
  amountPaid,
  amountReturned,
  netSale,
  subtract,
  balance,
  paymentText,
  Sale,
} from './sale';

/** A sale's receipt. */
export function saleTicket(sale: Sale, locale: string): Ticket {
  const money = (amount: number) => formatCurrency(amount, locale, '$', 'MXN');
  const numberText = (value: number) => formatNumber(value, locale);

  const rows: PdfRow[] = [
    ...centered('ILUSIA VENTAS', true),
    ...centered('Comprobante de venta'),
    ...(sale.canceledAt ? [BLANK, ...centered('*** VENTA CANCELADA ***', true)] : []),
    BLANK,
    ...spread('Folio', sale.folio),
    ...spread('Fecha', formatDate(sale.date, 'd MMM y, h:mm a', locale)),
    ...(sale.customer ? labeled('Cliente', sale.customer.name) : []),
    ...spread('Forma de pago', paymentText(sale)),
    SEPARATOR,
    ...sale.lines.flatMap((l) => [
      ...wrap(l.name).map((text) => ({ text })),
      ...spread(`  ${numberText(l.quantity)} x ${money(l.price)}`, money(amount(l))),
    ]),
    SEPARATOR,
    ...spread('Artículos', numberText(countItems(sale.lines))),
    ...(sale.discount
      ? [
          ...spread('Subtotal', money(subtract(sale.total, -sale.discount.amount))),
          ...wrap(`Descuento: ${sale.discount.name}`).map((text) => ({ text })),
          ...spread('', `-${money(sale.discount.amount)}`),
        ]
      : []),
    ...spread('TOTAL', money(sale.total), true),
    ...(sale.returns?.length
      ? [
          ...spread('Devolución', money(-amountReturned(sale))),
          ...spread('Total final', money(netSale(sale)), true),
        ]
      : []),
    ...(sale.received === undefined
      ? []
      : [
          ...spread('Pago recibido', money(sale.received)),
          ...spread('Cambio', money(subtract(sale.received, sale.total))),
        ]),
    ...(sale.paymentMethod === 'pending' && !sale.canceledAt
      ? [
          ...spread('Pagado', money(amountPaid(sale))),
          ...spread('Saldo pendiente', money(balance(sale)), true),
          ...(sale.dueDate && balance(sale) > 0
            ? spread('Pagar antes del', formatDate(sale.dueDate, 'd MMM y', locale))
            : []),
        ]
      : []),
    SEPARATOR,
    ...centered('¡Gracias por tu compra!'),
    ...centered('Sin validez fiscal'),
  ];
  return {
    title: `Comprobante ${sale.folio}`,
    fileName: `comprobante-${sale.folio}.pdf`,
    subject: `de la venta ${sale.folio}`,
    columns: COLUMNS,
    rows,
  };
}
