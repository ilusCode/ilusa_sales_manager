import { formatCurrency } from '@angular/common';
import { inject, Injectable, LOCALE_ID, signal } from '@angular/core';
import { ClientesService } from '../clientes/clientes.service';
import { DescuentosService } from '../descuentos/descuentos.service';
import { HistorialService } from '../historial/historial.service';
import { InventarioService } from '../inventario/inventario.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import {
  enCentavos,
  FormaPago,
  FORMAS_PAGO,
  FormaVenta,
  importe,
  LineaVenta,
  Pago,
  restar,
  saldo,
  siguienteFolio,
  sumar,
  Venta,
} from './venta';

const CLAVE = 'ilusia.ventas';

export interface CapturaVenta {
  lineas: { productoId: string; cantidad: number }[];
  formaPago: FormaVenta;
  recibido?: number;
  descuentoId?: string;
  clienteId?: string;
}

/** Guarda las ventas en el navegador, de la más antigua a la más reciente. */
@Injectable({ providedIn: 'root' })
export class VentasService {
  private readonly clientes = inject(ClientesService);
  private readonly descuentos = inject(DescuentosService);
  private readonly historial = inject(HistorialService);
  private readonly inventario = inject(InventarioService);
  private readonly notificaciones = inject(NotificacionesService);
  private readonly locale = inject(LOCALE_ID);
  private readonly _ventas = signal<Venta[]>(leer());
  readonly ventas = this._ventas.asReadonly();

  constructor() {
    window.addEventListener('storage', (evento) => {
      if (evento.key === CLAVE || evento.key === null) this._ventas.set(leer());
    });
  }

  obtener(id: string): Venta | undefined {
    return this._ventas().find((v) => v.id === id);
  }

  /** Registra la venta y descuenta los productos del inventario. */
  registrar({ lineas, formaPago, recibido, descuentoId, clienteId }: CapturaVenta): Venta {
    if (!lineas.length) throw new Error('La venta no tiene productos.');
    const cliente = clienteId ? this.clientes.obtener(clienteId) : undefined;
    if (clienteId && !cliente) throw new Error('El cliente ya no existe.');
    const detalle = lineas.map(({ productoId, cantidad }): LineaVenta => {
      const producto = this.inventario.obtener(productoId);
      if (!producto) throw new Error('Un producto ya no existe.');
      const { sku, nombre, precio, costo } = producto;
      return { productoId, sku, nombre, precio, costo, cantidad };
    });
    const descuento =
      descuentoId &&
      this.descuentos.aplicar(
        descuentoId,
        detalle.map((l) => ({
          ...l,
          categoria: this.inventario.obtener(l.productoId)?.categoria ?? '',
        })),
      );
    // No se cobra en silencio un total distinto al que se mostró.
    if (descuentoId && !descuento) throw new Error('El descuento ya no aplica.');
    const total = restar(sumar(detalle.map(importe)), descuento ? descuento.importe : 0);
    if (formaPago === 'pendiente' && (!cliente || total <= 0)) {
      throw new Error('Para quedar pendiente de pago necesita un cliente y un total.');
    }
    if (recibido !== undefined && restar(recibido, total) < 0) {
      throw new Error('El pago no cubre el total.');
    }
    const anteriores = this._ventas();
    const venta: Venta = {
      id: crypto.randomUUID(),
      folio: siguienteFolio(anteriores),
      fecha: new Date().toISOString(),
      ...(cliente && { cliente: { id: cliente.id, nombre: cliente.nombre } }),
      lineas: detalle,
      total,
      ...(descuento && { descuento }),
      formaPago,
      ...(formaPago === 'efectivo' && recibido !== undefined && { recibido }),
    };
    this.guardarConInventario([...anteriores, venta], () =>
      this.inventario.descontarVenta(venta, lineas),
    );
    this.notificaciones.mostrar(
      `Se registró la venta ${venta.folio} por ${this.pesos(total)}${
        formaPago === 'pendiente' ? ', pendiente de pago' : ''
      }.`,
    );
    return venta;
  }

