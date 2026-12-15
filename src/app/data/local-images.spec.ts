import { readLocalImages } from './local-images';

/** An answer of the browser's database, which arrives later. */
function request<T>(result: T, error?: Error) {
  const r = { result, error, onsuccess: () => {}, onerror: () => {} };
  setTimeout(() => (error ? r.onerror() : r.onsuccess()));
  return r;
}

describe('readLocalImages', () => {
  afterEach(() => vi.unstubAllGlobals());

  function stub(stores: string[], error?: Error) {
    const photo = new Blob(['1']);
    const photos = [new Blob(['2']), new Blob(['3'])];
    const close = vi.fn();
    const store = {
      getAllKeys: () => request(['p1', 2]),
      getAll: () => request([photo, photos], error),
    };
    const database = {
      close,
      objectStoreNames: { contains: (name: string) => stores.includes(name) },
      transaction: () => ({ objectStore: () => store }),
    };
    vi.stubGlobal('indexedDB', { open: () => request(database) });
    return { photo, photos, close };
  }

  it('reads the photos of each product, whether it had one or several', async () => {
    const { photo, photos, close } = stub(['imagenes']);
    expect(await readLocalImages()).toEqual([
      { id: 'p1', photos: [photo] },
      { id: '2', photos },
    ]);
    expect(close).toHaveBeenCalledOnce();
  });

  it('has none in a browser that never had them', async () => {
    const { close } = stub([]);
    expect(await readLocalImages()).toEqual([]);
    expect(close).toHaveBeenCalledOnce();
    vi.stubGlobal('indexedDB', undefined);
    expect(await readLocalImages()).toEqual([]);
  });

  it('fails, and closes it, if they cannot be read', async () => {
    const { close } = stub(['imagenes'], new Error('broken'));
    await expect(readLocalImages()).rejects.toThrow('broken');
    expect(close).toHaveBeenCalledOnce();
  });
});
