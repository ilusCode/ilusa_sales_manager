import { open, TestApi } from '../data/test-api';
import { addCustomer } from '../data/test-data';
import { TestScreen } from '../data/test-screen';
import { Order } from './order';
import { deliveryReminder, orderMessage } from './order-message';
import { OrderMessageLink } from './order-message-link';
import { orderTicket } from './order-ticket';

/** Two mugs of $20 and a plate of $60, with $30 paid, for tomorrow at 5 p.m. */
const order: Order = {
  id: 'o1',
  folio: 'P-0001',
  date: '2026-12-15T12:00:00',
  customer: { id: 'c1', name: 'Ana' },
  lines: [
    { productId: 'mug', sku: 'HOG-001', name: 'Taza', price: 20, quantity: 2 },
    { productId: 'plate', sku: 'HOG-002', name: 'Plato', price: 60, quantity: 1 },
  ],
  total: 100,
  deposits: [{ id: 'd1', date: '2026-12-15T12:00:00', amount: 30, paymentMethod: 'cash' }],
  deliveryDate: '2026-12-16',
  deliveryTime: '17:00',
};

/** The same, with one of the mugs already delivered and charged to the deposit. */
const partly: Order = {
  ...order,
  deliveries: [
    {
      date: '2026-12-15T13:00:00',
      sale: { id: 's1', folio: 'V-0001' },
      lines: [{ productId: 'mug', quantity: 1 }],
      amount: 20,
      deposit: 20,
    },
  ],
};

const NOW = '2026-12-15T12:00';

describe('orderMessage', () => {
  it('confirms what was ordered, what was paid and when it is delivered', () => {
    expect(orderMessage(order, 'en-US').split('\n')).toEqual([
      'Hola, Ana. Te escribimos de Ilusia para confirmar tu pedido P-0001:',
      '• 2 × Taza: $40.00',
      '• 1 × Plato: $60.00',
      'Total: $100.00',
      'Anticipo: $30.00',
      'Falta por pagar: $70.00',
      expect.stringMatching(/^Entrega: 16 de December de 2026, 5:00/),
      '¡Gracias!',
    ]);
  });

  it('leaves out what it does not have, and adds its discount', () => {
    const { deposits: _, deliveryDate: __, deliveryTime: ___, ...plain } = order;
    const discount = { id: 'x', name: 'Mayoreo', amount: 10 };
    const text = orderMessage({ ...plain, total: 90, discount }, 'en-US');
    expect(text).toContain('Descuento: -$10.00\nTotal: $90.00\n¡Gracias!');
    expect(text).not.toContain('Anticipo');
    expect(text).not.toContain('Entrega');
  });

  it('only asks for what is left once part of it was delivered', () => {
    const text = orderMessage(partly, 'en-US');
    expect(text).toContain('para confirmar lo que falta de tu pedido P-0001:');
    expect(text).toContain('• 1 × Taza\n• 1 × Plato\nFalta por pagar: $70.00');
    expect(text).not.toContain('Total');
  });

  it('tells them it is ready', () => {
    const readyAt = '2026-12-15T12:00:00';
    expect(orderMessage({ ...order, readyAt }, 'en-US')).toBe(
      'Hola, Ana. Te escribimos de Ilusia: tu pedido P-0001 ya está listo. ' +
        'Falta por pagar $70.00. ¡Gracias!',
    );
    expect(orderMessage({ ...partly, readyAt }, 'en-US')).toContain('lo que falta de tu pedido');
  });
});

describe('deliveryReminder', () => {
  it('says whether it is today or tomorrow, the time and what is left to pay', () => {
    const text = deliveryReminder(order, 'en-US', NOW);
    expect(text).toContain('para recordarte que mañana, 16 de December, ');
    expect(text).toContain('se entrega tu pedido P-0001. Falta por pagar $70.00. ');
    expect(deliveryReminder(order, 'en-US', '2026-12-16T09:00')).toContain('que hoy, ');
  });

  it('says so if it is only what is left, and nothing about money if it is paid', () => {
    const { deliveryTime: _, ...rest } = partly;
    const paid = [{ ...order.deposits![0], amount: 100 }];
    const text = deliveryReminder({ ...rest, deposits: paid }, 'en-US', NOW);
    expect(text).toContain('16 de December, se entrega lo que falta de tu pedido P-0001. ¿Nos');
  });
});

