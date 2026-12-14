import { Table } from './table';
import { createZip } from './zip';

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const SHEET_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELATIONSHIPS_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const DOCUMENT_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/** Position of each style inside `cellXfs`. */
const STYLES = { text: 0, title: 1, currency: 2, integer: 3 };

/**
 * Excel workbook with a sheet for each table: bold, frozen headers and a filter on every column.
 */
export function createXlsx(tables: Table | Table[]): Uint8Array<ArrayBuffer> {
  const sheets = Array.isArray(tables) ? tables : [tables];
  const names = sheetNames(sheets);
  const files: Record<string, string> = {
    '[Content_Types].xml':
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      `<Override PartName="/xl/workbook.xml" ContentType="${CONTENT_TYPE}.sheet.main+xml"/>` +
      sheets
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ` +
            `ContentType="${CONTENT_TYPE}.worksheet+xml"/>`,
        )
        .join('') +
      `<Override PartName="/xl/styles.xml" ContentType="${CONTENT_TYPE}.styles+xml"/>` +
      '</Types>',
    '_rels/.rels':
      `${XML}<Relationships xmlns="${RELATIONSHIPS_NS}">` +
      `<Relationship Id="rId1" Type="${DOCUMENT_NS}/officeDocument" Target="xl/workbook.xml"/>` +
      '</Relationships>',
    'xl/workbook.xml':
      `${XML}<workbook xmlns="${SHEET_NS}" xmlns:r="${DOCUMENT_NS}"><sheets>` +
      names
        .map(
          (name, i) => `<sheet name="${escapeXml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
        )
        .join('') +
      '</sheets></workbook>',
    'xl/_rels/workbook.xml.rels':
      `${XML}<Relationships xmlns="${RELATIONSHIPS_NS}">` +
      sheets
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="${DOCUMENT_NS}/worksheet" ` +
            `Target="worksheets/sheet${i + 1}.xml"/>`,
        )
        .join('') +
      `<Relationship Id="rId${sheets.length + 1}" Type="${DOCUMENT_NS}/styles" Target="styles.xml"/>` +
      '</Relationships>',
    'xl/styles.xml':
      `${XML}<styleSheet xmlns="${SHEET_NS}">` +
      '<numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00"/></numFmts>' +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>' +
      '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill>' +
      '<fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="4">' +
      '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
      '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      '<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
      '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>',
  };
  sheets.forEach((table, i) => (files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(table)));
  return createZip(files);
}

function sheetXml(table: Table): string {
  const range = `A1:${columnLetter(table.columns.length - 1)}${table.rows.length + 1}`;
  return (
    `${XML}<worksheet xmlns="${SHEET_NS}">` +
    '<sheetViews><sheetView workbookViewId="0">' +
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
    '</sheetView></sheetViews>' +
    `<cols>${table.columns
      .map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`)
      .join('')}</cols>` +
    `<sheetData>${rowsXml(table)}</sheetData>` +
    `<autoFilter ref="${range}"/></worksheet>`
  );
}

/**
 * Excel allows up to 31 characters, without : \ / ? * [ ], and no two sheets with the same name.
 */
function sheetNames(tables: Table[]): string[] {
  const used = new Set<string>();
  return tables.map(({ name }, i) => {
    const base =
      name
        .replace(/[:\\/?*[\]]/g, '')
        .trim()
        .slice(0, 31) || `Hoja ${i + 1}`;
    let sheet = base;
    for (let n = 2; used.has(sheet.toLowerCase()); n++) {
      sheet = `${base.slice(0, 31 - String(n).length - 1)} ${n}`;
    }
    used.add(sheet.toLowerCase());
    return sheet;
  });
}

function rowsXml({ columns, rows }: Table): string {
  const titles = columns.map((c, i) => cell(c.title, `${columnLetter(i)}1`, STYLES.title));
  return [
    `<row r="1">${titles.join('')}</row>`,
    ...rows.map((row, f) => {
      const cells = row.map((value, i) =>
        cell(value, `${columnLetter(i)}${f + 2}`, STYLES[columns[i].format ?? 'text']),
      );
      return `<row r="${f + 2}">${cells.join('')}</row>`;
    }),
  ].join('');
}

function cell(value: string | number, reference: string, style: number): string {
  return typeof value === 'number'
    ? `<c r="${reference}" s="${style}"><v>${value}</v></c>`
    : `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

/** Column letter (up to 26). */
function columnLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

function escapeXml(text: string): string {
  return (
    text
      // Characters not allowed by XML.
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  );
}
