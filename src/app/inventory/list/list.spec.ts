import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../../data/test-api';
import { addCustomer, addProduct } from '../../data/test-data';
import { TestScreen } from '../../data/test-screen';
import { OrdersService } from '../../orders/orders.service';
import { ProductList } from './list';

describe('ProductList', () => {
  beforeEach(() => open(new TestApi()));

  /** 10 mugs of $20, 2 plates of $5 with a minimum of 3, and no balls of $100. */
  async function prepare(inputs = {}) {
    const mug = await addProduct();
    await addProduct({ name: 'Plato', price: 5, cost: 2, stock: 2, minStock: 3 });
    await addProduct({ name: 'Balón', category: 'Juguetes', price: 100, stock: 0 });
    const screen = await TestScreen.open(ProductList, inputs);
    const listed = () => screen.texts('tbody td:first-child');
    return { screen, listed, mug };
  }

  it('says how to start without any product', async () => {
    const screen = await TestScreen.open(ProductList);
    expect(screen.text()).toContain('Aún no hay productos');
    expect(screen.button('Descargar inventario').disabled).toBe(true);
  });

  it('sorts them by each column, in both directions', async () => {
    const { screen, listed } = await prepare();
    const sorted = () => screen.element.querySelector('th[aria-sort]')!;
    expect(listed()).toEqual(['Balón', 'Plato', 'Taza']);
    await screen.press('Precio');
    expect(listed()).toEqual(['Plato', 'Taza', 'Balón']);
    expect(sorted().getAttribute('aria-sort')).toBe('ascending');
    await screen.press('Precio');
    expect(listed()).toEqual(['Balón', 'Taza', 'Plato']);
    expect(sorted().getAttribute('aria-sort')).toBe('descending');
    expect(sorted().textContent).toContain('Precio');
    await screen.press('Categoría');
    expect(listed()).toEqual(['Plato', 'Taza', 'Balón']);
  });

  it('finds them by text, category and low stock', async () => {
    const { screen, listed } = await prepare();
    await screen.write('input[type=search]', 'BALON');
    expect(listed()).toEqual(['Balón']);
    await screen.write('input[type=search]', '');
    await screen.write('select', 'Hogar');
    expect(listed()).toEqual(['Plato', 'Taza']);
    await screen.choose('Solo existencia baja');
    expect(listed()).toEqual(['Plato']);
    await screen.write('input[type=search]', 'taza');
    expect(screen.text()).toContain('Ningún producto coincide');
    await screen.press('Quitar filtros');
    expect(listed()).toHaveLength(3);
  });

  it('shows only the ones running out when it is opened for them', async () => {
    const { listed } = await prepare({ low: '1' });
    expect(listed()).toEqual(['Balón', 'Plato']);
  });

  it('shows how many are kept for the orders', async () => {
    const { screen, mug } = await prepare();
    const { id: customerId } = await addCustomer();
    await TestBed.inject(OrdersService).record({
      customerId,
      lines: [{ productId: mug.id, quantity: 2 }],
      total: 40,
    });
    await screen.settle();
    expect(screen.texts().at(-1)).toContain('2 apartados');
  });

  it('offers as many labels as there are of each one listed', async () => {
    const { screen } = await prepare();
    await screen.write('select', 'Hogar');
    await screen.press('Descargar etiquetas');
    expect(screen.field('[aria-label="Etiquetas de Taza"]').value).toBe('10');
    expect(screen.field('[aria-label="Etiquetas de Plato"]').value).toBe('2');
    expect(screen.text('app-labels [role=status]')).toBe('12 etiquetas en 1 hoja');
  });

  it('downloads only the ones listed', async () => {
    const { screen } = await prepare();
    await screen.write('select', 'Hogar');
    await screen.press('Descargar inventario');
    expect(screen.text('app-download-inventory')).toContain('2 productos');
    expect(screen.text('app-download-inventory')).toContain('coinciden con los filtros');
  });
});
