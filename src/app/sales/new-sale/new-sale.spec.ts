import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { CustomersService } from '../../customers/customers.service';
import { open, setStock, TestApi } from '../../data/test-api';
import { TestScreen } from '../../data/test-screen';
import { InventoryService } from '../../inventory/inventory.service';
import { orderBalance, pendingLines } from '../../orders/order';
import { OrdersService } from '../../orders/orders.service';
import { CartService } from '../cart.service';
import { balance } from '../sale';
import { SalesService } from '../sales.service';
import { NewSale } from './new-sale';

describe('NewSale', () => {
  let api: TestApi;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 15, 12) });
    await open((api = new TestApi()));
  });
  afterEach(() => vi.useRealTimers());

  const search = 'input[appSearch]';
  const cash = '[aria-label="Cantidad en Efectivo"]';
  const card = '[aria-label="Cantidad en Tarjeta"]';

  /** With 5 mugs of $19.90, 2 vases of $100 and a customer. */
  async function prepare() {
    const inventory = TestBed.inject(InventoryService);
    const add = (name: string, price: number, stock: number) =>
      inventory.add({
        name,
        category: 'Hogar',
        description: '',
        cost: 10,
        price,
        stock,
        minStock: 0,
      });
    const mug = await add('Taza', 19.9, 5);
    const vase = await add('Florero', 100, 2);
    const ana = await TestBed.inject(CustomersService).add({
      name: 'Ana',
      phone: '',
      email: '',
      address: '',
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const screen = await TestScreen.open(NewSale);
    const checkout = () => screen.element.querySelector<HTMLButtonElement>('.error + .button')!;
    return {
      screen,
      navigate,
      mug,
      vase,
      ana,
      checkout,
      charge: async () => {
        checkout().click();
        await screen.settle();
      },
      sales: TestBed.inject(SalesService).sales,
      orders: TestBed.inject(OrdersService).orders,
      stock: (id: string) => inventory.get(id)!.stock,
    };
  }

  it('charges what was added, takes it out of the inventory and opens the sale', async () => {
    const { screen, charge, checkout, navigate, sales, mug, vase, stock } = await prepare();
    await screen.press('Taza');
    await screen.press('Agregar uno de Taza');
    await screen.press('Florero');
    expect(checkout().textContent).toContain('$139.80');
    await charge();
    expect(sales()).toMatchObject([
      { total: 139.8, paymentMethod: 'cash', lines: [{ quantity: 2 }, { quantity: 1 }] },
    ]);
    expect(sales()[0].customer).toBeUndefined();
    expect([stock(mug.id), stock(vase.id)]).toEqual([3, 1]);
    expect(navigate).toHaveBeenCalledWith(['/sales', sales()[0].id], { replaceUrl: true });
    expect(TestBed.inject(CartService).lines()).toEqual([]);
  });

  it('tells the change, and does not charge if money is missing', async () => {
    const { screen, charge, checkout, sales } = await prepare();
    await screen.press('Florero');
    await screen.write('#received', '99.99');
    expect(screen.text('#change-due')).toBe('Faltan $0.01');
    expect(checkout().disabled).toBe(true);
    await screen.write('#received', '100');
    expect(screen.text('#change-due')).toBe('Pago exacto');
    await screen.write('#received', '150');
    expect(screen.text('#change-due')).toBe('Cambio: $50.00');
    await charge();
    expect(sales()[0]).toMatchObject({ total: 100, received: 150 });
  });

  it('does not keep the cash received if it is paid another way', async () => {
    const { screen, charge, sales } = await prepare();
    await screen.press('Florero');
    await screen.write('#received', '50');
    await screen.choose('Tarjeta');
    await charge();
    expect(sales()[0].paymentMethod).toBe('card');
    expect(sales()[0].received).toBeUndefined();
  });

  it('sells no more than there are', async () => {
    const { screen, checkout, vase } = await prepare();
    await screen.press('Florero');
    await screen.press('Florero');
    expect(screen.button('Agregar uno de Florero').disabled).toBe(true);
    expect(checkout().disabled).toBe(false);
    await screen.write('[aria-label="Cantidad de Florero"]', '3');
    expect(checkout().disabled).toBe(true);
    await screen.write('[aria-label="Cantidad de Florero"]', '2');
    expect(checkout().disabled).toBe(false);
    await setStock(vase.id, 1);
    await screen.settle();
    expect(checkout().disabled).toBe(true);
  });

  it('takes the discount of a product off each unit', async () => {
    const { screen, charge, checkout, sales, vase } = await prepare();
    await screen.press('Florero');
    await screen.press('Agregar uno de Florero');
    await screen.press('Descuento a Florero');
    const field = `[id="discount-${vase.id}"]`;
    await screen.write(field, '100.01');
    expect(screen.errors()).toEqual(['No puede ser más que el precio.']);
    expect(checkout().disabled).toBe(true);
    await screen.write(field, '10.5');
    expect(checkout().textContent).toContain('$179.00');
    await charge();
    expect(sales()[0]).toMatchObject({ total: 179, lines: [{ price: 100, discount: 10.5 }] });
  });

  it('charges the full price again if the discount is removed', async () => {
    const { screen, charge, sales, vase } = await prepare();
    await screen.press('Florero');
    await screen.press('Descuento a Florero');
    await screen.write(`[id="discount-${vase.id}"]`, '10');
    await screen.press('Quitar descuento de Florero');
    await charge();
    expect(sales()[0].total).toBe(100);
    expect(sales()[0].lines[0].discount).toBeUndefined();
  });

  it('is paid with several methods only if they add up to the total', async () => {
    const { screen, charge, checkout, sales } = await prepare();
    await screen.press('Florero');
    await screen.choose('Combinado');
    expect(checkout().disabled).toBe(true);
    await screen.write(cash, '30');
    await screen.write(card, '70.01');
    expect(checkout().disabled).toBe(true);
    await screen.write(card, '69.99');
    expect(checkout().disabled).toBe(true);
    await screen.press('Poner lo que falta en Tarjeta');
    await charge();
    expect(sales()[0].payments).toMatchObject([
      { amount: 30, paymentMethod: 'cash' },
      { amount: 70, paymentMethod: 'card' },
    ]);
    expect(balance(sales()[0])).toBe(0);
  });

  it('is left pending only for a customer, with what they pay now', async () => {
    const { screen, charge, checkout, sales, ana } = await prepare();
    await screen.press('Florero');
    await screen.choose('Pendiente de pago');
    expect(checkout().disabled).toBe(true);
    await screen.write('#customer', ana.id);
    expect(checkout().textContent).toContain('Dejar pendiente $100.00');
    await screen.write(cash, '100');
    expect(checkout().disabled).toBe(true);
    await screen.write(cash, '40');
    expect(checkout().textContent).toContain('Dejar pendiente $60.00');
    await screen.write('#due-date', '2026-12-14');
    expect(screen.errors()).toContain('Elige hoy o un día posterior.');
    expect(checkout().disabled).toBe(true);
    await screen.write('#due-date', '2026-12-31');
    await charge();
    expect(sales()[0]).toMatchObject({
      paymentMethod: 'pending',
      dueDate: '2026-12-31',
      customer: { name: 'Ana' },
      payments: [{ amount: 40, paymentMethod: 'cash' }],
    });
    expect(balance(sales()[0])).toBe(60);
  });

  it('splits what is left owed into monthly payments that add up to it', async () => {
    const { screen, charge, sales, ana } = await prepare();
    await screen.press('Florero');
    await screen.write('#customer', ana.id);
    await screen.choose('Pendiente de pago');
    await screen.write('#due-date', '2026-12-31');
    await screen.write('#installments', '3');
    const plan = [...screen.element.querySelectorAll('.plan li span:last-child')];
    const cents = plan.map((p) => Math.round(Number(p.textContent!.replace('$', '')) * 100));
    expect(cents.length).toBe(3);
    expect(cents.reduce((a, b) => a + b)).toBe(10000);
    await charge();
    expect(sales()[0].installments).toBe(3);
    expect(sales()[0].dueDate).toBeUndefined();
  });

  it('hands over a part now, and leaves the rest as an order of the customer', async () => {
    const { screen, charge, checkout, sales, orders, mug, ana, stock } = await prepare();
    await screen.press('Taza');
    await screen.write('[aria-label="Cantidad de Taza"]', '8');
    expect(checkout().disabled).toBe(true);
    await screen.choose('Entregar una parte después');
    expect(screen.field(`[id="handed-${mug.id}"]`).value).toBe('5');
    expect(checkout().disabled).toBe(true);
    await screen.write('#customer', ana.id);
    await screen.write(`[id="handed-${mug.id}"]`, '2');
    await screen.write('#delivery-date', '2026-12-14');
    expect(checkout().disabled).toBe(true);
    await screen.write('#delivery-date', '2026-12-20');
    await charge();
    expect(sales()).toMatchObject([{ total: 39.8, paymentMethod: 'cash' }]);
    expect(pendingLines(orders()[0])).toMatchObject([{ quantity: 6 }]);
    expect(orders()[0]).toMatchObject({ total: 159.2, deliveryDate: '2026-12-20' });
    expect(orderBalance(orders()[0])).toBe(0);
    expect(stock(mug.id)).toBe(3);
  });

  it('shows how what is paid now is split between what is taken and the order', async () => {
    const { screen, charge, sales, orders, vase, ana } = await prepare();
    await screen.press('Florero');
    await screen.press('Florero');
    await screen.write('#customer', ana.id);
    await screen.choose('Entregar una parte después');
    await screen.write(`[id="handed-${vase.id}"]`, '1');
    await screen.choose('Pendiente de pago');
    const rows = () =>
      [...screen.element.querySelectorAll('.breakdown .row')].map(
        (r) => r.lastElementChild!.textContent,
      );
    await screen.write(cash, '70');
    // Taken, paid, owed of what is taken, and charged on delivery.
    expect(rows()).toEqual(['$100.00', '$70.00', '$30.00', '$100.00']);
    await screen.write(cash, '130');
    expect(rows()).toEqual(['$100.00', '$130.00', '$70.00']);
    await charge();
    expect(balance(sales()[0])).toBe(0);
    expect(orderBalance(orders()[0])).toBe(70);
  });

  it('adds what is searched for, by its code or if it is the only one', async () => {
    const { screen, mug, vase } = await prepare();
    const cart = TestBed.inject(CartService);
    const enter = async (text: string) => {
      await screen.write(search, text);
      screen.field(search).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      await screen.settle();
    };
    await enter(mug.sku);
    await enter('flor');
    expect([cart.quantity(mug.id), cart.quantity(vase.id)]).toEqual([1, 1]);
    await enter('no-existe');
    expect(screen.text()).toContain('No hay ningún producto con el código no-existe.');
    expect(cart.lines().length).toBe(2);
  });

  it('keeps the sale with the reason if it could not be saved', async () => {
    const { screen, charge, navigate, sales, vase, stock } = await prepare();
    await screen.press('Florero');
    api.offline = true;
    await charge();
    expect(screen.errors()[0]).toContain('No se pudo registrar la venta');
    expect(sales()).toEqual([]);
    expect(stock(vase.id)).toBe(2);
    expect(navigate).not.toHaveBeenCalled();
    expect(TestBed.inject(CartService).lines().length).toBe(1);
    api.offline = false;
    await charge();
    expect(sales().length).toBe(1);
  });

  it('starts over when emptied', async () => {
    const { screen, sales } = await prepare();
    await screen.press('Florero');
    await screen.write('#received', '500');
    await screen.press('Vaciar venta');
    expect(screen.text()).toContain('Pulsa un producto para agregarlo.');
    await screen.press('Florero');
    expect(screen.field('#received').value).toBe('');
    expect(sales()).toEqual([]);
  });
});
