export interface PdfRow {
  text: string;
  bold?: boolean;
}

export interface PdfContent {
  title: string;
  /** Characters per row. */
  columns: number;
  rows: PdfRow[];
}

/** Measures in points (1/72 inch): an 80 mm strip, like a receipt. */
const WIDTH = 226.77;
const MARGIN = 14;
/** In Courier every character is 0.6 times as wide as the font size. */
const CHAR_RATIO = 0.6;

/** Single-page PDF, as long as needed. */
export function createPdf({ title, columns, rows }: PdfContent): Uint8Array<ArrayBuffer> {
  const fontSize = (WIDTH - MARGIN * 2) / columns / CHAR_RATIO;
  const lineHeight = fontSize * 1.3;
  const height = MARGIN * 2 + lineHeight * rows.length;
  const content = [
    `BT ${n(lineHeight)} TL ${n(MARGIN)} ${n(height - MARGIN - fontSize)} Td`,
    ...rows.map(
      ({ text, bold }) => `/${bold ? 'F2' : 'F1'} ${n(fontSize)} Tf ${pdfString(text)} Tj T*`,
    ),
    'ET',
  ].join('\n');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /Lang (es-MX) >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(WIDTH)} ${n(height)}] ` +
      '/Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    font('Courier'),
    font('Courier-Bold'),
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    `<< /Title ${pdfString(title)} >>`,
  ];

  // Each character takes one byte, so positions can be counted on the text.
  let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const positions = objects.map((object, i) => {
    const position = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return position;
  });
  const index = pdf.length;
  const total = objects.length + 1;
  pdf +=
    `xref\n0 ${total}\n0000000000 65535 f \n` +
    positions.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('') +
    `trailer\n<< /Size ${total} /Root 1 0 R /Info ${objects.length} 0 R >>\n` +
    `startxref\n${index}\n%%EOF\n`;
  return Uint8Array.from(pdf, (c) => c.charCodeAt(0));
}

function font(name: string): string {
  return `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
}

function n(value: number): string {
  return value.toFixed(2);
}

/** The basic PDF fonts only have Latin letters; anything else, such as emoji, comes out as "?". */
function pdfString(text: string): string {
  const latin = text.normalize('NFC').replace(/[^\x20-\x7E\xA1-\xFF]/gu, '?');
  return `(${latin.replace(/[\\()]/g, '\\$&')})`;
}
