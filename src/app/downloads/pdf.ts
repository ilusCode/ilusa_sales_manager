export interface PdfRow {
  text: string;
  bold?: boolean;
}

export interface PdfImage {
  jpeg: Uint8Array;
  /** In pixels. */
  width: number;
  height: number;
}

export interface PdfContent {
  title: string;
  /** Characters per row. */
  columns: number;
  rows: PdfRow[];
  /** Goes at the top. */
  logo?: PdfImage;
}

/** Measures in points (1/72 inch): an 80 mm strip, like a receipt. */
const WIDTH = 226.77;
const MARGIN = 14;
/** In Courier every character is 0.6 times as wide as the font size. */
const CHAR_RATIO = 0.6;
const LOGO_WIDTH = 150;
/** Between the logo and the text. */
const LOGO_GAP = 6;

/** Single-page PDF, as long as needed. */
export function createPdf({ title, columns, rows, logo }: PdfContent): Uint8Array<ArrayBuffer> {
  const fontSize = (WIDTH - MARGIN * 2) / columns / CHAR_RATIO;
  const lineHeight = fontSize * 1.3;
  const logoHeight = logo ? (LOGO_WIDTH * logo.height) / logo.width : 0;
  const header = logo ? logoHeight + LOGO_GAP : 0;
  const height = MARGIN * 2 + header + lineHeight * rows.length;
  const content = [
    ...(logo
      ? [
          `q ${n(LOGO_WIDTH)} 0 0 ${n(logoHeight)} ` +
            `${n((WIDTH - LOGO_WIDTH) / 2)} ${n(height - MARGIN - logoHeight)} cm /Logo Do Q`,
        ]
      : []),
    `BT ${n(lineHeight)} TL ${n(MARGIN)} ${n(height - MARGIN - header - fontSize)} Td`,
    ...rows.map(
      ({ text, bold }) => `/${bold ? 'F2' : 'F1'} ${n(fontSize)} Tf ${pdfString(text)} Tj T*`,
    ),
    'ET',
  ].join('\n');

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /Lang (es-MX) >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(WIDTH)} ${n(height)}] ` +
      '/Resources << /Font << /F1 4 0 R /F2 5 0 R >> ' +
      `${logo ? '/XObject << /Logo 7 0 R >> ' : ''}>> /Contents 6 0 R >>`,
    font('Courier'),
    font('Courier-Bold'),
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    ...(logo ? [image(logo)] : []),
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

export function font(name: string): string {
  return `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
}

function image({ jpeg, width, height }: PdfImage): string {
  const bytes = Array.from(jpeg, (byte) => String.fromCharCode(byte)).join('');
  return (
    `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} ` +
    '/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode ' +
    `/Length ${bytes.length} >>\nstream\n${bytes}\nendstream`
  );
}

export function n(value: number): string {
  return value.toFixed(2);
}

/** Where the basic PDF fonts keep these signs. */
const WIN_ANSI: Record<string, string> = {
  '€': '\x80',
  '…': '\x85',
  '‘': '\x91',
  '’': '\x92',
  '“': '\x93',
  '”': '\x94',
  '•': '\x95',
  '–': '\x96',
  '—': '\x97',
};

/** The basic PDF fonts only have Latin letters; anything else, such as emoji, comes out as "?". */
export function pdfString(text: string): string {
  const latin = text.normalize('NFC').replace(/[^\x20-\x7E\xA1-\xFF]/gu, (c) => WIN_ANSI[c] ?? '?');
  return `(${latin.replace(/[\\()]/g, '\\$&')})`;
}
