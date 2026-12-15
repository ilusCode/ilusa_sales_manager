import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { open, setStock, TestApi } from '../../data/test-api';
import { addCustomer, addProduct } from '../../data/test-data';
import { TestScreen } from '../../data/test-screen';
import { OrdersService } from '../../orders/orders.service';
import { InventoryService } from '../inventory.service';
import { ProductDetail } from './detail';

describe('ProductDetail', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  it('says so if there is no such product', async () => {
    const screen = await TestScreen.open(ProductDetail, { id: 'none' });
    expect(screen.text('h1')).toBe('Producto no encontrado');
  });

  it('shows its data and the orders it is kept for', async () => {
    const { id } = await addProduct({ barcode: '7501031311309', minStock: 10 });
    const { id: customerId } = await addCustomer();
    const order = await TestBed.inject(OrdersService).record({
      customerId,
      lines: [{ productId: id, quantity: 2 }],
      total: 40,
    });
    const screen = await TestScreen.open(ProductDetail, { id });
    const data = screen.text('dl');
    expect(data).toContain('Código de barras 7501031311309');
    expect(data).toContain(`${order.folio} Ana: 2`);
    expect(data).toContain('Precio de venta $20.00');
    expect(data).toContain('Sin descripción');
    expect(screen.element.querySelector('[aria-label="Existencia baja"]')).not.toBeNull();
  });

  it('offers one label even if there are none left', async () => {
    const { id } = await addProduct({ stock: 0 });
    const screen = await TestScreen.open(ProductDetail, { id });
    await screen.press('Descargar etiquetas');
    expect(screen.field('#labels-quantity').value).toBe('1');
  });

  it('cannot be removed while there are some left', async () => {
    const { id } = await addProduct();
    const screen = await TestScreen.open(ProductDetail, { id });
    await screen.press('Eliminar');
    expect(screen.text('app-delete-product h2')).toBe('No se puede eliminar');
    expect(screen.text('#delete-product-text')).toContain('todavía tiene existencia: 10');
    expect(() => screen.button('Eliminar')).toThrow();
  });

  it('goes back to the inventory after removing it', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { id } = await addProduct();
    await setStock(id, 0);
    const screen = await TestScreen.open(ProductDetail, { id });
    await screen.press('Eliminar');
    await screen.press('Cancelar');
    await screen.press('Eliminar');
    api.offline = true;
    await screen.press('Eliminar');
    expect(screen.errors()[0]).toContain('No se pudo eliminar');
    expect(navigate).not.toHaveBeenCalled();
    api.offline = false;
    await screen.press('Eliminar');
    expect(TestBed.inject(InventoryService).get(id)).toBeUndefined();
    expect(navigate).toHaveBeenCalledWith(['/inventory'], { replaceUrl: true });
    expect(screen.text()).not.toContain('Producto no encontrado');
  });
});
