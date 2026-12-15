import { ProductData } from '../inventory/product';

export const ENTRY_TYPES = {
  add: 'Producto agregado',
  update: 'Producto modificado',
  stockLowered: 'Existencia disminuida',
  /** No longer used, but there may be some. */
  stock: 'Existencias agregadas',
  purchase: 'Entrada de mercancía',
  purchaseCanceled: 'Entrada cancelada',
  remove: 'Producto eliminado',
  image: 'Imágenes modificadas',
  imageRemoved: 'Imágenes quitadas',
  sale: 'Venta',
  saleUpdated: 'Venta modificada',
  cancellation: 'Venta cancelada',
  return: 'Devolución',
  payment: 'Pago recibido',
  paymentRemoved: 'Pago quitado',
  dueDate: 'Fecha límite de pago',
  order: 'Pedido',
  orderUpdated: 'Pedido modificado',
  orderContacted: 'Cliente contactado',
  orderNoAnswer: 'Cliente no contesta',
  orderReady: 'Pedido listo',
  orderNotReady: 'Pedido sin preparar',
  orderPartlyDelivered: 'Entrega parcial de pedido',
  orderDelivered: 'Pedido entregado',
  orderCanceled: 'Pedido cancelado',
  deposit: 'Anticipo recibido',
  depositRemoved: 'Anticipo quitado',
  expenseAdded: 'Gasto registrado',
  expenseUpdated: 'Gasto modificado',
  expenseRemoved: 'Gasto eliminado',
  cashCut: 'Corte de caja',
  discountAdded: 'Descuento agregado',
  discountUpdated: 'Descuento modificado',
  discountEnabled: 'Descuento activado',
  discountDisabled: 'Descuento desactivado',
  discountRemoved: 'Descuento eliminado',
  customerAdded: 'Cliente agregado',
  customerUpdated: 'Cliente modificado',
  customerRemoved: 'Cliente eliminado',
  category: 'Categoría creada',
} as const;

export type EntryType = keyof typeof ENTRY_TYPES;

export const PRODUCT_FIELDS: Record<keyof ProductData, string> = {
  name: 'Nombre',
  sku: 'SKU',
  category: 'Categoría',
  description: 'Descripción',
  cost: 'Costo',
  price: 'Precio de venta',
  stock: 'Existencia',
  minStock: 'Existencia mínima',
  barcode: 'Código de barras',
};

/** Only `after` when adding, only `before` when removing, and both when updating. */
export interface Change {
  /** For `images`, how many there are. */
  field: keyof ProductData | 'images';
  before?: string | number;
  after?: string | number;
}

export interface HistoryEntry {
  id: string;
  date: string;
  type: EntryType;
  /** Name of the product, category, discount, customer or expense at that moment. */
  name: string;
  sku?: string;
  productId?: string;
  /** The discount's code. */
  code?: string;
  /** Explanation of the change, if it cannot be detailed by field. */
  detail?: string;
  /** The sale that moved the stock or received the payment. */
  sale?: { id: string; folio: string };
  /** The order it is about. */
  order?: { id: string; folio: string };
  changes: Change[];
  /** Who made it, by name; the service writes it. Earlier entries have none. */
  user?: string;
  /** And by user name, which tells apart two people with the same name. */
  username?: string;
}

/** Fields that differ between both; if one is missing, all the fields of the other are included. */
export function compareData(before?: ProductData, after?: ProductData): Change[] {
  return (Object.keys(PRODUCT_FIELDS) as (keyof ProductData)[])
    .filter((field) => before?.[field] !== after?.[field])
    .map((field) => ({
      field,
      ...(before && { before: before[field] }),
      ...(after && { after: after[field] }),
    }));
}