describe('OrderMessageLink', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 15, 18) });
    await open(new TestApi());
  });
  afterEach(() => vi.useRealTimers());

  const show = async (phone: string, changes: Partial<Order> = {}) => {
    const { id } = await addCustomer({ phone });
    const customer = { id, name: 'Ana' };
    const screen = await TestScreen.open(OrderMessageLink, {
      order: { ...order, customer, ...changes },
    });
    return screen.element.querySelector('a');
  };

  it('offers what the order needs: a reminder, that it is ready, or to confirm it', async () => {
    const reminder = await show('5512345678');
    expect(reminder?.getAttribute('aria-label')).toBe('Recordar la entrega por WhatsApp a Ana');
    expect(reminder?.href).toContain('5512345678');
    expect(decodeURIComponent(reminder!.href)).toContain('para recordarte que mañana');
    const later = { deliveryDate: '2027-01-20' };
    const confirmed = await show('5512345678', later);
    expect(confirmed?.getAttribute('aria-label')).toContain('Confirmar por WhatsApp');
    const ready = await show('5512345678', { ...later, readyAt: '2026-12-15T12:00:00' });
    expect(ready?.getAttribute('aria-label')).toContain('Avisar por WhatsApp que está listo');
  });

  it('is hidden without a phone, or once the order is over', async () => {
    expect(await show('')).toBeNull();
    const cancellation = { date: '2026-12-15T12:00:00', refunded: true };
    expect(await show('5512345678', { cancellation })).toBeNull();
  });
});

describe('orderTicket', () => {
  const text = (o: Order) =>
    orderTicket(o, 'en-US')
      .rows.map((r) => r.text.replace(/\s+/g, ' ').trim())
      .join('\n');

  it('has what was ordered and what is left to pay', () => {
    const ticket = text({ ...order, notes: 'Para regalo' });
    expect(orderTicket(order, 'en-US').fileName).toBe('pedido-P-0001.pdf');
    for (const line of [
      'Folio P-0001',
      'Fecha de entrega 16 Dec 2026',
      '2 x $20.00 $40.00',
      'Artículos 3',
      'TOTAL $100.00',
      'Anticipo $30.00',
      'Falta por pagar $70.00',
      'Notas: Para regalo',
    ]) {
      expect(ticket).toContain(line);
    }
    expect(ticket).not.toContain('CANCELADO');
    expect(ticket).not.toContain('Entregas');
  });

  it('has what was already delivered, and the deposit not used yet', () => {
    const ticket = text(partly);
    expect(ticket).toContain('*** ENTREGADO EN PARTE ***');
    expect(ticket).toContain('Entregado: 1');
    expect(ticket).toContain('Anticipo sin usar $10.00');
    expect(ticket).toContain('15 Dec 2026 · V-0001 $20.00');
  });

  it('has its discounts', () => {
    const [mug, plate] = order.lines;
    const ticket = text({
      ...order,
      lines: [{ ...mug, discount: 5 }, plate],
      total: 80,
      discount: { id: 'x', name: 'Mayoreo', amount: 10 },
    });
    expect(ticket).toContain('2 x $15.00 $30.00');
    expect(ticket).toContain('Descuento: -$5.00 c/u');
    expect(ticket).toContain('Subtotal $90.00');
    expect(ticket).toContain('-$10.00');
  });

  it('says so if it was canceled or delivered, without anything left to pay', () => {
    const date = '2026-12-16T12:00:00';
    const canceled = text({ ...order, cancellation: { date, refunded: true } });
    expect(canceled).toContain('*** PEDIDO CANCELADO ***');
    expect(canceled).not.toContain('Falta por pagar');
    const delivered = text({ ...order, delivery: { date, sale: { id: 's1', folio: 'V-0001' } } });
    expect(delivered).toContain('Entregado 16 Dec 2026');
    expect(delivered).not.toContain('Falta por pagar');
  });
});
