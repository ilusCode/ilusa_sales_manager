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
import { amount, countItems, subtract } from '../sales/sale';
import { timeText } from './delivery';
import { amountDeposited, isOpen, Order, orderBalance } from './order';

/** An order's receipt. */
export function orderTicket(order: Order, locale: string): Ticket {
  const { folio, customer, lines, total, discount, deliveryDate, deliveryTime, notes } = order;
  const money = (amount: number) => formatCurrency(amount, locale, '$', 'MXN');
  const numberText = (value: number) => formatNumber(value, locale);
  const dayText = (day: string) => formatDate(day, 'd MMM y', locale);

  const rows: PdfRow[] = [
    ...centered('ILUSIA VENTAS', true),
    ...centered('Comprobante de pedido'),
    ...(order.cancellation ? [BLANK, ...centered('*** PEDIDO CANCELADO ***', true)] : []),
    BLANK,
    ...spread('Folio', folio),
    ...spread('Fecha', formatDate(order.date, 'd MMM y, h:mm a', locale)),
    ...labeled('Cliente', customer.name),
    ...(deliveryDate ? spread('Fecha de entrega', dayText(deliveryDate)) : []),
    ...(deliveryTime ? spread('Hora de entrega', timeText(deliveryTime, locale)) : []),
    ...(order.delivery ? spread('Entregado', dayText(order.delivery.date)) : []),
    SEPARATOR,
    ...lines.flatMap((l) => [
      ...wrap(l.name).map((text) => ({ text })),
      ...spread(`  ${numberText(l.quantity)} x ${money(l.price)}`, money(amount(l))),
    ]),
    SEPARATOR,
    ...spread('Artículos', numberText(countItems(lines))),
    ...(discount
      ? [
          ...spread('Subtotal', money(subtract(total, -discount.amount))),
          ...wrap(`Descuento: ${discount.name}`).map((text) => ({ text })),
          ...spread('', `-${money(discount.amount)}`),
        ]
      : []),
    ...spread('TOTAL', money(total), true),
    ...(order.deposits?.length ? spread('Anticipo', money(amountDeposited(order))) : []),
    ...(isOpen(order) ? spread('Falta por pagar', money(orderBalance(order)), true) : []),
    ...(notes ? [SEPARATOR, ...wrap(`Notas: ${notes}`).map((text) => ({ text }))] : []),
    SEPARATOR,
    ...centered('¡Gracias por tu pedido!'),
    ...centered('Sin validez fiscal'),
  ];
  return {
    title: `Pedido ${folio}`,
    fileName: `pedido-${folio}.pdf`,
    subject: `del pedido ${folio}`,
    columns: COLUMNS,
    rows,
  };
}
