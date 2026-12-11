import { normalize } from '../text';

/** First three letters or digits of the category: "Papelería" gives PAP. */
export function skuPrefix(category: string): string {
  const letters = normalize(category).replace(/[^a-z0-9]/g, '');
  return letters.slice(0, 3).toUpperCase() || 'GEN';
}

/** Next consecutive SKU for the category, such as PAP-003, based on the ones already used. */
export function nextSku(category: string, used: string[]): string {
  const prefix = skuPrefix(category);
  const pattern = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  const numbers = used.map((sku) => Number(pattern.exec(sku)?.[1] ?? 0));
  const next = numbers.reduce((highest, n) => Math.max(highest, n), 0) + 1;
  return `${prefix}-${String(next).padStart(3, '0')}`;
}
