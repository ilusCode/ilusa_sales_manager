import { inject, Injectable, LOCALE_ID, signal } from '@angular/core';
import { HistorialService } from '../historial/historial.service';
import { TipoMovimiento } from '../historial/movimiento';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { normalizar } from '../texto';
import { DescuentoAplicado } from '../ventas/venta';
import {
  calcular,
  DatosDescuento,
  describir,
  Descuento,
  estado,
  LineaDescontable,
} from './descuento';

const CLAVE = 'ilusia.descuentos';
/** Indica que ya se cargó el descuento inicial, para que no reaparezca al eliminarlo. */
const CLAVE_INICIAL = 'ilusia.descuentos.inicial';

const DESCUENTO_INICIAL: DatosDescuento = {
  nombre: 'Precio de compra',
  tipo: 'costo',
  valor: 0,
  alcance: 'venta',
  categoria: '',
  productos: [],
  compraMinima: 0,
  desde: '',
  hasta: '',
  activo: true,
};

/** Guarda los descuentos en el navegador. */
@Injectable({ providedIn: 'root' })
export class DescuentosService {
  private readonly historial = inject(HistorialService);
  private readonly notificaciones = inject(NotificacionesService);
  private readonly locale = inject(LOCALE_ID);
  private readonly _descuentos = signal<Descuento[]>(leer());
  readonly descuentos = this._descuentos.asReadonly();

  constructor() {
    this.cargarInicial();
    window.addEventListener('storage', (evento) => {
      if (evento.key === CLAVE || evento.key === null) this._descuentos.set(leer());
    });
  }

  obtener(id: string): Descuento | undefined {
    return this._descuentos().find((d) => d.id === id);
  }

  /** Los que hoy se pueden usar en una venta. */
  vigentes(): Descuento[] {
    return this._descuentos().filter((d) => estado(d) === 'vigente');
  }

  /** Lo que descuenta de esas líneas, o `undefined` si no aplica. */
  aplicar(id: string, lineas: LineaDescontable[]): DescuentoAplicado | undefined {
    const descuento = this.obtener(id);
    if (!descuento || estado(descuento) !== 'vigente') return undefined;
    const importe = calcular(descuento, lineas);
    return importe > 0 ? { id, nombre: descuento.nombre, importe } : undefined;
  }

  /** Si ya hay otro descuento con ese nombre. */
  nombreRepetido(nombre: string, id?: string): boolean {
    const buscado = normalizar(nombre);
    return this._descuentos().some((d) => d.id !== id && normalizar(d.nombre) === buscado);
  }

  agregar(datos: DatosDescuento): Descuento {
    const descuento = { ...datos, id: crypto.randomUUID() };
    this.guardar([...this._descuentos(), descuento]);
    this.registrar('descuentoAgregado', datos);
    this.notificaciones.mostrar(`Se agregó el descuento «${datos.nombre}».`);
    return descuento;
  }

  modificar(id: string, datos: DatosDescuento): void {
    const anterior = this.obtener(id);
    if (!anterior) throw new Error('El descuento ya no existe.');
    const nuevo = { ...datos, id };
    this.guardar(this._descuentos().map((d) => (d.id === id ? nuevo : d)));
    if (JSON.stringify({ ...anterior, ...nuevo }) !== JSON.stringify(anterior)) {
      this.registrar('descuentoModificado', datos);
    }
    this.notificaciones.mostrar(`Se modificó el descuento «${datos.nombre}».`);
  }

  activar(id: string, activo: boolean): void {
    const descuento = this.obtener(id);
    if (!descuento) return;
    this.guardar(this._descuentos().map((d) => (d.id === id ? { ...d, activo } : d)));
    this.registrar(activo ? 'descuentoActivado' : 'descuentoDesactivado', descuento);
    this.notificaciones.mostrar(
      `Se ${activo ? 'activó' : 'desactivó'} el descuento «${descuento.nombre}».`,
    );
  }

  eliminar(id: string): void {
    const descuento = this.obtener(id);
    if (!descuento) return;
    this.guardar(this._descuentos().filter((d) => d.id !== id));
    this.registrar('descuentoEliminado', descuento);
    this.notificaciones.mostrar(`Se eliminó el descuento «${descuento.nombre}».`);
  }

  private cargarInicial(): void {
    try {
      if (localStorage.getItem(CLAVE_INICIAL)) return;
      if (!this.nombreRepetido(DESCUENTO_INICIAL.nombre)) {
        this.guardar([...this._descuentos(), { ...DESCUENTO_INICIAL, id: crypto.randomUUID() }]);
      }
      localStorage.setItem(CLAVE_INICIAL, 'cargado');
    } catch {
      // Sin almacenamiento disponible, la aplicación sigue sin él.
    }
  }

  private registrar(tipo: TipoMovimiento, datos: DatosDescuento): void {
    this.historial.registrar({
      tipo,
      nombre: datos.nombre,
      detalle: describir(datos, this.locale),
      cambios: [],
    });
  }

  private guardar(descuentos: Descuento[]): void {
    localStorage.setItem(CLAVE, JSON.stringify(descuentos));
    this._descuentos.set(descuentos);
  }
}

function leer(): Descuento[] {
  const guardado = localStorage.getItem(CLAVE);
  if (!guardado) return [];
  try {
    const descuentos: unknown = JSON.parse(guardado);
    if (Array.isArray(descuentos)) return descuentos;
  } catch {
    // Se respalda abajo.
  }
  // Conserva los datos ilegibles antes de que el próximo guardado los reemplace.
  localStorage.setItem(`${CLAVE}.respaldo`, guardado);
  return [];
}
