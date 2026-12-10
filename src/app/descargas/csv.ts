import { Tabla } from './tabla';

/** CSV con BOM, para que Excel respete los acentos. */
export function crearCsv({ columnas, filas }: Tabla): string {
  const lineas = [columnas.map((c) => c.titulo), ...filas];
  return '﻿' + lineas.map((fila) => fila.map(celda).join(',') + '\r\n').join('');
}

function celda(valor: string | number): string {
  if (typeof valor === 'number') return String(valor);
  // Un texto que empieza así se ejecutaría como fórmula al abrirlo en Excel.
  const texto = /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor;
  return /[",\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
}
