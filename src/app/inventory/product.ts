import { normalize } from '../text';

export interface ProductData {
  sku: string;
  name: string;
  category: string;
  description: string;
  cost: number;
  price: number;
  stock: number;
  minStock: number;
  /** The one the product came with, to sell it by scanning; the oldest ones do not have it. */
  barcode?: string;
}

/** What is entered; the SKU is generated. */
export type ProductInput = Omit<ProductData, 'sku'>;

/** What can be changed; without a stock, it stays as it is. */
export type ProductChanges = Omit<ProductInput, 'stock'> & { stock?: number };

export interface Product extends ProductData {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export const MAX_STOCK = 999_999_999;

export function canDelete(product: Product): boolean {
  return product.stock === 0;
}

/** Up to 48 letters, digits or symbols, without spaces. */
export function isBarcode(text: string): boolean {
  return /^[\x21-\x7E]{1,48}$/.test(text);
}

/** The product with that barcode or SKU, as when it is scanned. */
export function findByCode<T extends ProductData>(products: T[], code: string): T | undefined {
  const text = normalize(code);
  if (!text) return undefined;
  return products.find((p) => normalize(p.sku) === text || normalize(p.barcode ?? '') === text);
}

/** Its name, SKU and barcode, to find it by any of them. */
export function searchText({ name, sku, barcode = '' }: ProductData): string {
  return normalize(`${name} ${sku} ${barcode}`);
}

export function hasLowStock(product: Product): boolean {
  return product.stock <= product.minStock;
}
