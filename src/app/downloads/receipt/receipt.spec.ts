import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../../data/test-api';
import { TestDownloads } from '../../data/test-downloads';
import { TestScreen } from '../../data/test-screen';
import { NotificationsService } from '../../notifications/notifications.service';
import { COLUMNS, Ticket } from '../ticket';
import { Receipt } from './receipt';

const ticket: Ticket = {
  title: 'Venta V-0001',
  fileName: 'venta-V-0001.pdf',
  subject: 'de la venta V-0001',
  columns: COLUMNS,
  rows: [{ text: 'TOTAL  $60.00', bold: true }],
};

describe('Receipt', () => {
  let downloads: TestDownloads;
  const share = vi.fn<(data: ShareData) => Promise<void>>();
  /** How the service answers when the logo is asked for. */
  const logo = vi.fn();
  beforeEach(async () => {
    downloads = new TestDownloads();
    logo.mockRejectedValue(new TypeError());
    vi.stubGlobal('fetch', logo);
    await open(new TestApi());
  });
  afterEach(() => {
    downloads.stop();
    share.mockReset();
    logo.mockReset();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'canShare');
    Reflect.deleteProperty(navigator, 'share');
  });

  async function prepare(canShare = false) {
    if (canShare) {
      for (const [name, value] of Object.entries({ canShare: () => true, share })) {
        Object.defineProperty(navigator, name, { value, configurable: true });
      }
    }
    const screen = await TestScreen.open(Receipt);
    screen.component.open(ticket);
    await screen.settle();
    return screen;
  }

  it('shows it and downloads it, with the name of the store if the logo is missing', async () => {
    const screen = await prepare();
    expect(screen.text('h2')).toBe('Venta V-0001');
    expect(screen.text('[role=group]')).toContain('TOTAL $60.00');
    await screen.press('Descargar PDF');
    await vi.waitFor(() => expect(downloads.files).toHaveLength(1));
    await screen.settle();
    expect(downloads.files[0].name).toBe('venta-V-0001.pdf');
    expect(await downloads.text()).toContain('ILUSIA');
    expect(screen.isOpen()).toBe(false);
    expect(TestBed.inject(NotificationsService).current()).toBe(
      'Se descargó el comprobante de la venta V-0001.',
    );
  });

  it('offers to share it only where files can be shared', async () => {
    const screen = await prepare();
    expect(() => screen.button('Compartir')).toThrow();
  });

  it('shares it as a file', async () => {
    const screen = await prepare(true);
    share.mockResolvedValue();
    await screen.press('Compartir');
    await vi.waitFor(() => expect(share).toHaveBeenCalledOnce());
    const { files, title } = share.mock.lastCall![0];
    expect(title).toBe('Venta V-0001');
    expect(files!.map((f) => f.name)).toEqual(['venta-V-0001.pdf']);
    expect(screen.errors()).toEqual([]);
  });

  it('says so if it could not be shared, but not if it was left', async () => {
    const screen = await prepare(true);
    share.mockRejectedValueOnce(new DOMException('', 'AbortError'));
    await screen.press('Compartir');
    await vi.waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    await screen.settle();
    expect(screen.errors()).toEqual([]);
    share.mockRejectedValueOnce(new Error());
    await screen.press('Compartir');
    await vi.waitFor(() => expect(share).toHaveBeenCalledTimes(2));
    await screen.settle();
    expect(screen.errors()[0]).toContain('No se pudo compartir');
  });

  // The last one: from then on, the logo is kept.
  it('has the logo once it can be loaded, and asks for it only once', async () => {
    const answer = (type: string) => ({
      ok: true,
      headers: new Headers({ 'Content-Type': type }),
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    });
    const screen = await prepare();
    const download = async (times: number) => {
      screen.component.open(ticket);
      await screen.settle();
      await screen.press('Descargar PDF');
      await vi.waitFor(() => expect(downloads.files).toHaveLength(times));
      return downloads.text();
    };
    logo.mockReset().mockResolvedValueOnce(answer('text/html'));
    expect(await download(1)).toContain('ILUSIA');
    logo.mockResolvedValueOnce(answer('image/jpeg'));
    const pdf = await download(2);
    expect(pdf).not.toContain('ILUSIA');
    expect(pdf).toContain('/Image');
    await download(3);
    expect(logo).toHaveBeenCalledTimes(2);
  });
});
