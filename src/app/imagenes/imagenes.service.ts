import { inject, Injectable, signal } from '@angular/core';
import { HistorialService } from '../historial/historial.service';
import type { Producto } from '../inventario/producto';

export const MAXIMO_IMAGENES = 5;

export interface Imagen {
  datos: Blob;
  /** Dirección para mostrarla mientras la aplicación está abierta. */
  url: string;
}

const BASE = 'ilusia';
const ALMACEN = 'imagenes';
/** Cambia con cada imagen guardada, para avisar a las demás pestañas. */
const CLAVE_AVISO = 'ilusia.imagenes';
const SIN_IMAGENES: readonly Imagen[] = [];

/** Guarda las imágenes en IndexedDB, porque no cabrían en `localStorage`. */
@Injectable({ providedIn: 'root' })
export class ImagenesService {
  private readonly historial = inject(HistorialService);
  /** Imágenes de cada producto, según su id. La primera es la principal. */
  private readonly imagenes = signal<ReadonlyMap<string, Imagen[]>>(new Map());

  constructor() {
    this.recargar();
    window.addEventListener('storage', (evento) => {
      if (evento.key === CLAVE_AVISO || evento.key === null) this.recargar();
    });
  }

  /** Dirección de la imagen principal. */
  url(productoId: string): string | undefined {
    return this.de(productoId)[0]?.url;
  }

  de(productoId: string | undefined): readonly Imagen[] {
    return (productoId && this.imagenes().get(productoId)) || SIN_IMAGENES;
  }

  /** Reemplaza las imágenes del producto por estas. */
  async cambiar(producto: Producto, nuevas: Blob[]): Promise<void> {
    if (nuevas.length > MAXIMO_IMAGENES) throw new Error('Son demasiadas imágenes.');
    const antes = this.de(producto.id).length;
    const despues = nuevas.length;
    if (!antes && !despues) return;
    await this.escribir(producto.id, nuevas);
    this.historial.registrar({
      tipo: despues ? 'imagen' : 'imagenQuitada',
      nombre: producto.nombre,
      sku: producto.sku,
      productoId: producto.id,
      cambios: antes === despues ? [] : [{ campo: 'imagenes', antes, despues }],
    });
  }

  /** Borra las imágenes de un producto que se eliminó. */
  async borrar(productoId: string): Promise<void> {
    try {
      await this.escribir(productoId, []);
    } catch {
      // Solo quedan imágenes que ya no se muestran.
    }
  }

  private async escribir(productoId: string, imagenes: Blob[]): Promise<void> {
    await usarAlmacen('readwrite', (almacen) =>
      imagenes.length ? almacen.put(imagenes, productoId) : almacen.delete(productoId),
    );
    await this.recargar();
    try {
      localStorage.setItem(CLAVE_AVISO, crypto.randomUUID());
    } catch {
      // Las demás pestañas la verán al recargarse.
    }
  }

  private async recargar(): Promise<void> {
    try {
      const [ids, guardadas] = await usarAlmacen('readonly', (almacen) => [
        almacen.getAllKeys(),
        almacen.getAll(),
      ]);
      const anteriores = this.imagenes();
      this.imagenes.set(
        new Map(
          ids.map((id: string, i: number) => {
            const valor: Blob | Blob[] = guardadas[i];
            // Antes cada producto tenía una sola imagen.
            return [id, (Array.isArray(valor) ? valor : [valor]).map(crearImagen)];
          }),
        ),
      );
      [...anteriores.values()].flat().forEach((i) => URL.revokeObjectURL(i.url));
    } catch {
      // Sin almacenamiento disponible, se muestra el icono de la categoría.
    }
  }
}

export function crearImagen(datos: Blob): Imagen {
  return { datos, url: URL.createObjectURL(datos) };
}

/** Ejecuta las peticiones y devuelve sus resultados cuando ya quedaron guardadas. */
async function usarAlmacen(
  modo: IDBTransactionMode,
  pedir: (almacen: IDBObjectStore) => IDBRequest | IDBRequest[],
): Promise<any[]> {
  const base = await abrirBase();
  try {
    return await new Promise((resolver, rechazar) => {
      const transaccion = base.transaction(ALMACEN, modo);
      const peticiones = [pedir(transaccion.objectStore(ALMACEN))].flat();
      transaccion.oncomplete = () => resolver(peticiones.map((p) => p.result));
      transaccion.onabort = () => rechazar(transaccion.error);
    });
  } finally {
    base.close();
  }
}

function abrirBase(): Promise<IDBDatabase> {
  return new Promise((resolver, rechazar) => {
    const peticion = indexedDB.open(BASE, 1);
    peticion.onupgradeneeded = () => peticion.result.createObjectStore(ALMACEN);
    peticion.onsuccess = () => resolver(peticion.result);
    peticion.onerror = () => rechazar(peticion.error);
  });
}
