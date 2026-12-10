import { formatCurrency, formatDate, formatNumber } from '@angular/common';
import { enCentavos } from '../ventas/venta';

export const TIPOS_DESCUENTO = {
  porcentaje: 'Porcentaje (%)',
  monto: 'Cantidad fija ($)',
  costo: 'Precio de compra',
} as const;

export const ALCANCES = {
  venta: 'Toda la venta',
  categoria: 'Una categoría',
  productos: 'Productos',
} as const;

export const ESTADOS = {
  vigente: 'Vigente',
  programado: 'Programado',
  vencido: 'Vencido',
  inactivo: 'Inactivo',
} as const;

export type TipoDescuento = keyof typeof TIPOS_DESCUENTO;
export type Alcance = keyof typeof ALCANCES;
export type Estado = keyof typeof ESTADOS;

export interface DatosDescuento {
  nombre: string;
  tipo: TipoDescuento;
  /**
   * Porcentaje o pesos; los pesos se descuentan por pieza, salvo si es a toda la venta.
   * No se usa a precio de compra.
   */
  valor: number;
  alcance: Alcance;
  /** Solo si el alcance es una categoría. */
  categoria: string;
  /** Ids; solo si el alcance son productos. */
  productos: string[];
  /** Importe mínimo de la venta; 0 si no se pide. */
  compraMinima: number;
  /** Días `yyyy-MM-dd`, ambos incluidos; vacíos si no hay límite. */
  desde: string;
  hasta: string;
  activo: boolean;
}

export interface Descuento extends DatosDescuento {
  id: string;
}

export interface LineaDescontable {
  productoId: string;
  categoria: string;
  precio: number;
  costo: number;
  cantidad: number;
}

export function estado(d: DatosDescuento, hoy = diaDeHoy()): Estado {
  if (!d.activo) return 'inactivo';
  if (d.desde && hoy < d.desde) return 'programado';
  if (d.hasta && hoy > d.hasta) return 'vencido';
  return 'vigente';
}

export function incluye(d: DatosDescuento, linea: LineaDescontable): boolean {
  switch (d.alcance) {
    case 'venta':
      return true;
    case 'categoria':
      return linea.categoria === d.categoria;
    case 'productos':
      return d.productos.includes(linea.productoId);
  }
}

/** Pesos que se descuentan; 0 si no aplica. Nunca pasa del precio de lo que incluye. */
export function calcular(d: DatosDescuento, lineas: LineaDescontable[]): number {
  const sumar = (lista: LineaDescontable[], precio: (l: LineaDescontable) => number) =>
    lista.reduce((suma, l) => suma + precio(l) * l.cantidad, 0);
  const precio = (l: LineaDescontable) => enCentavos(l.precio);

  if (sumar(lineas, precio) < enCentavos(d.compraMinima)) return 0;
  const incluidas = lineas.filter((l) => incluye(d, l));
  const maximo = sumar(incluidas, precio);
  const valor = enCentavos(d.valor);
  const centavos =
    d.tipo === 'costo'
      ? sumar(incluidas, (l) => precio(l) - enCentavos(precioDeCompra(l)))
      : d.tipo === 'porcentaje'
        ? Math.round((maximo * d.valor) / 100)
        : d.alcance === 'venta'
          ? valor
          : sumar(incluidas, (l) => Math.min(valor, precio(l)));
  return Math.min(centavos, maximo) / 100;
}

/** Lo que costó, sin pasar del precio. Con costo 0 no se regala: se considera que no se capturó. */
function precioDeCompra({ precio, costo }: LineaDescontable): number {
  return costo > 0 ? Math.min(precio, costo) : precio;
}

export function textoValor(d: DatosDescuento, locale: string): string {
  if (d.tipo === 'costo') return TIPOS_DESCUENTO.costo;
  if (d.tipo === 'porcentaje') return `${formatNumber(d.valor, locale)}%`;
  const pesos = formatCurrency(d.valor, locale, '$', 'MXN');
  return d.alcance === 'venta' ? pesos : `${pesos} por pieza`;
}

export function textoAlcance(d: DatosDescuento): string {
  if (d.alcance === 'venta') return ALCANCES.venta;
  if (d.alcance === 'categoria') return d.categoria;
  return d.productos.length === 1 ? '1 producto' : `${d.productos.length} productos`;
}

export function textoVigencia(d: DatosDescuento, locale: string): string {
  const dia = (fecha: string) => formatDate(fecha, 'd MMM y', locale);
  if (d.desde && d.hasta) {
    return d.desde === d.hasta ? dia(d.desde) : `${dia(d.desde)} al ${dia(d.hasta)}`;
  }
  if (d.desde) return `Desde el ${dia(d.desde)}`;
  return d.hasta ? `Hasta el ${dia(d.hasta)}` : 'Sin límite';
}

/** En una frase, para el historial y la vista previa. */
export function describir(d: DatosDescuento, locale: string): string {
  const minima = d.compraMinima
    ? `compra mínima de ${formatCurrency(d.compraMinima, locale, '$', 'MXN')}`
    : '';
  const vigencia = d.desde || d.hasta ? textoVigencia(d, locale).toLowerCase() : '';
  const alcance = d.alcance === 'venta' ? 'toda la venta' : textoAlcance(d);
  return [`${textoValor(d, locale)} en ${alcance}`, minima, vigencia].filter(Boolean).join(', ');
}

function diaDeHoy(): string {
  return formatDate(new Date(), 'yyyy-MM-dd', 'en-US');
}
