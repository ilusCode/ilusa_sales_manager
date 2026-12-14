import { formatCurrency, formatDate } from '@angular/common';
import { dueDay, nextInstallment } from './installments';
import { balance, Sale, subtract, sum } from './sale';

/** The message to ask a customer to pay what is left of those sales. */
export function reminderText(sales: Sale[], locale: string, today: string): string {
  const money = (amount: number) => formatCurrency(amount, locale, '$', 'MXN');
  const due = (sale: Sale) => {
    const day = dueDay(sale);
    if (!day) return '';
    const next = nextInstallment(sale);
    const what = next
      ? `el pago ${next.number} de ${sale.installments}, de ${money(subtract(next.amount, next.paid))}, `
      : '';
    return `${what}${day < today ? 'venció' : 'vence'} el ${formatDate(day, "d 'de' MMMM 'de' y", locale)}`;
  };
  const greeting = `Hola, ${sales[0].customer?.name ?? ''}. Te escribimos de Ilusia`;
  if (sales.length === 1) {
    const [sale] = sales;
    const detail = due(sale) && (sale.installments ? `; ${due(sale)}` : `, que ${due(sale)}`);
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
