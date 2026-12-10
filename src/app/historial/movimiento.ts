import { DatosProducto } from '../inventario/producto';

export const TIPOS_MOVIMIENTO = {
  agregar: 'Producto agregado',
  modificar: 'Producto modificado',
  existencias: 'Existencias agregadas',
  eliminar: 'Producto eliminado',
  imagen: 'Imágenes modificadas',
  imagenQuitada: 'Imágenes quitadas',
  venta: 'Venta',
  cancelacion: 'Venta cancelada',
  pago: 'Pago recibido',
  pagoQuitado: 'Pago quitado',
  descuentoAgregado: 'Descuento agregado',
  descuentoModificado: 'Descuento modificado',
  descuentoActivado: 'Descuento activado',
  descuentoDesactivado: 'Descuento desactivado',
  descuentoEliminado: 'Descuento eliminado',
  clienteAgregado: 'Cliente agregado',
  clienteModificado: 'Cliente modificado',
  clienteEliminado: 'Cliente eliminado',
  categoria: 'Categoría creada',
} as const;

export type TipoMovimiento = keyof typeof TIPOS_MOVIMIENTO;

export const CAMPOS_PRODUCTO: Record<keyof DatosProducto, string> = {
  nombre: 'Nombre',
  sku: 'SKU',
  categoria: 'Categoría',
  descripcion: 'Descripción',
  costo: 'Costo',
  precio: 'Precio de venta',
  existencia: 'Existencia',
  existenciaMinima: 'Existencia mínima',
};

/** Solo `despues` al agregar, solo `antes` al eliminar y ambos al modificar. */
export interface Cambio {
  /** En `imagenes` se anota cuántas hay. */
  campo: keyof DatosProducto | 'imagenes';
  antes?: string | number;
  despues?: string | number;
}

export interface Movimiento {
  id: string;
  fecha: string;
  tipo: TipoMovimiento;
  /** Nombre del producto, la categoría, el descuento o el cliente en ese momento. */
  nombre: string;
  sku?: string;
  productoId?: string;
  /** Explicación del cambio, si no se puede detallar por campos. */
  detalle?: string;
  /** La venta que movió las existencias o recibió el pago. */
  venta?: { id: string; folio: string };
  cambios: Cambio[];
}

/** Campos que difieren entre ambos; si falta uno, se incluyen todos los del otro. */
export function compararDatos(antes?: DatosProducto, despues?: DatosProducto): Cambio[] {
  return (Object.keys(CAMPOS_PRODUCTO) as (keyof DatosProducto)[])
    .filter((campo) => antes?.[campo] !== despues?.[campo])
    .map((campo) => ({
      campo,
      ...(antes && { antes: antes[campo] }),
      ...(despues && { despues: despues[campo] }),
    }));
}
