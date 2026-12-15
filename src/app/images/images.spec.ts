import { TestBed } from '@angular/core/testing';
import { open, TestApi } from '../data/test-api';
import { addProduct } from '../data/test-data';
import { TestScreen } from '../data/test-screen';
import { HistoryService } from '../history/history.service';
import { Gallery } from './gallery/gallery';
import { createPicture, ImagesService, MAX_IMAGES, Picture } from './images.service';
import { prepareImage } from './prepare-image';

describe('ImagesService', () => {
  let api: TestApi;
  beforeEach(() => open((api = new TestApi())));

  const photo = (): Picture => ({ url: 'blob:1', data: new Blob(['x']) });
  const last = () => TestBed.inject(HistoryService).entries().at(-1);

  it('uploads only the new ones, keeps their order and writes it down', async () => {
    const images = TestBed.inject(ImagesService);
    const product = await addProduct();
    expect(images.url(product.id)).toBeUndefined();
    expect(images.of(undefined)).toEqual([]);

    await images.update(product, [photo(), photo()]);
    expect(images.of(product.id).map((i) => i.file)).toEqual(['file-1', 'file-2']);
    expect(images.url(product.id)).toBe('/api/files/file-1');
    expect(last()).toMatchObject({
      type: 'image',
      name: 'Taza',
      changes: [{ field: 'images', before: 0, after: 2 }],
    });

    const [first, second] = images.of(product.id);
    await images.update(product, [second, first]);
    expect(images.of(product.id).map((i) => i.file)).toEqual(['file-2', 'file-1']);
    expect(api.uploads).toBe(2);
    expect(last()).toMatchObject({ type: 'image', changes: [] });
  });

  it('removes them all', async () => {
    const images = TestBed.inject(ImagesService);
    const product = await addProduct();
    await images.update(product, [photo()]);
    await images.update(product, []);
    expect(images.of(product.id)).toEqual([]);
    expect(api.data.images).toEqual([]);
    expect(last()).toMatchObject({ type: 'imageRemoved' });
  });

  it('does nothing without any, and refuses too many', async () => {
    const images = TestBed.inject(ImagesService);
    const product = await addProduct();
    const { revision } = api;
    await images.update(product, []);
    await expect(
      images.update(product, Array.from({ length: MAX_IMAGES + 1 }, photo)),
    ).rejects.toThrow();
    expect(api.revision).toBe(revision);
    expect(api.uploads).toBe(0);
  });
});

describe('prepareImage', () => {
  const draw = vi.fn();
  const close = vi.fn();
  let converted: Blob | null;
  let size: number[];
  beforeEach(() => {
    converted = new Blob(['jpeg']);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: vi.fn(),
      drawImage: draw,
    } as unknown as CanvasRenderingContext2D as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      done,
      type,
    ) {
      size = [this.width, this.height];
      expect(type).toBe('image/jpeg');
      done(converted);
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const from = (width: number, height: number) => {
    vi.stubGlobal('createImageBitmap', async () => ({ width, height, close }));
    return prepareImage(new Blob(['x']));
  };

  it('makes the large ones smaller, and leaves the small ones as they are', async () => {
    expect(await from(4000, 3000)).toBe(converted);
    expect(size).toEqual([800, 600]);
    expect(draw.mock.lastCall!.slice(1)).toEqual([0, 0, 800, 600]);
    await from(300, 200);
    expect(size).toEqual([300, 200]);
    await from(8000, 1);
    expect(size).toEqual([800, 1]);
    expect(close).toHaveBeenCalledTimes(3);
  });

  it('fails if it cannot be converted', async () => {
    converted = null;
    await expect(from(10, 10)).rejects.toThrow();
  });
});

describe('createPicture', () => {
  it('can be shown before it is uploaded', () => {
    const before = URL.createObjectURL;
    URL.createObjectURL = () => 'blob:1';
    const data = new Blob(['x']);
    expect(createPicture(data)).toEqual({ data, url: 'blob:1' });
    URL.createObjectURL = before;
  });
});

describe('Gallery', () => {
  const open = (count: number) =>
    TestScreen.open(Gallery, {
      images: Array.from({ length: count }, (_, i) => ({ url: `/${i + 1}.jpg` })),
      icon: 'tag',
      name: 'Taza',
    });

  const swipe = async (screen: TestScreen<Gallery>, to: number, how: object = {}) => {
    const image = screen.element.querySelector('app-product-image')!;
    const send = (type: string, clientX: number) =>
      image.dispatchEvent(
        Object.assign(new MouseEvent(type, { clientX }), { isPrimary: true, ...how }),
      );
    send('pointerdown', 100);
    send('pointerup', to);
    await screen.settle();
  };

  it('goes around them with the buttons', async () => {
    const screen = await open(3);
    expect(screen.text('[role=status]')).toBe('Imagen 1 de 3');
    await screen.press('Imagen anterior');
    expect(screen.text('[role=status]')).toBe('Imagen 3 de 3');
    await screen.press('Imagen siguiente');
    await screen.press('Imagen siguiente');
    expect(screen.text('[role=status]')).toBe('Imagen 2 de 3');
    await screen.press('Ver imagen 3 de 3');
    expect(screen.button('Ver imagen 3 de 3').getAttribute('aria-pressed')).toBe('true');
  });

  it('goes around them with a finger, but not with a small movement or a second finger', async () => {
    const screen = await open(3);
    await swipe(screen, 40);
    expect(screen.text('[role=status]')).toBe('Imagen 2 de 3');
    await swipe(screen, 160);
    expect(screen.text('[role=status]')).toBe('Imagen 1 de 3');
    await swipe(screen, 80);
    await swipe(screen, 0, { isPrimary: false });
    expect(screen.text('[role=status]')).toBe('Imagen 1 de 3');
  });

  it('has nothing to choose with only one', async () => {
    const screen = await open(1);
    expect(screen.element.querySelectorAll('button')).toHaveLength(0);
  });
});
