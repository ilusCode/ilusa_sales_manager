export const FORMAS_PAGO = {
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta',
  transferencia: 'Transferencia',
} as const;

export const SIN_CLIENTE = 'Público en general';

export type FormaPago = keyof typeof FORMAS_PAGO;

/** Cómo se cobra al vender: de una vez, o después. */
export const FORMAS_VENTA = { ...FORMAS_PAGO, pendiente: 'Pendiente de pago' } as const;

export type FormaVenta = keyof typeof FORMAS_VENTA;

/** Lo que se paga, completo o en partes, de una venta que quedó pendiente. */
export interface Pago {
  id: string;
  fecha: string;
  importe: number;
  formaPago: FormaPago;
}

/** Copia los datos del producto, para que la venta no cambie si después se modifica o elimina. */
export interface LineaVenta {
  productoId: string;
  sku: string;
  nombre: string;
  precio: number;
  costo: number;
  cantidad: number;
}

/** Copia de los datos del descuento, por si después cambia o se elimina. */
export interface DescuentoAplicado {
  id: string;
  nombre: string;
  /** Pesos que se descontaron. */
  importe: number;
}

/** Copia del nombre, por si después el cliente cambia o se elimina. */
export interface ClienteVenta {
  id: string;
  nombre: string;
}

export interface Venta {
  id: string;
  folio: string;
  fecha: string;
  /** Si no se eligió, fue público en general. */
  cliente?: ClienteVenta;
  lineas: LineaVenta[];
  /** Lo que se cobró, ya con el descuento. */
  total: number;
  descuento?: DescuentoAplicado;
  formaPago: FormaVenta;
  /** Del más antiguo al más reciente; solo si quedó pendiente de pago. */
  pagos?: Pago[];
  /** Con cuánto pagó el cliente, si fue en efectivo y se anotó. */
  recibido?: number;
  /** Fecha en que se canceló. */
  cancelada?: string;
}

export function importe(linea: { precio: number; cantidad: number }): number {
  return (enCentavos(linea.precio) * linea.cantidad) / 100;
}

export function sumar(importes: number[]): number {
  return importes.reduce((suma, i) => suma + enCentavos(i), 0) / 100;
}

export function restar(a: number, b: number): number {
  return (enCentavos(a) - enCentavos(b)) / 100;
}

/** Lo que ya se pagó de una venta que quedó pendiente. */
export function pagado(venta: Venta): number {
  return sumar((venta.pagos ?? []).map((p) => p.importe));
}

/** Lo que falta por pagar; las canceladas no deben nada. */
export function saldo(venta: Venta): number {
  return venta.formaPago !== 'pendiente' || venta.cancelada
    ? 0
    : restar(venta.total, pagado(venta));
}

export function textoPago(venta: Venta): string {
  const pagos = venta.pagos ?? [];
  if (venta.formaPago !== 'pendiente' || saldo(venta) > 0 || !pagos.length) {
    return FORMAS_VENTA[venta.formaPago];
  }
  return [...new Set(pagos.map((p) => FORMAS_PAGO[p.formaPago]))].join(', ');
}

export function contarArticulos(lineas: { cantidad: number }[]): number {
  return lineas.reduce((suma, l) => suma + l.cantidad, 0);
}

export function siguienteFolio(ventas: Venta[]): string {
  const mayor = Math.max(0, ...ventas.map((v) => Number(v.folio.replace('V-', ''))));
  return `V-${String(mayor + 1).padStart(4, '0')}`;
}

/** Se trabaja en centavos para que los decimales no acumulen errores. */
export function enCentavos(pesos: number): number {
  return Math.round(pesos * 100);
}
