import { inject, Injectable, signal } from '@angular/core';
import { HistorialService } from '../historial/historial.service';
import { compararDatos } from '../historial/movimiento';
import { ImagenesService } from '../imagenes/imagenes.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { CapturaProducto, EXISTENCIA_MAXIMA, Producto, sePuedeEliminar } from './producto';
import { siguienteSku } from './sku';

const CLAVE = 'ilusia.inventario';
interface ReferenciaVenta {
  id: string;
  folio: string;
}

interface Cantidad {
  productoId: string;
  cantidad: number;
}

/** Guarda el inventario en el navegador. Al tener backend, solo hay que cambiar este servicio. */
@Injectable({ providedIn: 'root' })
export class InventarioService {
  private readonly historial = inject(HistorialService);
  private readonly imagenes = inject(ImagenesService);
  private readonly notificaciones = inject(NotificacionesService);
  private readonly _productos = signal<Producto[]>(leer());
  readonly productos = this._productos.asReadonly();

  constructor() {
    // Evita que otra pestaña abierta sobrescriba los cambios con datos viejos.
    window.addEventListener('storage', (evento) => {
      if (evento.key === CLAVE || evento.key === null) this._productos.set(leer());
    });
  }

  obtener(id: string): Producto | undefined {
    return this._productos().find((p) => p.id === id);
  }

  /** El SKU que tendrá el próximo producto de la categoría. No reutiliza los de los eliminados. */
  siguienteSku(categoria: string): string {
    return siguienteSku(categoria, this.skusUsados());
  }

  agregar(datos: CapturaProducto): Producto {
    const ahora = new Date().toISOString();
    const producto: Producto = {
      ...datos,
      sku: this.siguienteSku(datos.categoria),
      id: crypto.randomUUID(),
      creado: ahora,
      modificado: ahora,
    };
    this.guardar([...this._productos(), producto]);
    this.historial.registrar({
      tipo: 'agregar',
      nombre: producto.nombre,
      sku: producto.sku,
      productoId: producto.id,
      cambios: compararDatos(undefined, producto),
    });
    this.notificaciones.mostrar(
      `Se agregó el producto «${producto.nombre}» con SKU ${producto.sku}.`,
    );
    return producto;
  }

  /** El SKU se conserva aunque cambie la categoría, para no perder el rastro del producto. */
  modificar(id: string, captura: CapturaProducto): void {
    const anterior = this.obtener(id);
    if (!anterior) throw new Error('El producto ya no existe.');
    const datos = { ...captura, sku: anterior.sku };
    this.guardar(
      this._productos().map((p) =>
        p.id === id ? { ...p, ...datos, id, modificado: new Date().toISOString() } : p,
      ),
    );
    const cambios = compararDatos(anterior, datos);
    if (cambios.length) {
      this.historial.registrar({
        tipo: 'modificar',
        nombre: datos.nombre,
        sku: datos.sku,
        productoId: id,
        cambios,
      });
    }
    this.notificaciones.mostrar(`Se modificó el producto «${datos.nombre}».`);
  }

  agregarExistencias(id: string, cantidad: number): void {
    const producto = this.obtener(id);
    if (!producto) throw new Error('El producto ya no existe.');
    const existencia = producto.existencia + cantidad;
    if (!Number.isInteger(cantidad) || cantidad <= 0 || existencia > EXISTENCIA_MAXIMA) {
      throw new Error('La cantidad no es válida.');
    }
    this.guardar(
      this._productos().map((p) =>
        p.id === id ? { ...p, existencia, modificado: new Date().toISOString() } : p,
      ),
    );
    this.historial.registrar({
      tipo: 'existencias',
      nombre: producto.nombre,
      sku: producto.sku,
      productoId: id,
      cambios: [{ campo: 'existencia', antes: producto.existencia, despues: existencia }],
    });
    const unidades = cantidad === 1 ? 'Se agregó 1 unidad' : `Se agregaron ${cantidad} unidades`;
    this.notificaciones.mostrar(`${unidades} a «${producto.nombre}». Ahora hay ${existencia}.`);
  }

  /** Descuenta lo vendido. Falla, sin cambiar nada, si algo no alcanza. */
  descontarVenta(venta: ReferenciaVenta, lineas: Cantidad[]): void {
    for (const { productoId, cantidad } of lineas) {
      const producto = this.obtener(productoId);
      if (!producto) throw new Error('Un producto ya no existe.');
      if (!Number.isInteger(cantidad) || cantidad <= 0 || cantidad > producto.existencia) {
        throw new Error('La cantidad no es válida.');
      }
    }
    this.moverPorVenta('venta', venta, lineas, -1);
  }

  /** Devuelve lo de una venta cancelada; omite los productos que ya no existen. */
  devolverVenta(venta: ReferenciaVenta, lineas: Cantidad[]): void {
    this.moverPorVenta('cancelacion', venta, lineas, 1);
  }

  private moverPorVenta(
    tipo: 'venta' | 'cancelacion',
    { id, folio }: ReferenciaVenta,
    lineas: Cantidad[],
    sentido: 1 | -1,
  ): void {
    const cantidades = new Map(lineas.map((l) => [l.productoId, l.cantidad * sentido]));
    const afectados = this._productos().filter((p) => cantidades.has(p.id));
    const modificado = new Date().toISOString();
    this.guardar(
      this._productos().map((p) => {
        const existencia = Math.min(EXISTENCIA_MAXIMA, p.existencia + (cantidades.get(p.id) ?? 0));
        return cantidades.has(p.id) ? { ...p, existencia, modificado } : p;
      }),
    );
    for (const p of afectados) {
      this.historial.registrar({
        tipo,
        nombre: p.nombre,
        sku: p.sku,
        productoId: p.id,
        venta: { id, folio },
        cambios: [
          { campo: 'existencia', antes: p.existencia, despues: this.obtener(p.id)!.existencia },
        ],
      });
    }
  }

  eliminar(id: string): void {
    const producto = this.obtener(id);
    if (!producto) return;
    if (!sePuedeEliminar(producto)) {
      throw new Error('Solo se pueden eliminar productos con existencia en 0.');
    }
    this.guardar(this._productos().filter((p) => p.id !== id));
    this.imagenes.borrar(id);
    this.historial.registrar({
      tipo: 'eliminar',
      nombre: producto.nombre,
      sku: producto.sku,
      productoId: id,
      cambios: compararDatos(producto),
    });
    this.notificaciones.mostrar(`Se eliminó el producto «${producto.nombre}».`);
  }

  private skusUsados(): string[] {
    const actuales = this._productos().map((p) => p.sku);
    const anteriores = this.historial.movimientos().map((m) => m.sku ?? '');
    return [...actuales, ...anteriores];
  }

  private guardar(productos: Producto[]): void {
    localStorage.setItem(CLAVE, JSON.stringify(productos));
    this._productos.set(productos);
  }
}

function leer(): Producto[] {
  const guardado = localStorage.getItem(CLAVE);
  if (!guardado) return [];
  try {
    const productos: unknown = JSON.parse(guardado);
    if (Array.isArray(productos)) return productos;
  } catch {
    // Se respalda abajo.
  }
  // Conserva los datos ilegibles antes de que el próximo guardado los reemplace.
  localStorage.setItem(`${CLAVE}.respaldo`, guardado);
  return [];
}
