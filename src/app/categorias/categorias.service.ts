import { computed, inject, Injectable, signal } from '@angular/core';
import { HistorialService } from '../historial/historial.service';
import { InventarioService } from '../inventario/inventario.service';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { NombreIcono } from '../icono';
import { normalizar } from '../texto';
import { Categoria, sugerirIcono } from './categoria';

const CLAVE = 'ilusia.categorias';

/** Guarda las categorías en el navegador e incluye las que ya usan los productos. */
@Injectable({ providedIn: 'root' })
export class CategoriasService {
  private readonly inventario = inject(InventarioService);
  private readonly historial = inject(HistorialService);
  private readonly notificaciones = inject(NotificacionesService);
  private readonly guardadas = signal<Categoria[]>(leer());

  readonly categorias = computed(() => {
    const guardadas = this.guardadas();
    const nombres = new Set(guardadas.map((c) => c.nombre));
    const deProductos = new Set(this.inventario.productos().map((p) => p.categoria));
    const faltantes = [...deProductos]
      .filter((nombre) => !nombres.has(nombre))
      .map((nombre) => ({ nombre, icono: sugerirIcono(nombre) }));
    return [...guardadas, ...faltantes].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  });
  readonly nombres = computed(() => this.categorias().map((c) => c.nombre));

  constructor() {
    // Así una categoría no desaparece cuando su último producto cambia a otra.
    try {
      this.guardar(this.categorias());
    } catch {
      // Sin almacenamiento disponible, se siguen mostrando las de los productos.
    }
    window.addEventListener('storage', (evento) => {
      if (evento.key === CLAVE || evento.key === null) this.guardadas.set(leer());
    });
  }

  existe(nombre: string): boolean {
    const buscado = normalizar(nombre);
    return this.nombres().some((n) => normalizar(n) === buscado);
  }

  icono(nombre: string): NombreIcono {
    return this.categorias().find((c) => c.nombre === nombre)?.icono ?? sugerirIcono(nombre);
  }

  agregar(nombre: string, icono = sugerirIcono(nombre)): void {
    this.guardar([...this.categorias(), { nombre, icono }]);
    this.historial.registrar({ tipo: 'categoria', nombre, cambios: [] });
    this.notificaciones.mostrar(`Se creó la categoría «${nombre}».`);
  }

  private guardar(categorias: Categoria[]): void {
    localStorage.setItem(CLAVE, JSON.stringify(categorias));
    this.guardadas.set(categorias);
  }
}

function leer(): Categoria[] {
  const guardado = localStorage.getItem(CLAVE);
  if (!guardado) return [];
  try {
    const categorias: unknown = JSON.parse(guardado);
    if (Array.isArray(categorias)) {
      // Antes solo se guardaba el nombre, sin icono.
      return categorias.map((c: Categoria | string) =>
        typeof c === 'string' ? { nombre: c, icono: sugerirIcono(c) } : c,
      );
    }
  } catch {
    // Se respalda abajo.
  }
  // Conserva los datos ilegibles antes de que el próximo guardado los reemplace.
  localStorage.setItem(`${CLAVE}.respaldo`, guardado);
  return [];
}
