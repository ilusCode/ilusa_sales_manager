import { formatCurrency, formatDate } from '@angular/common';
import { amount } from '../sales/sale';
import { atTime, timeText } from './delivery';
import { amountDeposited, Order, orderBalance } from './order';

/** The message to remind a customer of a delivery that is today or tomorrow. */
export function deliveryReminder(order: Order, locale: string, now: string): string {
  const today = now.slice(0, 10);
  const { customer, folio, deliveryDate = today, deliveryTime } = order;
  const left = orderBalance(order);
  const when = deliveryDate === today ? 'hoy' : 'mañana';
  return (
    `Hola, ${customer.name}. Te escribimos de Ilusia Ventas para recordarte que ${when}, ` +
    `${formatDate(deliveryDate, "d 'de' MMMM", locale)}, ` +
    (deliveryTime ? `${atTime(deliveryTime, locale)}, ` : '') +
    `se entrega tu pedido ${folio}. ` +
    (left > 0 ? `Falta por pagar ${formatCurrency(left, locale, '$', 'MXN')}. ` : '') +
    '¿Nos confirmas que podrás recibirlo? ¡Gracias!'
  );
}

/** The message to confirm an order to its customer, or to tell them that it is ready. */
export function orderMessage(order: Order, locale: string): string {
  const { customer, folio, lines, discount, total, deliveryDate, deliveryTime, readyAt } = order;
  const money = (amount: number) => formatCurrency(amount, locale, '$', 'MXN');
  const left = orderBalance(order);
  const greeting = `Hola, ${customer.name}. Te escribimos de Ilusia Ventas`;
  if (readyAt) {
    return (
      `${greeting}: tu pedido ${folio} ya está listo. ` +
      (left > 0 ? `Falta por pagar ${money(left)}. ` : '') +
      '¡Gracias!'
    );
  }
  const deposited = amountDeposited(order);
  return [
    `${greeting} para confirmar tu pedido ${folio}:`,
    ...lines.map((l) => `• ${l.quantity} × ${l.name}: ${money(amount(l))}`),
    discount && `Descuento: -${money(discount.amount)}`,
    `Total: ${money(total)}`,
    deposited && `Anticipo: ${money(deposited)}`,
    deposited && `Falta por pagar: ${money(left)}`,
    deliveryDate &&
      `Entrega: ${formatDate(deliveryDate, "d 'de' MMMM 'de' y", locale)}` +
        (deliveryTime ? `, ${timeText(deliveryTime, locale)}` : ''),
    '¡Gracias!',
  ]
    .filter(Boolean)
    .join('\n');
}
