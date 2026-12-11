/** What is cleared once per browser; `doneKey` marks it as already cleared. */
const CLEANUPS = [
  {
    doneKey: 'ilusia.vaciado',
    backup: 'ilusia.antes-de-vaciar',
    keys: ['ilusia.inventario', 'ilusia.categorias', 'ilusia.ventas'],
  },
  {
    doneKey: 'ilusia.vaciado.historial',
    backup: 'ilusia.antes-de-vaciar.historial',
    keys: ['ilusia.historial'],
  },
  {
    doneKey: 'ilusia.vaciado.ventas',
    backup: 'ilusia.antes-de-vaciar.ventas',
    keys: ['ilusia.ventas'],
  },
];

/** Clears the data entered for testing, saving a backup first. Must run before the app starts. */
export function clearTestData(): void {
  try {
    for (const cleanup of CLEANUPS) clear(cleanup);
  } catch {
    // If the backup cannot be saved, nothing is cleared.
  }
}

function clear({ doneKey, backup, keys }: (typeof CLEANUPS)[number]): void {
  if (localStorage.getItem(doneKey)) return;
  const data = keys.flatMap((key) => {
    const value = localStorage.getItem(key);
    return value === null ? [] : [[key, value]];
  });
  if (data.length) localStorage.setItem(backup, JSON.stringify(Object.fromEntries(data)));
  localStorage.setItem(doneKey, new Date().toISOString());
  keys.forEach((key) => localStorage.removeItem(key));
}
