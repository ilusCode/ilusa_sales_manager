import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../data/test-api';
import { NotificationsService } from '../notifications/notifications.service';
import { byDueDate, dueStatus, dueText } from './due';
import { DueAlerts } from './due-alerts.service';
import { reminderText, whatsAppUrl } from './reminder';
import { Sale } from './sale';

const today = '2026-12-10';
const sale = (data: Partial<Sale> = {}): Sale => ({
  id: 'a',
  folio: 'V-0001',
  date: '2026-12-01T12:00:00.000Z',
  customer: { id: 'c', name: 'Ana' },
  lines: [],
  total: 100,
  paymentMethod: 'pending',
  ...data,
});

describe('due date', () => {
  it('tells how close it is', () => {
    const status = (dueDate?: string) => dueStatus(sale({ dueDate }), today);
    expect(status()).toBeUndefined();
    expect(status('2026-12-09')).toBe('overdue');
    expect(status('2026-12-10')).toBe('today');
    expect(status('2026-12-13')).toBe('soon');
    expect(status('2026-12-14')).toBe('later');
    const payment = { id: 'p', date: '', amount: 100, paymentMethod: 'cash' } as const;
    const paid = sale({ dueDate: '2026-12-09', payments: [payment] });
    expect(dueStatus(paid, today)).toBeUndefined();

    expect(dueText('2026-12-08', today)).toBe('Venció hace 2 días');
    expect(dueText('2026-12-11', today)).toBe('Vence mañana');
    expect(dueText('2027-01-01', today)).toBe('Vence en 22 días');
  });

  it('puts first what is due sooner, and then the oldest', () => {
    const sales = [
      sale({ id: 'none-new', date: '2026-12-05T12:00:00.000Z' }),
      sale({ id: 'none-old' }),
      sale({ id: 'later', dueDate: '2026-12-20' }),
      sale({ id: 'overdue', dueDate: '2026-12-01' }),
    ];
    expect(sales.sort(byDueDate).map((s) => s.id)).toEqual([
      'overdue',
      'later',
      'none-old',
      'none-new',
    ]);
  });

  it('warns about what is overdue or due today', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${today}T09:00`) });
    const api = new TestApi();
    api.data.sales = ['2026-12-01', '2026-12-09', '2026-12-10', '2026-12-11'].map((dueDate, i) =>
      sale({ id: String(i), dueDate }),
    );
    await open(api);
    const alerts = TestBed.inject(DueAlerts);
    expect(alerts.count()).toBe(3);
    expect(alerts.text()).toBe('2 ventas vencidas y 1 que vence hoy');
    alerts.announce();
    expect(TestBed.inject(NotificationsService).visible().length).toBe(1);
    vi.useRealTimers();
  });
});

describe('reminder', () => {
  it('says what is left to pay of one sale', () => {
    const payment = { id: 'p', date: '', amount: 40.5, paymentMethod: 'cash' } as const;
    expect(reminderText([sale({ payments: [payment] })], 'en-US', today)).toBe(
      'Hola, Ana. Te escribimos de Ilusia Ventas para recordarte que falta por pagar $59.50 ' +
        'de tu compra V-0001. ¡Gracias!',
    );
    expect(reminderText([sale({ dueDate: '2026-12-09' })], 'en-US', today)).toContain(
      'V-0001, que venció el 9 de December de 2026.',
    );
  });

  it('adds up several sales', () => {
    const sales = [sale(), sale({ folio: 'V-0002', total: 50, dueDate: '2026-12-15' })];
    const text = reminderText(sales, 'en-US', today);
    expect(text).toContain('• V-0001: $100.00\n• V-0002: $50.00 (vence el 15');
    expect(text).toContain('Total: $150.00');
  });

  it('opens WhatsApp with the message', () => {
    const url = new URL(whatsAppUrl('5512345678', 'Hola & adiós\n¿Sí?'));
    expect(url.pathname).toBe('/525512345678');
    expect(url.searchParams.get('text')).toBe('Hola & adiós\n¿Sí?');
  });
});
