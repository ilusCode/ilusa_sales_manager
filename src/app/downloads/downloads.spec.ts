import { createCsv } from './csv';
import { Table } from './table';
import { createXlsx } from './xlsx';
import { crc32 } from './zip';
import { code128, code128Values } from './code128';
import { createLabels } from './labels';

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

describe('labels', () => {
  it('encodes Code 128, with the digits in pairs', () => {
    // Start B, C, A, J, -, 0, 0, 3, checksum, stop.
    expect(code128Values('CAJ-003')).toEqual([104, 35, 33, 42, 13, 16, 16, 19, 74, 106]);
    // Start C, 75 01 23 45 67 89, then the last digit in set B.
    expect(code128Values('7501234567890')).toEqual([105, 75, 1, 23, 45, 67, 89, 100, 16, 68, 106]);
    expect(code128('A').reduce((sum, w) => sum + w, 0)).toBe(11 * 3 + 13);
    expect(() => code128Values('ñ')).toThrow();
  });

  it('puts 30 labels on each page', () => {
    const label = { name: 'Taza…', code: 'HOG-001', price: '$20.00' };
    // Read as Windows-1252, the encoding of the fonts.
    const pdf = new TextDecoder('windows-1252').decode(
      createLabels('Etiquetas', Array(31).fill(label)),
    );
    expect(pdf.match(/\/Type \/Page /g)?.length).toBe(2);
    expect(pdf.match(/\(Taza…\) Tj/g)?.length).toBe(31);
  });
});
