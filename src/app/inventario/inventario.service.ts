import { Injectable, signal } from '@angular/core';
import { DatosProducto, Producto } from './producto';

const CLAVE = 'ilusia.inventario';

/** Guarda el inventario en el navegador. Al tener backend, solo hay que cambiar este servicio. */
@Injectable({ providedIn: 'root' })
export class InventarioService {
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

  existeSku(sku: string, exceptoId?: string): boolean {
    const buscado = sku.trim().toLowerCase();
    return this._productos().some((p) => p.id !== exceptoId && p.sku.toLowerCase() === buscado);
  }

  agregar(datos: DatosProducto): Producto {
    const ahora = new Date().toISOString();
    const producto: Producto = {
      ...datos,
      id: crypto.randomUUID(),
      creado: ahora,
      modificado: ahora,
    };
    this.guardar([...this._productos(), producto]);
    return producto;
  }

  modificar(id: string, datos: DatosProducto): void {
    if (!this.obtener(id)) throw new Error('El producto ya no existe.');
    this.guardar(
      this._productos().map((p) =>
        p.id === id ? { ...p, ...datos, modificado: new Date().toISOString() } : p,
      ),
    );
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
