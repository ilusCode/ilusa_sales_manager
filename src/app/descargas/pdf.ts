export interface Renglon {
  texto: string;
  negrita?: boolean;
}

export interface Recibo {
  titulo: string;
  /** Caracteres por renglón. */
  columnas: number;
  renglones: Renglon[];
}

/** Medidas en puntos (1/72 de pulgada): una tira de 80 mm, como la de un ticket. */
const ANCHO = 226.77;
const MARGEN = 14;
/** En Courier todas las letras miden 0.6 veces el tamaño de la fuente. */
const PROPORCION = 0.6;

/** PDF de una sola página, tan larga como haga falta. */
export function crearPdf({ titulo, columnas, renglones }: Recibo): Uint8Array<ArrayBuffer> {
  const letra = (ANCHO - MARGEN * 2) / columnas / PROPORCION;
  const interlineado = letra * 1.3;
  const alto = MARGEN * 2 + interlineado * renglones.length;
  const contenido = [
    `BT ${n(interlineado)} TL ${n(MARGEN)} ${n(alto - MARGEN - letra)} Td`,
    ...renglones.map(
      ({ texto, negrita }) => `/${negrita ? 'F2' : 'F1'} ${n(letra)} Tf ${cadena(texto)} Tj T*`,
    ),
    'ET',
  ].join('\n');

  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R /Lang (es-MX) >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(ANCHO)} ${n(alto)}] ` +
      '/Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    fuente('Courier'),
    fuente('Courier-Bold'),
    `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`,
    `<< /Title ${cadena(titulo)} >>`,
  ];

  // Cada carácter ocupa un byte, así que las posiciones se pueden contar en el texto.
  let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const posiciones = objetos.map((objeto, i) => {
    const posicion = pdf.length;
    pdf += `${i + 1} 0 obj\n${objeto}\nendobj\n`;
    return posicion;
  });
  const indice = pdf.length;
  const total = objetos.length + 1;
  pdf +=
    `xref\n0 ${total}\n0000000000 65535 f \n` +
    posiciones.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('') +
    `trailer\n<< /Size ${total} /Root 1 0 R /Info ${objetos.length} 0 R >>\n` +
    `startxref\n${indice}\n%%EOF\n`;
  return Uint8Array.from(pdf, (c) => c.charCodeAt(0));
}

function fuente(nombre: string): string {
  return `<< /Type /Font /Subtype /Type1 /BaseFont /${nombre} /Encoding /WinAnsiEncoding >>`;
}

function n(numero: number): string {
  return numero.toFixed(2);
}

/** Las fuentes básicas del PDF solo tienen letras latinas; lo demás, como emojis, sale como «?». */
function cadena(texto: string): string {
  const latino = texto.normalize('NFC').replace(/[^\x20-\x7E\xA1-\xFF]/gu, '?');
  return `(${latino.replace(/[\\()]/g, '\\$&')})`;
}
