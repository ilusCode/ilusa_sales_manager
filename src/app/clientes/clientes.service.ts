import { inject, Injectable, signal } from '@angular/core';
import { HistorialService } from '../historial/historial.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { normalizar } from '../texto';
import { CAMPOS_CLIENTE, Cliente, DatosCliente } from './cliente';

const CLAVE = 'ilusia.clientes';

/** Guarda los clientes en el navegador. En el historial solo se anota su nombre. */
@Injectable({ providedIn: 'root' })
export class ClientesService {
  private readonly historial = inject(HistorialService);
  private readonly notificaciones = inject(NotificacionesService);
  private readonly _clientes = signal<Cliente[]>(leer());
  readonly clientes = this._clientes.asReadonly();

  constructor() {
    window.addEventListener('storage', (evento) => {
      if (evento.key === CLAVE || evento.key === null) this._clientes.set(leer());
    });
  }

  obtener(id: string): Cliente | undefined {
    return this._clientes().find((c) => c.id === id);
  }

  /** Si ya hay otro cliente con ese nombre y teléfono. */
  repetido({ nombre, telefono }: Pick<Cliente, 'nombre' | 'telefono'>, id?: string): boolean {
    const buscado = normalizar(nombre);
    return this._clientes().some(
      (c) => c.id !== id && c.telefono === telefono && normalizar(c.nombre) === buscado,
    );
  }

  agregar(datos: DatosCliente): Cliente {
    const ahora = new Date().toISOString();
    const cliente = { ...datos, id: crypto.randomUUID(), creado: ahora, modificado: ahora };
    this.guardar([...this._clientes(), cliente]);
    this.historial.registrar({ tipo: 'clienteAgregado', nombre: datos.nombre, cambios: [] });
    this.notificaciones.mostrar(`Se agregó el cliente «${datos.nombre}».`);
    return cliente;
  }

  modificar(id: string, datos: DatosCliente): void {
    const anterior = this.obtener(id);
    if (!anterior) throw new Error('El cliente ya no existe.');
    const modificado = new Date().toISOString();
    this.guardar(this._clientes().map((c) => (c.id === id ? { ...c, ...datos, modificado } : c)));
    const cambios = (Object.keys(CAMPOS_CLIENTE) as (keyof DatosCliente)[])
      .filter((campo) => anterior[campo] !== datos[campo])
      .map((campo) => CAMPOS_CLIENTE[campo]);
    if (cambios.length) {
      this.historial.registrar({
        tipo: 'clienteModificado',
        nombre: datos.nombre,
        detalle: `Cambió: ${cambios.join(', ')}`,
        cambios: [],
      });
    }
    this.notificaciones.mostrar(`Se modificó el cliente «${datos.nombre}».`);
  }

  eliminar(id: string): void {
    const cliente = this.obtener(id);
    if (!cliente) return;
    this.guardar(this._clientes().filter((c) => c.id !== id));
    this.historial.registrar({ tipo: 'clienteEliminado', nombre: cliente.nombre, cambios: [] });
    this.notificaciones.mostrar(`Se eliminó el cliente «${cliente.nombre}».`);
  }

  private guardar(clientes: Cliente[]): void {
    localStorage.setItem(CLAVE, JSON.stringify(clientes));
    this._clientes.set(clientes);
  }
}

function leer(): Cliente[] {
  const guardado = localStorage.getItem(CLAVE);
  if (!guardado) return [];
  try {
    const clientes: unknown = JSON.parse(guardado);
    if (Array.isArray(clientes)) return clientes;
  } catch {
    // Se respalda abajo.
  }
  // Conserva los datos ilegibles antes de que el próximo guardado los reemplace.
  localStorage.setItem(`${CLAVE}.respaldo`, guardado);
  return [];
}
