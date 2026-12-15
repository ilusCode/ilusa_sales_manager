import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../../data/test-api';
import { addCustomer, addProduct } from '../../data/test-data';
import { TestScreen } from '../../data/test-screen';
import { InventoryService } from '../../inventory/inventory.service';
import { Today } from '../../today.service';
import { balance } from '../sale';
import { SaleInput, SalesService } from '../sales.service';
import { SaleDetail } from './detail';

describe('SaleDetail', () => {
  let api: TestApi;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 15, 12) });
    await open((api = new TestApi()));
  });
  afterEach(() => vi.useRealTimers());

  /** A sale of 3 mugs of $20, of 10 there were. */
  async function sell(input: Partial<SaleInput> = {}) {
    const sales = TestBed.inject(SalesService);
    const { id: customerId } = await addCustomer();
    const { id: productId } = await addProduct();
    const { id } = await sales.record({
      customerId,
      lines: [{ productId, quantity: 3 }],
      paymentMethod: 'cash',
      ...input,
    });
    const stock = () => TestBed.inject(InventoryService).get(productId)!.stock;
    return { id, sales, productId, customerId, stock, sale: () => sales.get(id)! };
  }

  const show = (id: string) => TestScreen.open(SaleDetail, { id });

  it('shows what was sold, to whom and the change given', async () => {
    const { id, productId, customerId } = await sell({ received: 100 });
    const screen = await show(id);
    const data = screen.text('dl');
    expect(data).toContain('Pago recibido $100.00');
    expect(data).toContain('Cambio $40.00');
    expect(screen.texts()[0]).toContain('Taza');
    expect(screen.texts()[0]).toContain('$60.00');
    const links = [...screen.element.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(links).toContain(`/inventory/${productId}`);
    expect(links).toContain(`/customers/${customerId}`);
  });

  it('says so if there is no such sale', async () => {
    const screen = await show('none');
    expect(screen.text('h1')).toBe('Venta no encontrada');
  });

  it('cancels it only after confirming, and puts the products back', async () => {
    const { id, sale, stock } = await sell();
    const screen = await show(id);
    await screen.press('Cancelar venta');
    expect(screen.isOpen()).toBe(true);
    await screen.press('Volver');
    expect(screen.isOpen()).toBe(false);
    expect(sale().canceledAt).toBeUndefined();

    await screen.press('Cancelar venta');
    await screen.press('Cancelar venta');
    expect(sale().canceledAt).toBeDefined();
    expect(stock()).toBe(10);
    expect(screen.isOpen()).toBe(false);
    expect(screen.text('h1')).toContain('Cancelada');
  });

  it('keeps asking if it could not be canceled', async () => {
    const { id, sale } = await sell();
    const screen = await show(id);
    await screen.press('Cancelar venta');
    api.offline = true;
    await screen.press('Cancelar venta');
    expect(screen.errors()[0]).toContain('No se pudo cancelar');
    expect(screen.isOpen()).toBe(true);
    expect(sale().canceledAt).toBeUndefined();
  });

  it('reminds to give back what was paid of it', async () => {
    const { id, sales } = await sell({ paymentMethod: 'pending' });
    await sales.recordPayment(id, 25, 'cash');
    const screen = await show(id);
    await screen.press('Cancelar venta');
    expect(screen.text('#cancel-text')).toContain('El cliente ya pagó $25.00');
  });

  it('removes a payment made by mistake', async () => {
    const { id, sales, sale } = await sell({ paymentMethod: 'pending' });
    await sales.recordPayment(id, 25, 'transfer');
    const screen = await show(id);
    expect(screen.text('dl')).toContain('Falta por pagar $35.00');

    await screen.press('Quitar el pago de $25.00');
    await screen.press('Cancelar');
    expect(balance(sale())).toBe(35);

    await screen.press('Quitar el pago de $25.00');
    await screen.press('Quitar');
    expect(balance(sale())).toBe(60);
    expect(screen.isOpen()).toBe(false);
    expect(screen.text('dl')).toContain('Falta por pagar $60.00');
  });

  it('says so if the payment could not be removed', async () => {
    const { id, sales, sale } = await sell({ paymentMethod: 'pending' });
    await sales.recordPayment(id, 25, 'cash');
    const screen = await show(id);
    await screen.press('Quitar el pago de $25.00');
    api.offline = true;
    await screen.press('Quitar');
    expect(screen.errors()[0]).toContain('No se pudo quitar');
    expect(balance(sale())).toBe(35);
  });

  it('shows what was returned, and when all of it was', async () => {
    const { id, sales, productId } = await sell();
    const giveBack = (quantity: number, restock: boolean) =>
      sales.returnProducts(id, {
        quantities: new Map([[productId, quantity]]),
        amount: quantity * 20,
        paymentMethod: 'cash',
        restock,
      });
    await giveBack(1, true);
    const screen = await show(id);
    expect(screen.text('h1')).toContain('Con devolución');
    expect(screen.text('table')).toContain('1 devuelto');
    expect(screen.text('tfoot')).toContain('Total final $40.00');
    expect(screen.texts().at(-1)).toContain('1 ×Taza');
    expect(screen.texts().at(-1)).toContain('Regresaron');

    await giveBack(2, false);
    await screen.settle();
    expect(screen.text('h1')).toContain('Devuelta');
    expect(screen.text('table')).toContain('3 devueltos');
    expect(screen.texts().at(-1)).toContain('No regresaron');
    expect(screen.element.querySelector('[data-tooltip="Cancelar venta"]')).toBeNull();
  });

  it('says how each payment of the plan is going', async () => {
    const { id, sales } = await sell({ paymentMethod: 'pending', installments: 3 });
    await sales.recordPayment(id, 30, 'cash');
    const screen = await show(id);
    const plan = () => screen.texts().slice(-3);
    expect(plan()[0]).toMatch(/^1 de 3 .* \$20.00 \$20.00 Pagado$/);
    expect(plan()[1]).toMatch(/\$10.00 Pagado en parte$/);
    expect(plan()[2]).toMatch(/\$0.00 Por pagar$/);
    expect(screen.text('dl')).toContain('Siguiente pago (2 de 3) $10.00');

    vi.setSystemTime(new Date(2027, 5, 1));
    TestBed.inject(Today).refresh();
    await screen.settle();
    expect(plan()[1]).toMatch(/Vencido$/);

    await sales.cancel(id);
    await screen.settle();
    expect(plan()[0]).toMatch(/Pagado$/);
    expect(plan()[2]).toMatch(/Cancelado$/);
  });

  it('puts, changes and removes the date it must be paid by', async () => {
    const { id, sale } = await sell({ paymentMethod: 'pending' });
    const screen = await show(id);
    expect(screen.text('dl')).toContain('Sin fecha');
    await screen.press('Poner fecha límite');
    await screen.press('Guardar');
    expect(screen.errors()).toEqual(['Elige una fecha.']);
    await screen.write('#due-date', '2026-12-14');
    await screen.press('Guardar');
    expect(screen.errors()).toEqual(['Elige hoy o un día posterior.']);
    await screen.write('#due-date', '2026-12-20');
    await screen.press('Guardar');
    expect(sale().dueDate).toBe('2026-12-20');
    expect(screen.isOpen()).toBe(false);

    await screen.press('Cambiar fecha límite');
    expect(screen.field('#due-date').value).toBe('2026-12-20');
    await screen.press('Quitar fecha');
    expect(sale().dueDate).toBeUndefined();

    await screen.press('Poner fecha límite');
    await screen.press('Cancelar');
    expect(screen.isOpen()).toBe(false);
  });

  it('opens the products to change them, and leaves them as they were', async () => {
    const { id, sale } = await sell({ paymentMethod: 'pending' });
    const screen = await show(id);
    await screen.press('Modificar productos');
    await screen.press('Agregar uno de Taza');
    await screen.press('Cancelar');
    expect(sale().lines[0].quantity).toBe(3);
    expect(screen.element.querySelector('app-edit-products')).toBeNull();
  });

  it('shows its receipt', async () => {
    const { id, sale } = await sell();
    const screen = await show(id);
    await screen.press('Comprobante');
    expect(screen.isOpen()).toBe(true);
    expect(screen.text('app-receipt')).toContain(sale().folio);
  });

  it('still shows what was sold after removing the product and the customer', async () => {
    const { id, productId, customerId } = await sell();
    api.data.products = api.data.products.filter((p) => p.id !== productId);
    api.data.customers = api.data.customers.filter((c) => c.id !== customerId);
    await open(api);
    const screen = await show(id);
    expect(screen.texts()[0]).toContain('Taza');
    expect(screen.text('dl')).toContain('Ana');
    expect(screen.element.querySelector(`a[href="/inventory/${productId}"]`)).toBeNull();
    expect(screen.element.querySelector(`a[href="/customers/${customerId}"]`)).toBeNull();
  });
});
