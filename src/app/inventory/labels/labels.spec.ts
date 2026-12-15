import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../../data/test-api';
import { addProduct } from '../../data/test-data';
import { TestDownloads } from '../../data/test-downloads';
import { TestScreen } from '../../data/test-screen';
import { NotificationsService } from '../../notifications/notifications.service';
import { Labels } from './labels';

describe('Labels', () => {
  let downloads: TestDownloads;
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 15, 12) });
    downloads = new TestDownloads();
    await open(new TestApi());
  });
  afterEach(() => {
    downloads.stop();
    vi.useRealTimers();
  });

  /** Opens the dialog for a mug, and for a plate with a barcode if `both`. */
  async function prepare(quantity: number, both = false) {
    const mug = await addProduct();
    const plate = await addProduct({ name: 'Plato', barcode: '7501031311309' });
    const screen = await TestScreen.open(Labels);
    const requests = [
      { product: mug, quantity },
      ...(both ? [{ product: plate, quantity: 1 }] : []),
    ];
    screen.component.open(requests, 'prueba');
    await screen.settle();
    return { screen, mug };
  }

  const of = (name: string) => `[aria-label="Etiquetas de ${name}"]`;

  it('downloads the labels of a product', async () => {
    const { screen, mug } = await prepare(3);
    expect(screen.text('#labels-text')).toContain(`el código ${mug.sku} (su SKU`);
    await screen.press('Descargar');
    expect(downloads.files.map((f) => f.name)).toEqual(['etiquetas-prueba-2026-12-15.pdf']);
    expect(await downloads.text()).toMatch(/^%PDF/);
    expect(screen.isOpen()).toBe(false);
    expect(TestBed.inject(NotificationsService).current()).toContain('Etiquetas descargadas');
  });

  it('does not accept a quantity that is not a whole number from 1', async () => {
    const { screen } = await prepare(3);
    for (const quantity of ['0', '1.5', '-1', '']) {
      await screen.write('#labels-quantity', quantity);
      await screen.press('Descargar');
      expect(screen.errors()).toEqual(['Escribe un número entero del 1 al 1500.']);
    }
    await screen.write('#labels-quantity', '1501');
    await screen.press('Descargar');
    expect(screen.errors()).toEqual(['El máximo es de 1500 etiquetas por archivo.']);
    expect(downloads.files).toEqual([]);
  });

  it('adds up those of several products, and leaves out the ones with 0', async () => {
    const { screen } = await prepare(30, true);
    expect(screen.text('[role=status]')).toBe('31 etiquetas en 2 hojas');
    await screen.write(of('Taza'), '0');
    expect(screen.text('[role=status]')).toBe('1 etiqueta en 1 hoja');
    await screen.write(of('Plato'), '0');
    await screen.press('Descargar');
    expect(screen.errors()).toEqual(['Escribe cuántas etiquetas quieres de al menos un producto.']);
    await screen.write(of('Plato'), '1.5');
    await screen.press('Descargar');
    expect(screen.errors()).toEqual(['Revisa las cantidades.']);
    await screen.write(of('Plato'), '2');
    await screen.press('Descargar');
    expect(downloads.files).toHaveLength(1);
  });

  it('suggests no less than 0', async () => {
    const { screen } = await prepare(-4, true);
    expect(screen.field(of('Taza')).value).toBe('0');
    await screen.press('Cancelar');
    expect(screen.isOpen()).toBe(false);
  });

  it('suggests no more than fit in a file', async () => {
    const { screen } = await prepare(9000);
    expect(screen.field('#labels-quantity').value).toBe('1500');
  });

  it('says so if the file could not be created', async () => {
    const { screen } = await prepare(1);
    downloads.broken = true;
    await screen.press('Descargar');
    expect(screen.errors()[0]).toContain('No se pudo crear el archivo');
    expect(screen.isOpen()).toBe(true);
  });
});
