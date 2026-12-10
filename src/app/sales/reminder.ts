import { formatCurrency, formatDate } from '@angular/common';
import { balance, Sale, sum } from './sale';

/** The message to ask a customer to pay what is left of those sales. */
export function reminderText(sales: Sale[], locale: string, today: string): string {
  const money = (amount: number) => formatCurrency(amount, locale, '$', 'MXN');
  const due = ({ dueDate }: Sale) =>
    dueDate
      ? `${dueDate < today ? 'venció' : 'vence'} el ${formatDate(dueDate, "d 'de' MMMM 'de' y", locale)}`
      : '';
  const greeting = `Hola, ${sales[0].customer?.name ?? ''}. Te escribimos de Ilusia Ventas`;
  if (sales.length === 1) {
    const [sale] = sales;
    const detail = due(sale) && `, que ${due(sale)}`;
    return (
      `${greeting} para recordarte que falta por pagar ${money(balance(sale))} ` +
      `de tu compra ${sale.folio}${detail}. ¡Gracias!`
    );
  }
  return [
    `${greeting} para recordarte lo que falta por pagar:`,
    ...sales.map((s) => `• ${s.folio}: ${money(balance(s))}${due(s) && ` (${due(s)})`}`),
    `Total: ${money(sum(sales.map(balance)))}`,
    '¡Gracias!',
  ].join('\n');
}

/** Opens WhatsApp with the message already written; it still has to be sent. */
export function whatsAppUrl(phone: string, text: string): string {
  return `https://wa.me/52${phone}?text=${encodeURIComponent(text)}`;
}
