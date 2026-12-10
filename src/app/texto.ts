/** Para comparar textos sin distinguir mayúsculas, acentos ni espacios de los extremos. */
export function normalizar(texto: string): string {
  return texto.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
