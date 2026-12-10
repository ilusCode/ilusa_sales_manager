export interface ProductData {
  sku: string;
  name: string;
  category: string;
  description: string;
  cost: number;
  price: number;
  stock: number;
  minStock: number;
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

export function hasLowStock(product: Product): boolean {
  return product.stock <= product.minStock;
}
