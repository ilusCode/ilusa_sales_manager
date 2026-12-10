import { Tabla } from './tabla';
import { crearZip } from './zip';

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const HOJA = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELACIONES = 'http://schemas.openxmlformats.org/package/2006/relationships';
const DOCUMENTO = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const CONTENIDO = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/** Posición de cada estilo dentro de `cellXfs`. */
const ESTILOS = { texto: 0, titulo: 1, moneda: 2, entero: 3 };

/** Libro de Excel con una hoja: títulos en negritas y fijos, con filtro en cada columna. */
export function crearXlsx(tabla: Tabla): Uint8Array<ArrayBuffer> {
  const nombre = escapar(tabla.nombre);
  const rango = `A1:${letra(tabla.columnas.length - 1)}${tabla.filas.length + 1}`;
  return crearZip({
    '[Content_Types].xml':
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      `<Override PartName="/xl/workbook.xml" ContentType="${CONTENIDO}.sheet.main+xml"/>` +
      `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${CONTENIDO}.worksheet+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="${CONTENIDO}.styles+xml"/>` +
      '</Types>',
    '_rels/.rels':
      `${XML}<Relationships xmlns="${RELACIONES}">` +
      `<Relationship Id="rId1" Type="${DOCUMENTO}/officeDocument" Target="xl/workbook.xml"/>` +
      '</Relationships>',
    'xl/workbook.xml':
      `${XML}<workbook xmlns="${HOJA}" xmlns:r="${DOCUMENTO}">` +
      `<sheets><sheet name="${nombre}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':
      `${XML}<Relationships xmlns="${RELACIONES}">` +
      `<Relationship Id="rId1" Type="${DOCUMENTO}/worksheet" Target="worksheets/sheet1.xml"/>` +
      `<Relationship Id="rId2" Type="${DOCUMENTO}/styles" Target="styles.xml"/>` +
      '</Relationships>',
    'xl/styles.xml':
      `${XML}<styleSheet xmlns="${HOJA}">` +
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
    'xl/worksheets/sheet1.xml':
      `${XML}<worksheet xmlns="${HOJA}">` +
      '<sheetViews><sheetView workbookViewId="0">' +
      '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
      '</sheetView></sheetViews>' +
      `<cols>${tabla.columnas
        .map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.ancho}" customWidth="1"/>`)
        .join('')}</cols>` +
      `<sheetData>${filasXml(tabla)}</sheetData>` +
      `<autoFilter ref="${rango}"/></worksheet>`,
  });
}

function filasXml({ columnas, filas }: Tabla): string {
  const titulos = columnas.map((c, i) => celda(c.titulo, `${letra(i)}1`, ESTILOS.titulo));
  return [
    `<row r="1">${titulos.join('')}</row>`,
    ...filas.map((fila, f) => {
      const celdas = fila.map((valor, i) =>
        celda(valor, `${letra(i)}${f + 2}`, ESTILOS[columnas[i].formato ?? 'texto']),
      );
      return `<row r="${f + 2}">${celdas.join('')}</row>`;
    }),
  ].join('');
}

function celda(valor: string | number, referencia: string, estilo: number): string {
  return typeof valor === 'number'
    ? `<c r="${referencia}" s="${estilo}"><v>${valor}</v></c>`
    : `<c r="${referencia}" s="${estilo}" t="inlineStr"><is><t xml:space="preserve">${escapar(valor)}</t></is></c>`;
}

/** Letra de la columna (hasta 26). */
function letra(indice: number): string {
  return String.fromCharCode(65 + indice);
}

function escapar(texto: string): string {
  return (
    texto
      // Caracteres que XML no admite.
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
  );
}
