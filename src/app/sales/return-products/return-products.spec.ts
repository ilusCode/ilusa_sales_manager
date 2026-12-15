import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../../data/test-api';
import { TestScreen } from '../../data/test-screen';
import { InventoryService } from '../../inventory/inventory.service';
import { netSale } from '../sale';
import { SaleInput, SalesService } from '../sales.service';
import { ReturnProducts } from './return-products';

describe('ReturnProducts', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  const amount = '#refund-amount';

  /** Opens it for a sale of 3 mugs of $20, of 10 there were. */
  async function prepare(input: Partial<SaleInput> = {}) {
    const inventory = TestBed.inject(InventoryService);
    const sales = TestBed.inject(SalesService);
    const { id } = await inventory.add({
      name: 'Taza',
      category: 'Hogar',
      description: '',
      cost: 10,
      price: 20,
      stock: 10,
      minStock: 0,
    });
    const sale = await sales.record({
      lines: [{ productId: id, quantity: 3 }],
      paymentMethod: 'cash',
      ...input,
    });
    const screen = await TestScreen.open(ReturnProducts);
    screen.component.open(sale);
    await screen.settle();
    return {
      screen,
      sale: () => sales.get(sale.id)!,
      stock: () => inventory.get(id)!.stock,
    };
  }

  it('gives back what those products cost, and puts them in the inventory', async () => {
    const { screen, sale, stock } = await prepare();
    await screen.press('Agregar uno de Taza');
    await screen.press('Agregar uno de Taza');
    expect(screen.field(amount).value).toBe('40');
    await screen.press('Devolver');
    expect(sale().returns).toMatchObject([
      { lines: [{ quantity: 2 }], amount: 40, paymentMethod: 'cash', restocked: true },
    ]);
    expect(netSale(sale())).toBe(20);
    expect(stock()).toBe(9);
    expect(screen.isOpen()).toBe(false);
  });

  it('suggests giving it back as it was paid, and another way can be chosen', async () => {
    const { screen, sale } = await prepare({ paymentMethod: 'card' });
    await screen.press('Agregar uno de Taza');
    await screen.press('Devolver');
    expect(sale().returns?.[0].paymentMethod).toBe('card');
    screen.component.open(sale());
    await screen.press('Agregar uno de Taza');
    await screen.choose('Transferencia');
    await screen.press('Devolver');
    expect(sale().returns?.[1].paymentMethod).toBe('transfer');
  });

  it('leaves the inventory as it is if the products do not go back to it', async () => {
    const { screen, sale, stock } = await prepare();
    await screen.press('Agregar uno de Taza');
    await screen.choose('Los productos vuelven al inventario');
    await screen.press('Devolver');
    expect(sale().returns?.[0].restocked).toBe(false);
    expect(stock()).toBe(7);
  });

  it('gives back another amount if it is typed, until the products change', async () => {
    const { screen, sale } = await prepare();
    await screen.press('Agregar uno de Taza');
    await screen.write(amount, '5');
    await screen.press('Agregar uno de Taza');
    expect(screen.field(amount).value).toBe('40');
    await screen.write(amount, '12.5');
    await screen.press('Devolver');
    expect(sale().returns?.[0].amount).toBe(12.5);
  });

  it.each([
    ['60.01', 'No puede ser más de lo que pagó.'],
    ['-1', 'Escribe cuánto dinero se devuelve.'],
    ['', 'Escribe cuánto dinero se devuelve.'],
  ])('does not give back «%s»', async (value, error) => {
    const { screen, sale, stock } = await prepare();
    await screen.press('Agregar uno de Taza');
    await screen.write(amount, value);
    await screen.press('Devolver');
    expect(screen.errors()).toEqual([error]);
    expect(sale().returns ?? []).toEqual([]);
    expect(stock()).toBe(7);
  });

  it('needs at least one product, and no more than were sold', async () => {
    const { screen, sale } = await prepare();
    await screen.press('Devolver');
    expect(screen.errors()).toEqual(['Elige cuántos artículos regresan.']);
    expect(sale().returns ?? []).toEqual([]);
    for (let i = 0; i < 5; i++) await screen.press('Agregar uno de Taza');
    expect(screen.text('output')).toBe('3');
    expect(screen.button('Agregar uno de Taza').disabled).toBe(true);
  });

  it('offers only what was not returned before', async () => {
    const { screen, sale } = await prepare();
    await screen.press('Agregar uno de Taza');
    await screen.press('Devolver');
    screen.component.open(sale());
    await screen.settle();
    expect(screen.text('output')).toBe('0');
    for (let i = 0; i < 3; i++) await screen.press('Agregar uno de Taza');
    expect(screen.text('output')).toBe('2');
    await screen.write(amount, '40.01');
    await screen.press('Devolver');
    expect(screen.errors()).toEqual(['No puede ser más de lo que pagó.']);
  });

  it('stays open with the reason if it could not be saved', async () => {
    const { screen, sale, stock } = await prepare();
    await screen.press('Agregar uno de Taza');
    api.offline = true;
    await screen.press('Devolver');
    expect(screen.errors()[0]).toContain('No se pudo guardar');
    expect(screen.isOpen()).toBe(true);
    expect(sale().returns ?? []).toEqual([]);
    expect(stock()).toBe(7);
  });
});
