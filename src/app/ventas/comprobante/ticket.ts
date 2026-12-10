import { formatCurrency, formatDate, formatNumber } from '@angular/common';
import { Recibo, Renglon } from '../../descargas/pdf';
import { contarArticulos, importe, pagado, restar, saldo, textoPago, Venta } from '../venta';

const COLUMNAS = 36;
const LINEA: Renglon = { texto: '-'.repeat(COLUMNAS) };
const ESPACIO: Renglon = { texto: '' };

/** El contenido del comprobante; es el mismo en pantalla y en el PDF. */
export function crearTicket(venta: Venta, locale: string): Recibo {
  const pesos = (cantidad: number) => formatCurrency(cantidad, locale, '$', 'MXN');
  const numero = (cantidad: number) => formatNumber(cantidad, locale);

  const renglones: Renglon[] = [
    ...centrado('ILUSIA VENTAS', true),
    ...centrado('Comprobante de venta'),
    ...(venta.cancelada ? [ESPACIO, ...centrado('*** VENTA CANCELADA ***', true)] : []),
    ESPACIO,
    ...extremos('Folio', venta.folio),
    ...extremos('Fecha', formatDate(venta.fecha, 'd MMM y, h:mm a', locale)),
    ...(venta.cliente ? dato('Cliente', venta.cliente.nombre) : []),
    ...extremos('Forma de pago', textoPago(venta)),
    LINEA,
    ...venta.lineas.flatMap((l) => [
      ...partir(l.nombre).map((texto) => ({ texto })),
      ...extremos(`  ${numero(l.cantidad)} x ${pesos(l.precio)}`, pesos(importe(l))),
    ]),
    LINEA,
    ...extremos('Artículos', numero(contarArticulos(venta.lineas))),
    ...(venta.descuento
      ? [
          ...extremos('Subtotal', pesos(restar(venta.total, -venta.descuento.importe))),
          ...partir(`Descuento: ${venta.descuento.nombre}`).map((texto) => ({ texto })),
          ...extremos('', `-${pesos(venta.descuento.importe)}`),
        ]
      : []),
    ...extremos('TOTAL', pesos(venta.total), true),
    ...(venta.recibido === undefined
      ? []
      : [
          ...extremos('Pago recibido', pesos(venta.recibido)),
          ...extremos('Cambio', pesos(restar(venta.recibido, venta.total))),
        ]),
    ...(venta.formaPago === 'pendiente' && !venta.cancelada
      ? [
          ...extremos('Pagado', pesos(pagado(venta))),
          ...extremos('Saldo pendiente', pesos(saldo(venta)), true),
        ]
      : []),
    LINEA,
    ...centrado('¡Gracias por tu compra!'),
    ...centrado('Sin validez fiscal'),
  ];
  return { titulo: `Comprobante ${venta.folio}`, columnas: COLUMNAS, renglones };
}

function centrado(texto: string, negrita = false): Renglon[] {
  return partir(texto).map((t) => ({
    texto: ' '.repeat(Math.floor((COLUMNAS - t.length) / 2)) + t,
    negrita,
  }));
}

/** Un texto a cada lado; si no caben juntos, el segundo baja al siguiente renglón. */
function extremos(izquierda: string, derecha: string, negrita = false): Renglon[] {
  const [a, b] = [izquierda, derecha].map((t) => t.replace(/\s/g, ' '));
  const textos =
    a.length + b.length < COLUMNAS
      ? [a + b.padStart(COLUMNAS - a.length)]
      : [a, b.padStart(COLUMNAS)];
  return textos.map((texto) => ({ texto, negrita }));
}

/** Como `extremos`, pero el valor puede ocupar varios renglones. */
function dato(nombre: string, valor: string): Renglon[] {
  return nombre.length + valor.length < COLUMNAS
    ? extremos(nombre, valor)
    : partir(`${nombre}: ${valor}`).map((texto) => ({ texto }));
}

/** Corta el texto en renglones, entre palabras si se puede. */
function partir(texto: string): string[] {
  const renglones = [''];
  for (let palabra of texto.trim().split(/\s+/)) {
    const actual = renglones[renglones.length - 1];
    if (actual && actual.length + 1 + palabra.length <= COLUMNAS) {
      renglones[renglones.length - 1] = `${actual} ${palabra}`;
      continue;
    }
    if (actual) renglones.push('');
    for (; palabra.length > COLUMNAS; palabra = palabra.slice(COLUMNAS)) {
      renglones.splice(-1, 0, palabra.slice(0, COLUMNAS));
    }
    renglones[renglones.length - 1] = palabra;
  }
  return renglones;
}
