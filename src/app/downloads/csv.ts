import { Table } from './table';

/** CSV with a BOM, so Excel keeps the accents. */
export function createCsv({ columns, rows }: Table): string {
  const lines = [columns.map((c) => c.title), ...rows];
  return '﻿' + lines.map((row) => row.map(cell).join(',') + '\r\n').join('');
}

function cell(value: string | number): string {
  if (typeof value === 'number') return String(value);
  // Text starting like this would run as a formula when opened in Excel.
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
