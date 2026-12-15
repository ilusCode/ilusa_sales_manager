import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../../data/test-api';
import { addCustomer, addProduct } from '../../data/test-data';
import { TestScreen } from '../../data/test-screen';
import { OrdersService } from '../../orders/orders.service';
import { SalesService } from '../../sales/sales.service';
import { CustomerDetail } from './detail';

describe('CustomerDetail', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 15, 12) });
    await open(new TestApi());
  });
  afterEach(() => vi.useRealTimers());

  it('says so if there is no such customer', async () => {
    const screen = await TestScreen.open(CustomerDetail, { id: 'none' });
    expect(screen.text('h1')).toBe('Cliente no encontrado');
  });

  it('shows one without purchases', async () => {
    const { id } = await addCustomer();
    const screen = await TestScreen.open(CustomerDetail, { id });
    expect(screen.text()).toContain('Este cliente todavía no ha comprado nada.');
    expect(screen.text()).toContain('Sin teléfono');
    expect(screen.text()).toContain('Sin correo');
    expect(screen.text()).toContain('Sin dirección');
    expect(screen.texts('[appSummaryItem]')[2]).toContain('Ninguna');
  });

  it('adds up what they bought and owe, with their orders and each payment', async () => {
    const sales = TestBed.inject(SalesService);
    const { id } = await addCustomer({ phone: '5512345678', address: 'Calle 1' });
    const { id: other } = await addCustomer({ name: 'Luis' });
    const { id: productId } = await addProduct({ stock: 20 });
    const at = (day: number) => vi.setSystemTime(new Date(2026, 11, day, 12));
    const sell = (quantity: number, customerId = id, paymentMethod: 'cash' | 'pending' = 'cash') =>
      sales.record({ customerId, lines: [{ productId, quantity }], paymentMethod });
    at(1);
    const paid = await sell(2);
    at(2);
    const owed = await sell(3, id, 'pending');
    at(3);
    await sales.recordPayment(owed.id, 10, 'card');
    at(4);
    await sales.returnProducts(paid.id, {
      quantities: new Map([[productId, 1]]),
      amount: 20,
      paymentMethod: 'cash',
      restock: true,
    });
    at(5);
    const canceled = await sell(5);
    await sales.cancel(canceled.id);
    await sell(4, other);
    at(6);
    const order = await TestBed.inject(OrdersService).record(
      {
        customerId: id,
        lines: [{ productId, quantity: 1 }],
        total: 20,
        deliveryDate: '2026-12-20',
        deliveryTime: '17:00',
      },
      { amount: 5, paymentMethod: 'transfer' },
    );

    const screen = await TestScreen.open(CustomerDetail, { id });
    const [debt, bought] = screen.texts('[appSummaryItem]');
    expect(debt).toContain('$50.00');
    expect(debt).toContain('1 venta pendiente');
    // $20 of the first, after the return, and $60 of the second; the canceled one does not count.
    expect(bought).toContain('$80.00');
    expect(bought).toContain('2 compras');

    const [orders, purchases, payments] = [...screen.element.querySelectorAll('tbody')].map((t) =>
      [...t.rows].map((r) => [...r.cells].map((c) => c.textContent?.trim()).join(' ')),
    );
    expect(orders).toHaveLength(1);
    expect(orders[0]).toContain(order.folio);
    expect(orders[0]).toContain('$15.00');
    expect(purchases.map((p) => p.split(' ')[0])).toEqual(
      [canceled, owed, paid].map((s) => s.folio),
    );
    expect(purchases[0]).toContain('Cancelada');
    expect(payments[0]).toContain('Anticipo');
    expect(payments.find((p) => p.includes('Abono'))).toContain('$10.00');
    expect(payments.filter((p) => p.includes('Devolución')).at(-1)).toContain('-$20.00');
  });

  it('records a payment of what is owed', async () => {
    const sales = TestBed.inject(SalesService);
    const { id } = await addCustomer();
    const { id: productId } = await addProduct();
    const sale = await sales.record({
      customerId: id,
      lines: [{ productId, quantity: 1 }],
      paymentMethod: 'pending',
    });
    const screen = await TestScreen.open(CustomerDetail, { id });
    expect(screen.text()).toContain('Este cliente todavía no ha hecho ningún pago.');
    await screen.press(`Registrar pago de la venta ${sale.folio}`);
    expect(screen.isOpen()).toBe(true);
    expect(screen.text('app-record-payment')).toContain(sale.folio);
  });
});
