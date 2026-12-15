const DB_NAME = 'ilusia';
const STORE_NAME = 'imagenes';

/** The images each product had stored in the browser. */
export async function readLocalImages(): Promise<{ id: string; photos: Blob[] }[]> {
  if (!globalThis.indexedDB) return [];
  const database = await toPromise(indexedDB.open(DB_NAME));
  try {
    if (!database.objectStoreNames.contains(STORE_NAME)) return [];
    const store = database.transaction(STORE_NAME).objectStore(STORE_NAME);
    const [ids, values] = await Promise.all([
      toPromise(store.getAllKeys()),
      toPromise<(Blob | Blob[])[]>(store.getAll()),
    ]);
    // At first each product had a single image.
    return ids.map((id, i) => ({ id: String(id), photos: [values[i]].flat() }));
  } finally {
    database.close();
  }
}

function toPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('The browser database failed.'));
  });
}
