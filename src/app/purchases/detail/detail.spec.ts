import { TestBed } from '@angular/core/testing';
import { CashService } from '../../cash/cash.service';
import { open, setStock, TestApi } from '../../data/test-api';
import { addProduct } from '../../data/test-data';
import { TestScreen } from '../../data/test-screen';
import { InventoryService } from '../../inventory/inventory.service';
import { PurchasesService } from '../purchases.service';
import { PurchaseDetail } from './detail';

describe('PurchaseDetail', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  /** A purchase of 5 mugs at $12, with 10 there were. */
  async function prepare(paidWithCash = false) {
    const purchases = TestBed.inject(PurchasesService);
    const { id: productId } = await addProduct();
    const { id } = await purchases.record({
      supplier: 'Mayorista',
      lines: [{ productId, quantity: 5, cost: 12 }],
      paidWithCash,
    });
    const screen = await TestScreen.open(PurchaseDetail, { id });
    const stock = () => TestBed.inject(InventoryService).get(productId)?.stock;
    return { screen, productId, stock, id, purchase: () => purchases.get(id)! };
  }

  it('says so if there is no such purchase', async () => {
    const screen = await TestScreen.open(PurchaseDetail, { id: 'none' });
    expect(screen.text('h1')).toBe('Entrada no encontrada');
  });

  it('shows what was bought', async () => {
    const { screen } = await prepare(true);
    expect(screen.text('dl')).toContain('Proveedor Mayorista');
    expect(screen.text('dl')).toContain('Pagada con efectivo de la caja Sí');
    expect(screen.texts()[0]).toContain('5 $12.00 $60.00');
    expect(screen.text('tfoot')).toContain('$60.00');
  });

  it('offers as many labels as were bought', async () => {
    const { screen } = await prepare();
    await screen.press('Descargar etiquetas');
    expect(screen.field('#labels-quantity').value).toBe('5');
  });

  it('cancels it only after confirming, with its expense', async () => {
    const { screen, stock, purchase } = await prepare(true);
    const expenses = TestBed.inject(CashService).expenses;
    expect(expenses()).toHaveLength(1);
    await screen.press('Cancelar entrada');
    expect(screen.text('#cancel-text')).toContain('También se quitará el gasto de la caja.');
    await screen.press('Volver');
    expect(stock()).toBe(15);
    await screen.press('Cancelar entrada');
    await screen.press('Cancelar entrada');
    expect(purchase().canceledAt).toBeDefined();
    expect(stock()).toBe(10);
    expect(expenses()).toEqual([]);
    expect(screen.text('h1')).toContain('Cancelada');
    expect(() => screen.button('Descargar etiquetas')).toThrow();
  });

  it('cannot be canceled once its products were sold', async () => {
    const { screen, productId } = await prepare();
    await setStock(productId, 2);
    await screen.settle();
    await screen.press('Cancelar entrada');
    expect(screen.text('#cancel-text')).toContain('Falta existencia de: Taza.');
    expect(() => screen.button('Cancelar entrada')).toThrow();
  });

  it('says so if it could not be canceled', async () => {
    const { screen, purchase } = await prepare();
    await screen.press('Cancelar entrada');
    api.offline = true;
    await screen.press('Cancelar entrada');
    expect(screen.errors()[0]).toContain('No se pudo cancelar');
    expect(purchase().canceledAt).toBeUndefined();
  });

  it('still shows what was bought after removing the product', async () => {
    const { id, productId } = await prepare();
    api.data.products = [];
    await open(api);
    const screen = await TestScreen.open(PurchaseDetail, { id });
    expect(screen.texts()[0]).toContain('Taza');
    expect(screen.element.querySelector(`a[href="/inventory/${productId}"]`)).toBeNull();
  });
});
