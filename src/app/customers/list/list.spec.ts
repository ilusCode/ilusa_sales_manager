import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../../data/test-api';
import { addCustomer, addProduct } from '../../data/test-data';
import { TestScreen } from '../../data/test-screen';
import { SalesService } from '../../sales/sales.service';
import { CustomersService } from '../customers.service';
import { CustomerList } from './list';

describe('CustomerList', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  /** Luis and Ana, who owes $20 of two sales. */
  async function prepare() {
    const luis = await addCustomer({ name: 'Luis', email: 'luis@example.com' });
    const ana = await addCustomer({ phone: '5512345678' });
    const { id: productId } = await addProduct({ price: 10 });
    for (let i = 0; i < 2; i++) {
      await TestBed.inject(SalesService).record({
        customerId: ana.id,
        lines: [{ productId, quantity: 1 }],
        paymentMethod: 'pending',
      });
    }
    return { luis, ana, screen: await TestScreen.open(CustomerList) };
  }

  const names = () =>
    TestBed.inject(CustomersService)
      .customers()
      .map((c) => c.name);

  it('says how to start without any customer', async () => {
    const screen = await TestScreen.open(CustomerList);
    expect(screen.text()).toContain('Aún no hay clientes');
  });

  it('lists them by name, with what each one owes', async () => {
    const { screen } = await prepare();
    const [first, second] = screen.texts();
    expect(first).toContain('Ana');
    expect(first).toContain('$20.00');
    expect(second).toContain('Luis');
    expect(second).toContain('$0.00');
  });

  it('finds them by name, email or part of the phone', async () => {
    const { screen } = await prepare();
    for (const [text, name] of [
      ['LUIS', 'Luis'],
      ['example.com', 'Luis'],
      ['1234-56', 'Ana'],
    ]) {
      await screen.write('input[type=search]', text);
      expect(screen.texts()).toHaveLength(1);
      expect(screen.texts()[0]).toContain(name);
    }
    await screen.write('input[type=search]', '999');
    expect(screen.text()).toContain('Ningún cliente coincide');
    await screen.press('Quitar búsqueda');
    expect(screen.texts()).toHaveLength(2);
  });

  it('removes one only after confirming, and warns of what they owe', async () => {
    const { screen } = await prepare();
    await screen.press('Eliminar Ana');
    expect(screen.text('dialog')).toContain('Todavía debe $20.00');
    await screen.press('Cancelar');
    expect(names()).toEqual(['Luis', 'Ana']);

    await screen.press('Eliminar Luis');
    expect(screen.text('dialog')).not.toContain('Todavía debe');
    await screen.press('Eliminar');
    expect(names()).toEqual(['Ana']);
    expect(screen.isOpen()).toBe(false);
  });

  it('says so if it could not be removed', async () => {
    const { screen } = await prepare();
    await screen.press('Eliminar Luis');
    api.offline = true;
    await screen.press('Eliminar');
    expect(screen.errors()[0]).toContain('No se pudo eliminar');
    expect(names()).toContain('Luis');
  });
});
