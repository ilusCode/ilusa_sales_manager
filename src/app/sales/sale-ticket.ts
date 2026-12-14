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
  discountText,
  amount,
  amountPaid,
  amountReturned,
  netSale,
  subtract,
  balance,
  paidWith,
  paymentText,
  Sale,
  SALE_PAYMENT_METHODS,
  sum,
  toCents,
  unitPrice,
} from './sale';
import { installments } from './installments';

/** A sale's receipt. */
export function saleTicket(sale: Sale, locale: string): Ticket {
  const money = (amount: number) => formatCurrency(amount, locale, '$', 'MXN');
  const numberText = (value: number) => formatNumber(value, locale);

  const rows: PdfRow[] = [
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
      ...spread(`  ${numberText(l.quantity)} x ${money(unitPrice(l))}`, money(amount(l))),
      ...(l.discount ? [{ text: `  Descuento: -${money(l.discount)} c/u` }] : []),
    ]),
    SEPARATOR,
    ...spread('Artículos', numberText(countItems(sale.lines))),
    ...(sale.discount
      ? [
          ...spread('Subtotal', money(subtract(sale.total, -sale.discount.amount))),
          ...wrap(discountText(sale.discount)).map((text) => ({ text })),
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
    // Paid with several methods: how much with each one.
    ...(sale.paymentMethod === 'pending' &&
    !sale.canceledAt &&
    balance(sale) === 0 &&
    !!sale.payments?.length
      ? paidWith(sale).flatMap((method) =>
          spread(
            SALE_PAYMENT_METHODS[method],
            money(
              sum(
                (sale.payments ?? [])
                  .filter((p) => p.paymentMethod === method)
                  .map((p) => p.amount),
              ),
            ),
          ),
        )
      : []),
    ...(sale.paymentMethod === 'pending' && !sale.canceledAt && balance(sale) > 0
      ? [
          ...spread('Pagado', money(amountPaid(sale))),
          ...spread('Saldo pendiente', money(balance(sale)), true),
          ...(sale.dueDate && balance(sale) > 0
            ? spread('Pagar antes del', formatDate(sale.dueDate, 'd MMM y', locale))
            : []),
          // Each monthly payment, with what is left of it.
          ...installments(sale).flatMap((i) =>
            spread(
              `Pago ${i.number} · ${formatDate(i.date, 'd MMM y', locale)}`,
              toCents(i.paid) >= toCents(i.amount) ? 'Pagado' : money(subtract(i.amount, i.paid)),
            ),
          ),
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