  /** Cancela la venta y devuelve sus productos al inventario. */
  cancelar(id: string): void {
    const venta = this.obtener(id);
    if (!venta || venta.cancelada) return;
    const cancelada = new Date().toISOString();
    this.guardarConInventario(
      this._ventas().map((v) => (v.id === id ? { ...v, cancelada } : v)),
      () => this.inventario.devolverVenta(venta, venta.lineas),
    );
    this.notificaciones.mostrar(
      `Se canceló la venta ${venta.folio} y sus productos volvieron al inventario.`,
    );
  }

  /** Anota un pago, completo o parcial, de una venta pendiente. */
  registrarPago(id: string, importe: number, formaPago: FormaPago): void {
    const venta = this.obtener(id);
    if (!venta) throw new Error('La venta ya no existe.');
    const centavos = enCentavos(importe);
    if (!(centavos > 0) || centavos > enCentavos(saldo(venta))) {
      throw new Error('El pago no es válido.');
    }
    const pago: Pago = {
      id: crypto.randomUUID(),
      fecha: new Date().toISOString(),
      importe: centavos / 100,
      formaPago,
    };
    const nueva = this.cambiarPagos(venta, [...(venta.pagos ?? []), pago]);
    this.anotarPago('pago', nueva, pago);
    const resta = saldo(nueva);
    this.notificaciones.mostrar(
      `Se registró un pago de ${this.pesos(pago.importe)} de la venta ${venta.folio}. ` +
        (resta > 0 ? `Falta ${this.pesos(resta)}.` : 'Ya quedó pagada.'),
    );
  }

  /** Quita un pago que se anotó por error. */
  quitarPago(id: string, pagoId: string): void {
    const venta = this.obtener(id);
    const pago = venta?.pagos?.find((p) => p.id === pagoId);
    if (!venta || !pago || venta.cancelada) return;
    const nueva = this.cambiarPagos(
      venta,
      venta.pagos!.filter((p) => p.id !== pagoId),
    );
    this.anotarPago('pagoQuitado', nueva, pago);
    this.notificaciones.mostrar(
      `Se quitó un pago de ${this.pesos(pago.importe)} de la venta ${venta.folio}.`,
    );
  }

  private cambiarPagos(venta: Venta, pagos: Pago[]): Venta {
    const nueva = { ...venta, pagos };
    this.guardar(this._ventas().map((v) => (v.id === venta.id ? nueva : v)));
    return nueva;
  }

  private anotarPago(tipo: 'pago' | 'pagoQuitado', venta: Venta, pago: Pago): void {
    this.historial.registrar({
      tipo,
      nombre: venta.cliente?.nombre ?? venta.folio,
      venta: { id: venta.id, folio: venta.folio },
      detalle:
        `${this.pesos(pago.importe)} (${FORMAS_PAGO[pago.formaPago]}). ` +
        `Saldo: ${this.pesos(saldo(venta))}`,
      cambios: [],
    });
  }

  /** Si el inventario no se puede cambiar, tampoco cambian las ventas. */
  private guardarConInventario(ventas: Venta[], moverInventario: () => void): void {
    const anteriores = this._ventas();
    this.guardar(ventas);
    try {
      moverInventario();
    } catch (error) {
      this.guardar(anteriores);
      throw error;
    }
  }

  private guardar(ventas: Venta[]): void {
    localStorage.setItem(CLAVE, JSON.stringify(ventas));
    this._ventas.set(ventas);
  }

  private pesos(cantidad: number): string {
    return formatCurrency(cantidad, this.locale, '$', 'MXN');
  }
}

function leer(): Venta[] {
  const guardado = localStorage.getItem(CLAVE);
  if (!guardado) return [];
  try {
    const ventas: unknown = JSON.parse(guardado);
    if (Array.isArray(ventas)) return ventas;
  } catch {
    // Se respalda abajo.
  }
  // Conserva los datos ilegibles antes de que el próximo guardado los reemplace.
  localStorage.setItem(`${CLAVE}.respaldo`, guardado);
  return [];
}
