export interface DatosProducto {
  sku: string;
  nombre: string;
  categoria: string;
  descripcion: string;
  costo: number;
  precio: number;
  existencia: number;
  existenciaMinima: number;
}

/** Lo que se captura; el SKU se genera solo. */
export type CapturaProducto = Omit<DatosProducto, 'sku'>;

export interface Producto extends DatosProducto {
  id: string;
  creado: string;
  modificado: string;
}

export const EXISTENCIA_MAXIMA = 999_999_999;

export function sePuedeEliminar(producto: Producto): boolean {
  return producto.existencia === 0;
}

export function tieneExistenciaBaja(producto: Producto): boolean {
  return producto.existencia <= producto.existenciaMinima;
}
