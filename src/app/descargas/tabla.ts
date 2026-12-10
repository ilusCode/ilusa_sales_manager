export interface ColumnaTabla {
  titulo: string;
  /** Ancho en Excel, en caracteres. */
  ancho: number;
  formato?: 'moneda' | 'entero';
}

export interface Tabla {
  nombre: string;
  columnas: ColumnaTabla[];
  filas: (string | number)[][];
}
