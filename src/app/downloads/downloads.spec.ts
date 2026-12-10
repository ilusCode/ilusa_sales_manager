import { createCsv } from './csv';
import { Table } from './table';
import { createXlsx } from './xlsx';
import { crc32 } from './zip';

const table: Table = {
  name: 'Inventario',
  columns: [
    { title: 'Nombre', width: 20 },
    { title: 'Precio', width: 10, format: 'currency' },
  ],
  rows: [
    ['Café "grande", 1 L', 120.5],
    ['=1+1', 0],
    ['A & B <c>', -3],
  ],
};

describe('downloads', () => {
  it('CSV: escapes quotes and commas, and blocks formulas', () => {
    expect(createCsv(table)).toBe(
      '﻿Nombre,Precio\r\n"Café ""grande"", 1 L",120.5\r\n\'=1+1,0\r\nA & B <c>,-3\r\n',
    );
  });

  it('Excel: escapes text and stores numbers as numbers', () => {
    const content = new TextDecoder().decode(createXlsx(table));
    expect(content.startsWith('PK')).toBe(true);
    expect(content).toContain('A &amp; B &lt;c&gt;');
    expect(content).toContain('<c r="B2" s="2"><v>120.5</v></c>');
    expect(content).toContain('<autoFilter ref="A1:B4"/>');
  });

  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });
});
