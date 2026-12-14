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
import { amount, countItems, discountText, subtract, unitPrice } from '../sales/sale';
import { timeText } from './delivery';
import {
  amountDeposited,
  amountLeftDeposited,
  deliveredQuantity,
  isOpen,
  Order,
  orderBalance,
} from './order';

/** An order's receipt. */
export function orderTicket(order: Order, locale: string): Ticket {
  const { folio, customer, lines, total, discount, deliveryDate, deliveryTime, notes } = order;
  const money = (amount: number) => formatCurrency(amount, locale, '$', 'MXN');
  const numberText = (value: number) => formatNumber(value, locale);
  const dayText = (day: string) => formatDate(day, 'd MMM y', locale);

  const rows: PdfRow[] = [
    ...centered('Comprobante de pedido'),
    ...(order.cancellation ? [BLANK, ...centered('*** PEDIDO CANCELADO ***', true)] : []),
    BLANK,
    ...spread('Folio', folio),
    ...spread('Fecha', formatDate(order.date, 'd MMM y, h:mm a', locale)),
    ...labeled('Cliente', customer.name),
    ...(deliveryDate ? spread('Fecha de entrega', dayText(deliveryDate)) : []),
    ...(deliveryTime ? spread('Hora de entrega', timeText(deliveryTime, locale)) : []),
    ...(order.delivery ? spread('Entregado', dayText(order.delivery.date)) : []),
    ...(isOpen(order) && order.deliveries?.length
      ? [BLANK, ...centered('*** ENTREGADO EN PARTE ***', true)]
      : []),
    SEPARATOR,
    ...lines.flatMap((l) => {
      const handed = order.deliveries?.length ? deliveredQuantity(order, l.productId) : 0;
      return [
        ...wrap(l.name).map((text) => ({ text })),
        ...spread(`  ${numberText(l.quantity)} x ${money(unitPrice(l))}`, money(amount(l))),
        ...(l.discount ? [{ text: `  Descuento: -${money(l.discount)} c/u` }] : []),
        ...(handed ? [{ text: `  Entregado: ${numberText(handed)}` }] : []),
      ];
    }),
    SEPARATOR,
    ...spread('Artículos', numberText(countItems(lines))),
    ...(discount
      ? [
          ...spread('Subtotal', money(subtract(total, -discount.amount))),
          ...wrap(discountText(discount)).map((text) => ({ text })),
          ...spread('', `-${money(discount.amount)}`),
        ]
      : []),
    ...spread('TOTAL', money(total), true),
    ...(order.deposits?.length && !order.deliveries?.length
      ? spread('Anticipo', money(amountDeposited(order)))
      : []),
    ...(isOpen(order) && order.deliveries?.length && amountLeftDeposited(order)
      ? spread('Anticipo sin usar', money(amountLeftDeposited(order)))
      : []),
    ...(order.deliveries?.length
      ? [
          SEPARATOR,
          ...centered('Entregas'),
          ...order.deliveries.flatMap((d) =>
            spread(`${dayText(d.date)} · ${d.sale.folio}`, money(d.amount)),
          ),
        ]
      : []),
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
