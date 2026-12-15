import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../../data/test-api';
import { addCustomer, addProduct } from '../../data/test-data';
import { TestScreen } from '../../data/test-screen';
import { DiscountsService } from '../../discounts/discounts.service';
import { InventoryService } from '../../inventory/inventory.service';
import { SaleInput, SalesService } from '../sales.service';
import { EditProducts } from './edit-products';

describe('EditProducts', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  /** A pending sale of 3 mugs of $20 and 1 plate of $50; 7 mugs are left. */
  async function prepare(input: Partial<SaleInput> = {}, paid = 0) {
    const sales = TestBed.inject(SalesService);
    const { id: customerId } = await addCustomer();
    const mug = await addProduct();
    const plate = await addProduct({ name: 'Plato', price: 50, stock: 1 });
    const { id } = await sales.record({
      customerId,
      lines: [
        { productId: mug.id, quantity: 3 },
        { productId: plate.id, quantity: 1 },
      ],
      paymentMethod: 'pending',
      ...input,
    });
    if (paid) await sales.recordPayment(id, paid, 'cash');
    const screen = await TestScreen.open(EditProducts, { sale: sales.get(id)! });
    const done = vi.fn();
    screen.component.done.subscribe(done);
    const stock = (p: { id: string }) => TestBed.inject(InventoryService).get(p.id)!.stock;
    return { screen, done, mug, plate, stock, sale: () => sales.get(id)! };
  }

  const quantity = (name: string) => `[aria-label="Cantidad de ${name}"]`;

  it('changes the quantities and takes the difference from the inventory', async () => {
    const { screen, done, mug, plate, stock, sale } = await prepare();
    await screen.press('Agregar uno de Taza');
    await screen.press('Agregar uno de Taza');
    await screen.press('Quitar uno de Taza');
    expect(screen.text('tfoot')).toContain('$130.00');
    await screen.press('Quitar Plato');
    expect(screen.text('tfoot')).toContain('$80.00');
    await screen.press('Guardar cambios');
    expect(sale().total).toBe(80);
    expect(sale().lines).toMatchObject([{ productId: mug.id, quantity: 4 }]);
    expect(stock(mug)).toBe(6);
    expect(stock(plate)).toBe(1);
    expect(done).toHaveBeenCalledOnce();
  });

  it('allows as many as were sold plus the ones left', async () => {
    const { screen } = await prepare();
    expect(screen.button('Agregar uno de Plato').disabled).toBe(true);
    await screen.write(quantity('Taza'), '10');
    expect(screen.errors()).toEqual([]);
    await screen.write(quantity('Taza'), '11');
    expect(screen.errors()).toHaveLength(1);
    expect(screen.button('Guardar cambios').disabled).toBe(true);
  });

  it('does not save a quantity that is not valid', async () => {
    const { screen, sale, done } = await prepare();
    await screen.write(quantity('Taza'), '');
    expect(screen.errors()).toHaveLength(1);
    expect(screen.text('tfoot')).toBe('');
    screen.element.querySelector('form')!.dispatchEvent(new Event('submit'));
    await screen.settle();
    expect(sale().total).toBe(110);
    expect(done).not.toHaveBeenCalled();
  });

  it('does not let the total be less than what was paid', async () => {
    const { screen } = await prepare({}, 70);
    expect(screen.text('tfoot')).toContain('Falta por pagar $40.00');
    await screen.press('Quitar Plato');
    expect(screen.errors()[0]).toContain('El cliente ya pagó $70.00');
    expect(screen.button('Guardar cambios').disabled).toBe(true);
  });

  it('does not let the only product be removed', async () => {
    const { screen } = await prepare();
    await screen.press('Quitar Plato');
    expect(screen.button('Quitar Taza').disabled).toBe(true);
  });

  it('says so if the discount no longer applies', async () => {
    const discount = await TestBed.inject(DiscountsService).add({
      name: 'Mayoreo',
      type: 'percentage',
      value: 10,
      scope: 'sale',
      category: '',
      products: [],
      minPurchase: 100,
      from: '',
      to: '',
      active: true,
    });
    const { screen } = await prepare({ discountId: discount.id });
    expect(screen.text('tfoot')).toContain('Subtotal $110.00');
    expect(screen.text('tfoot')).toContain('−$11.00');
    await screen.press('Quitar Plato');
    expect(screen.text('tfoot')).toContain('El descuento «Mayoreo» ya no aplica');
    expect(screen.text('tfoot')).toContain('$60.00');
  });

  it('says so if it could not be saved', async () => {
    const { screen, sale, done } = await prepare();
    await screen.press('Quitar uno de Taza');
    api.offline = true;
    await screen.press('Guardar cambios');
    expect(screen.errors()[0]).toContain('No se pudo guardar');
    expect(sale().total).toBe(110);
    expect(done).not.toHaveBeenCalled();
  });
});
