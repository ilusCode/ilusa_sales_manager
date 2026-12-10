import { normalizar } from '../texto';

/** Primeras tres letras o números de la categoría: «Papelería» da PAP. */
export function prefijoSku(categoria: string): string {
  const letras = normalizar(categoria).replace(/[^a-z0-9]/g, '');
  return letras.slice(0, 3).toUpperCase() || 'GEN';
}

/** Siguiente SKU consecutivo de la categoría, como PAP-003, según los que ya se han usado. */
export function siguienteSku(categoria: string, usados: string[]): string {
  const prefijo = prefijoSku(categoria);
  const patron = new RegExp(`^${prefijo}-(\\d+)$`, 'i');
  const numeros = usados.map((sku) => Number(patron.exec(sku)?.[1] ?? 0));
  const siguiente = numeros.reduce((mayor, n) => Math.max(mayor, n), 0) + 1;
  return `${prefijo}-${String(siguiente).padStart(3, '0')}`;
}
