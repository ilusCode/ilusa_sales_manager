import { createPdf } from '../downloads/pdf';
import { Sale } from './sale';
import { saleTicket } from './sale-ticket';

const sale: Sale = {
  id: '1',
  folio: 'V-0007',
  date: '2026-12-09T18:00:00.000Z',
  paymentMethod: 'cash',
  total: 119.8,
  received: 200,
  lines: [
    {
      productId: 'a',
      sku: 'HOG-001',
      name: 'Lámpara (grande) con un nombre muy largo que no cabe en un solo renglón',
      price: 59.9,
      cost: 10,
      quantity: 2,
    },
  ],
};

describe('receipt', () => {
  it('includes the sale data without exceeding the width', () => {
    const { rows, columns } = saleTicket(sale, 'en-US');
    const texts = rows.map((r) => r.text);
    expect(Math.max(...texts.map((t) => t.length))).toBeLessThanOrEqual(columns);
    const hasRow = (start: string, end: string) =>
      expect(texts.some((t) => t.trim().startsWith(start) && t.endsWith(end))).toBe(true);
    hasRow('Folio', 'V-0007');
    hasRow('2 x $59.90', '$119.80');
    hasRow('TOTAL', '$119.80');
    hasRow('Cambio', '$80.20');
    expect(texts.join()).not.toContain('CANCELADA');
  });

  it('includes the customer even if the name is long', () => {
    const textsOf = (name: string) =>
      saleTicket({ ...sale, customer: { id: 'c', name } }, 'en-US').rows.map((r) => r.text);
    expect(textsOf('Ana López')).toContain('Cliente' + 'Ana López'.padStart(29));
    const texts = textsOf('Distribuidora Comercial de Papelería y Regalos del Norte');
    expect(Math.max(...texts.map((t) => t.length))).toBeLessThanOrEqual(36);
    expect(texts.join(' ')).toContain('Cliente: Distribuidora Comercial de Papelería y Regalos');
    expect(saleTicket(sale, 'en-US').rows.some((r) => r.text.includes('Cliente'))).toBe(false);
  });

  it('shows the balance of a pending sale', () => {
    const { rows } = saleTicket(
      {
        ...sale,
        paymentMethod: 'pending',
        received: undefined,
        payments: [{ id: 'p', date: sale.date, amount: 20, paymentMethod: 'cash' }],
      },
      'en-US',
    );
    const texts = rows.map((r) => r.text.replace(/\s+/g, ' '));
    expect(texts).toContain('Forma de pago Pendiente de pago');
    expect(texts).toContain('Pagado $20.00');
    expect(texts).toContain('Saldo pendiente $99.80');
  });

  it('tells if the sale was canceled', () => {
    const { rows } = saleTicket({ ...sale, canceledAt: sale.date }, 'en-US');
    expect(rows.some((r) => r.text.includes('VENTA CANCELADA'))).toBe(true);
  });

  it('the PDF escapes parentheses and its index points to every object', () => {
    const bytes = createPdf({ ...saleTicket(sale, 'en-US'), title: 'Café 🎧' });
    const pdf = checkIndex(bytes, 7);
    expect(pdf).toContain('L\xE1mpara \\(grande\\)');
    expect(pdf).toContain('(Caf\xE9 ?)');
  });

  it('the PDF includes the logo', () => {
    const jpeg = Uint8Array.of(0xff, 0xd8, 0, 10, 0xff, 0xd9);
    const logo = { jpeg, width: 20, height: 10 };
    const pdf = checkIndex(createPdf({ ...saleTicket(sale, 'en-US'), logo }), 8);
    expect(pdf).toContain('/Length 6 >>\nstream\n\xFF\xD8\0\n\xFF\xD9\nendstream');
    expect(pdf).toContain('/Logo Do');
  });

  function checkIndex(bytes: Uint8Array, objects: number): string {
    const pdf = String.fromCharCode(...bytes);
    const positions = [...pdf.matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    expect(positions.length).toBe(objects);
    positions.forEach((p, i) => expect(pdf.slice(p).startsWith(`${i + 1} 0 obj`)).toBe(true));
    return pdf;
  }
});
