import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { open, setStock, TestApi } from '../../data/test-api';
import { TestScreen } from '../../data/test-screen';
import { HistoryService } from '../../history/history.service';
import { InventoryService } from '../inventory.service';
import { ProductForm } from './form';

describe('ProductForm', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  const mug = {
    name: 'Taza',
    category: 'Hogar',
    description: '',
    cost: 10,
    price: 20,
    stock: 5,
    minStock: 1,
    barcode: '750100',
  };

  /** With a mug already in the inventory; `change` opens the form for it. */
  async function prepare(change = false) {
    const inventory = TestBed.inject(InventoryService);
    const { id } = await inventory.add(mug);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const screen = await TestScreen.open(ProductForm, change ? { id } : {});
    return { screen, inventory, navigate, id, product: () => inventory.get(id)! };
  }

  async function fill(screen: TestScreen<ProductForm>, values: Record<string, string> = {}) {
    const all = { name: 'Plato', category: 'Hogar', cost: '7.5', price: '15', stock: '3' };
    for (const [field, value] of Object.entries({ ...all, ...values })) {
      await screen.write(`#${field}`, value);
    }
  }

  it('adds the product with the next SKU of its category, and opens it', async () => {
    const { screen, inventory, navigate, product } = await prepare();
    await fill(screen, { name: ' Plato ', barcode: '750200' });
    const sku = screen.field('#sku').value;
    await screen.press('Agregar producto');
    const added = inventory.products().find((p) => p.name === 'Plato')!;
    expect(added).toMatchObject({
      sku,
      category: 'Hogar',
      cost: 7.5,
      price: 15,
      stock: 3,
      minStock: 0,
      barcode: '750200',
    });
    expect(sku).not.toBe(product().sku);
    expect(navigate).toHaveBeenCalledWith(['/inventory', added.id]);
  });

  it('says what is missing only when trying to save', async () => {
    const { screen, inventory, navigate } = await prepare();
    expect(screen.errors()).toEqual([]);
    await screen.press('Agregar producto');
    // Name, category, cost, price and stock.
    expect(screen.errors()).toEqual(Array(5).fill('Este campo es obligatorio.'));
    expect(inventory.products().length).toBe(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it.each([
    ['price', '-1', 'No puede ser negativo.'],
    ['cost', '-0.01', 'No puede ser negativo.'],
    ['stock', '1.5', 'Escribe un número entero.'],
    ['name', '   ', 'Este campo es obligatorio.'],
    ['barcode', '75 01', 'Usa hasta 48 letras, números o símbolos, sin espacios.'],
    ['barcode', '750100', 'Ya lo tiene el producto «Taza».'],
  ])('does not save a %s of «%s»', async (field, value, error) => {
    const { screen, inventory } = await prepare();
    await fill(screen, { [field]: value });
    await screen.press('Agregar producto');
    expect(screen.errors()).toEqual([error]);
    expect(inventory.products().length).toBe(1);
  });

  it('changes the price and keeps what was sold in the meantime', async () => {
    const { screen, navigate, id, product } = await prepare(true);
    expect(screen.field('#price').value).toBe('20');
    await screen.write('#price', '25');
    await setStock(id, 2);
    await screen.press('Guardar cambios');
    expect(product()).toMatchObject({ price: 25, stock: 2, sku: product().sku });
    expect(navigate).toHaveBeenCalledWith(['/inventory', id]);
  });

  it('lowers the stock only after confirming it with a reason', async () => {
    const { screen, navigate, product } = await prepare(true);
    await screen.write('#stock', '3');
    await screen.press('Guardar cambios');
    expect(screen.isOpen()).toBe(true);
    expect(product().stock).toBe(5);
    await screen.press('Disminuir y guardar');
    expect(screen.errors()).toEqual(['Elige un motivo.']);
    expect(product().stock).toBe(5);
    await screen.choose('Merma o producto dañado');
    await screen.press('Disminuir y guardar');
    expect(product().stock).toBe(3);
    expect(TestBed.inject(HistoryService).entries().at(-1)?.detail).toContain('Merma');
    expect(navigate).toHaveBeenCalled();
  });

  it('does not raise the stock', async () => {
    const { screen, navigate, product } = await prepare(true);
    await screen.write('#stock', '8');
    await screen.press('Guardar cambios');
    expect(screen.text()).toContain('No puedes aumentar la existencia');
    await screen.press('Dejar en 5');
    expect(screen.field('#stock').value).toBe('5');
    expect(product().stock).toBe(5);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('stays with the reason if it could not be saved', async () => {
    const { screen, inventory, navigate } = await prepare();
    await fill(screen);
    api.offline = true;
    await screen.press('Agregar producto');
    expect(screen.errors()[0]).toContain('No se pudo guardar');
    expect(inventory.products().length).toBe(1);
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.button('Agregar producto').disabled).toBe(false);
  });
});
