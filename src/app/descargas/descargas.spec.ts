import { crearCsv } from './csv';
import { Tabla } from './tabla';
import { crearXlsx } from './xlsx';
import { crc32 } from './zip';

const tabla: Tabla = {
  nombre: 'Inventario',
  columnas: [
    { titulo: 'Nombre', ancho: 20 },
    { titulo: 'Precio', ancho: 10, formato: 'moneda' },
  ],
  filas: [
    ['Café "grande", 1 L', 120.5],
    ['=1+1', 0],
    ['A & B <c>', -3],
  ],
};

describe('descargas', () => {
  it('CSV: escapa comillas y comas, y no deja pasar fórmulas', () => {
    expect(crearCsv(tabla)).toBe(
      '﻿Nombre,Precio\r\n"Café ""grande"", 1 L",120.5\r\n\'=1+1,0\r\nA & B <c>,-3\r\n',
    );
  });

  it('Excel: escapa el texto y guarda los números como números', () => {
    const contenido = new TextDecoder().decode(crearXlsx(tabla));
    expect(contenido.startsWith('PK')).toBe(true);
    expect(contenido).toContain('A &amp; B &lt;c&gt;');
    expect(contenido).toContain('<c r="B2" s="2"><v>120.5</v></c>');
    expect(contenido).toContain('<autoFilter ref="A1:B4"/>');
  });

  it('calcula el CRC-32 estándar', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
});
