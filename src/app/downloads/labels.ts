import { code128 } from './code128';
import { font, n, pdfString } from './pdf';

export interface Label {
  name: string;
  /** What the barcode says. */
  code: string;
  price: string;
}

/** Measures in points (1/72 inch): letter sheets of 30 labels, such as Avery 5160. */
const PAGE = { width: 612, height: 792 };
const LABEL = { width: 189, height: 72 };
const GRID = { columns: 3, rows: 10, left: 13.5, top: 36, gap: 9 };
const PADDING = 7;
/** White on each side of the bars, in modules, so the scanner finds where they start. */
const QUIET_ZONE = 10;
const MAX_MODULE = 1.5;
const BARS = { top: 52, bottom: 19 };
/** In Courier every character is 0.6 times as wide as the font size. */
const CHAR_RATIO = 0.6;

export const LABELS_PER_PAGE = GRID.columns * GRID.rows;

/** One page for every 30 labels. */
export function createLabels(title: string, labels: Label[]): Uint8Array<ArrayBuffer> {
  const perPage = LABELS_PER_PAGE;
  const pages = Array.from({ length: Math.ceil(labels.length / perPage) }, (_, i) =>
    labels.slice(i * perPage, (i + 1) * perPage),
  );
  const fonts = 3;
  // Catalog, pages, fonts, then a page and its content for each page, and the info.
  const firstPage = 3 + fonts;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /Lang (es-MX) >>',
    `<< /Type /Pages /Kids [${pages.map((_, i) => `${firstPage + i * 2} 0 R`).join(' ')}] ` +
      `/Count ${pages.length} >>`,
    font('Helvetica'),
    font('Courier'),
    font('Courier-Bold'),
    ...pages.flatMap((page, i) => {
      const content = page.map((label, j) => drawLabel(label, j)).join('\n');
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] ` +
          '/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> ' +
          `/Contents ${firstPage + i * 2 + 1} 0 R >>`,
        `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      ];
    }),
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

/** The name above, the bars in the middle, and the code and the price below. */
function drawLabel({ name, code, price }: Label, position: number): string {
  const column = position % GRID.columns;
  const row = Math.floor(position / GRID.columns);
  const x = GRID.left + column * (LABEL.width + GRID.gap);
  const y = PAGE.height - GRID.top - (row + 1) * LABEL.height;
  const widths = code128(code);
  const modules = widths.reduce((sum, w) => sum + w, 0) + QUIET_ZONE * 2;
  const module = Math.min(MAX_MODULE, (LABEL.width - PADDING * 2) / modules);
  let barX = x + (LABEL.width - (modules - QUIET_ZONE * 2) * module) / 2;
  const bars: string[] = [];
  widths.forEach((width, i) => {
    if (i % 2 === 0) {
      bars.push(
        `${n(barX)} ${n(y + BARS.bottom)} ${n(width * module)} ${n(BARS.top - BARS.bottom)} re`,
      );
    }
    barX += width * module;
  });
  const priceSize = 9;
  const priceWidth = price.length * priceSize * CHAR_RATIO;
  return [
    `BT /F1 7 Tf ${n(x + PADDING)} ${n(y + LABEL.height - PADDING - 7)} Td ${pdfString(name)} Tj ET`,
    `${bars.join(' ')} f`,
    `BT /F2 7 Tf ${n(x + PADDING)} ${n(y + 8)} Td ${pdfString(code)} Tj ET`,
    `BT /F3 ${priceSize} Tf ${n(x + LABEL.width - PADDING - priceWidth)} ${n(y + 8)} Td ` +
      `${pdfString(price)} Tj ET`,
  ].join('\n');
}
