import { open, TestApi } from '../../data/test-api';
import { addProduct } from '../../data/test-data';
import { TestDownloads } from '../../data/test-downloads';
import { TestScreen } from '../../data/test-screen';
import { DownloadInventory } from './download-inventory';

describe('DownloadInventory', () => {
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

  async function prepare() {
    const products = [await addProduct({ description: 'Azul' })];
    const screen = await TestScreen.open(DownloadInventory, { products });
    screen.component.open();
    await screen.settle();
    return { screen, products };
  }

  it('says how many it will have', async () => {
    const { screen } = await prepare();
    expect(screen.text('p')).toBe('Se descargará 1 producto');
    await screen.press('Cancelar');
    expect(screen.isOpen()).toBe(false);
  });

  it('downloads them for Excel', async () => {
    const { screen } = await prepare();
    await screen.press('Excel');
    expect(downloads.files[0].name).toBe('inventario-2026-12-15.xlsx');
    expect(await downloads.text()).toMatch(/^PK/);
    expect(screen.isOpen()).toBe(false);
  });

  it('downloads them as text, with a column for each piece of data', async () => {
    const { screen } = await prepare();
    await screen.press('CSV');
    expect(downloads.files[0].name).toBe('inventario-2026-12-15.csv');
    const [titles, row] = (await downloads.text()).split(/\r?\n/);
    expect(titles).toContain('Nombre');
    expect(titles).toContain('Precio de venta');
    expect(row).toContain('Taza');
    expect(row).toContain('Azul');
  });

  it('downloads them for other programs', async () => {
    const { screen, products } = await prepare();
    await screen.press('JSON');
    expect(JSON.parse(await downloads.text())).toEqual(products);
  });

  it('says so if the file could not be created', async () => {
    const { screen } = await prepare();
    downloads.broken = true;
    await screen.press('CSV');
    expect(screen.errors()[0]).toContain('No se pudo crear el archivo');
    expect(screen.isOpen()).toBe(true);
  });
});
