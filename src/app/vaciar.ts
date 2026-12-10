/** Lo que se elimina una sola vez por navegador; `hecho` indica que ya se eliminó. */
const LIMPIEZAS = [
  {
    hecho: 'ilusia.vaciado',
    copia: 'ilusia.antes-de-vaciar',
    claves: ['ilusia.inventario', 'ilusia.categorias', 'ilusia.ventas'],
  },
  {
    hecho: 'ilusia.vaciado.historial',
    copia: 'ilusia.antes-de-vaciar.historial',
    claves: ['ilusia.historial'],
  },
  {
    hecho: 'ilusia.vaciado.ventas',
    copia: 'ilusia.antes-de-vaciar.ventas',
    claves: ['ilusia.ventas'],
  },
];

/**
 * Elimina los datos que se capturaron de prueba y antes guarda una copia. Debe ejecutarse antes de
 * iniciar la aplicación.
 */
export function vaciarDatosDePrueba(): void {
  try {
    for (const limpieza of LIMPIEZAS) vaciar(limpieza);
  } catch {
    // Sin poder guardar la copia, no se elimina nada.
  }
}

function vaciar({ hecho, copia, claves }: (typeof LIMPIEZAS)[number]): void {
  if (localStorage.getItem(hecho)) return;
  const datos = claves.flatMap((clave) => {
    const valor = localStorage.getItem(clave);
    return valor === null ? [] : [[clave, valor]];
  });
  if (datos.length) localStorage.setItem(copia, JSON.stringify(Object.fromEntries(datos)));
  localStorage.setItem(hecho, new Date().toISOString());
  claves.forEach((clave) => localStorage.removeItem(clave));
}
