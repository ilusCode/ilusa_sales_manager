import { toLines } from '../text';
import { PdfContent, PdfRow } from './pdf';

/** A receipt, the same on screen and in the PDF. */
export interface Ticket extends PdfContent {
  fileName: string;
  /** Completes the sentence "Se descargó el comprobante…". */
  subject: string;
}

export const COLUMNS = 36;
export const SEPARATOR: PdfRow = { text: '-'.repeat(COLUMNS) };
export const BLANK: PdfRow = { text: '' };

export function centered(text: string, bold = false): PdfRow[] {
  return wrap(text).map((t) => ({
    text: ' '.repeat(Math.floor((COLUMNS - t.length) / 2)) + t,
    bold,
  }));
}

/** A text on each side; if they do not fit together, the second one moves to the next row. */
export function spread(left: string, right: string, bold = false): PdfRow[] {
  const [a, b] = [left, right].map((t) => t.replace(/\s/g, ' '));
  const rows =
    a.length + b.length < COLUMNS ? [a + b.padStart(COLUMNS - a.length)] : [a, b.padStart(COLUMNS)];
  return rows.map((text) => ({ text, bold }));
}

/** Like `spread`, but the value may take several rows. */
export function labeled(name: string, value: string): PdfRow[] {
  return name.length + value.length < COLUMNS
    ? spread(name, value)
    : wrap(`${name}: ${value}`).map((text) => ({ text }));
}

export function wrap(text: string): string[] {
  return toLines(text, COLUMNS);
}
