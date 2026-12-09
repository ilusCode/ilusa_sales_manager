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

export interface Producto extends DatosProducto {
  id: string;
  creado: string;
  modificado: string;
}

export function tieneExistenciaBaja(producto: Producto): boolean {
  return producto.existencia <= producto.existenciaMinima;
}
