import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { open, TestApi } from '../../data/test-api';
import { TestScreen } from '../../data/test-screen';
import { InventoryService } from '../../inventory/inventory.service';
import { DiscountsService } from '../discounts.service';
import { DiscountForm } from './form';

describe('DiscountForm', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  async function prepare(inputs: Record<string, unknown> = {}) {
    const product = await TestBed.inject(InventoryService).add({
      name: 'Taza',
      category: 'Hogar',
      description: '',
      cost: 10,
      price: 20,
      stock: 5,
      minStock: 0,
    });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const screen = await TestScreen.open(DiscountForm, inputs);
    return { screen, navigate, product, discounts: TestBed.inject(DiscountsService).discounts };
  }

  it('adds a percentage for the whole sale, with its minimum and its days', async () => {
    const { screen, navigate, discounts } = await prepare();
    await screen.write('#name', ' Cliente frecuente ');
    await screen.write('#value', '10');
    await screen.write('#minPurchase', '200');
    await screen.write('#from', '2026-12-01');
    await screen.write('#to', '2026-12-31');
    await screen.press('Agregar descuento');
    expect(discounts()).toMatchObject([
      {
        code: 'D-0001',
        name: 'Cliente frecuente',
        type: 'percentage',
        value: 10,
        scope: 'sale',
        minPurchase: 200,
        from: '2026-12-01',
        to: '2026-12-31',
        active: true,
      },
    ]);
    expect(navigate).toHaveBeenCalledWith(['/discounts']);
  });

  it('adds pesos off the products chosen', async () => {
    const { screen, product, discounts } = await prepare();
    await screen.write('#name', 'Tazas');
    await screen.choose('Cantidad fija ($)');
    await screen.write('#value', '5.5');
    await screen.choose('Productos');
    await screen.press('Agregar descuento');
    expect(screen.errors()).toEqual(['Elige al menos un producto.']);
    expect(discounts()).toEqual([]);
    await screen.choose(`Taza${product.sku}`);
    await screen.press('Agregar descuento');
    expect(discounts()).toMatchObject([
      { type: 'amount', value: 5.5, scope: 'products', products: [product.id] },
    ]);
  });

  it('keeps no value if it is sold at cost, nor a category that does not apply', async () => {
    const { screen, discounts } = await prepare();
    await screen.write('#name', 'Al costo');
    await screen.write('#value', '30');
    await screen.choose('Una categoría');
    await screen.press('Agregar descuento');
    expect(screen.errors()).toEqual(['Elige una categoría.']);
    await screen.write('#category', 'Hogar');
    await screen.choose('Toda la venta');
    await screen.choose('Precio de compra');
    await screen.press('Agregar descuento');
    expect(discounts()).toMatchObject([{ type: 'cost', value: 0, scope: 'sale', category: '' }]);
  });

  it.each([
    ['value', '100.01', 'No puede pasar de 100%.'],
    ['value', '0', 'Escribe un número mayor que 0.'],
    ['value', '', 'Escribe un número mayor que 0.'],
    ['minPurchase', '-1', 'No puede ser negativo.'],
    ['to', '2026-11-30', 'No puede ser antes de la fecha de inicio.'],
    ['name', ' ', 'Este campo es obligatorio.'],
  ])('does not save a %s of «%s»', async (field, value, error) => {
    const { screen, navigate, discounts } = await prepare();
    await screen.write('#name', 'Navidad');
    await screen.write('#value', '10');
    await screen.write('#from', '2026-12-01');
    await screen.write(`#${field}`, value);
    await screen.press('Agregar descuento');
    expect(screen.errors()).toEqual([error]);
    expect(discounts()).toEqual([]);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('changes a discount and keeps its code', async () => {
    const { id, code } = await TestBed.inject(DiscountsService).add({
      name: 'Navidad',
      type: 'percentage',
      value: 10,
      scope: 'sale',
      category: '',
      products: [],
      minPurchase: 0,
      from: '',
      to: '',
      active: true,
    });
    const { screen, discounts } = await prepare({ id });
    expect(screen.field('#code').value).toBe(code);
    expect(screen.field('#value').value).toBe('10');
    await screen.write('#value', '15');
    await screen.field('[formControlName="active"]').click();
    await screen.press('Guardar cambios');
    expect(discounts()).toMatchObject([{ id, code, name: 'Navidad', value: 15, active: false }]);
  });

  it('stays with the reason if it could not be saved', async () => {
    const { screen, navigate, discounts } = await prepare();
    await screen.write('#name', 'Navidad');
    await screen.write('#value', '10');
    api.offline = true;
    await screen.press('Agregar descuento');
    expect(screen.errors()[0]).toContain('No se pudo guardar');
    expect(discounts()).toEqual([]);
    expect(navigate).not.toHaveBeenCalled();
  });
});
