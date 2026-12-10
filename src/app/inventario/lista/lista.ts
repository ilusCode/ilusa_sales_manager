import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CategoriasService } from '../../categorias/categorias.service';
import { CrearCategoria } from '../../categorias/crear-categoria/crear-categoria';
import { normalizar } from '../../texto';
import { Icono, NombreIcono } from '../../icono';
import { ImagenProducto } from '../../imagenes/imagen-producto/imagen-producto';
import { ImagenesService } from '../../imagenes/imagenes.service';
import { Paginado } from '../../paginado/paginado';
import { Paginador } from '../../paginado/paginador';
import { AgregarExistencias } from '../agregar-existencias/agregar-existencias';
import { DescargarInventario } from '../descargar-inventario/descargar-inventario';
import { EliminarProducto } from '../eliminar-producto/eliminar-producto';
import { InventarioService } from '../inventario.service';
import { tieneExistenciaBaja } from '../producto';

type Columna = 'nombre' | 'sku' | 'categoria' | 'precio' | 'existencia';

@Component({
  selector: 'app-inventario-lista',
  imports: [
    AgregarExistencias,
    CrearCategoria,
    CurrencyPipe,
    DecimalPipe,
    DescargarInventario,
    EliminarProducto,
    Icono,
    ImagenProducto,
    Paginado,
    RouterLink,
  ],
  templateUrl: './lista.html',
  styleUrl: './lista.scss',
})
export class Lista {
  protected readonly productos = inject(InventarioService).productos;
  protected readonly imagenes = inject(ImagenesService);
  protected readonly busqueda = signal('');
  protected readonly categoria = signal('');
  protected readonly soloBajos = signal(false);
  protected readonly existenciaBaja = tieneExistenciaBaja;

  private readonly servicioCategorias = inject(CategoriasService);
  protected readonly categorias = this.servicioCategorias.nombres;

  protected readonly columnas: { clave: Columna; nombre: string; numerica?: boolean }[] = [
    { clave: 'nombre', nombre: 'Producto' },
    { clave: 'sku', nombre: 'SKU' },
    { clave: 'categoria', nombre: 'Categoría' },
    { clave: 'precio', nombre: 'Precio', numerica: true },
    { clave: 'existencia', nombre: 'Existencia', numerica: true },
  ];
  protected readonly orden = signal<{ columna: Columna; descendente: boolean }>({
    columna: 'nombre',
    descendente: false,
  });

  protected readonly filtrados = computed(() => {
    const texto = normalizar(this.busqueda());
    const categoria = this.categoria();
    const { columna, descendente } = this.orden();
    const sentido = descendente ? -1 : 1;
    return this.productos()
      .filter(
        (p) =>
          (!texto || normalizar(`${p.nombre} ${p.sku}`).includes(texto)) &&
          (!categoria || p.categoria === categoria) &&
          (!this.soloBajos() || tieneExistenciaBaja(p)),
      )
      .sort((a, b) => comparar(a[columna], b[columna]) * sentido || comparar(a.nombre, b.nombre));
  });

  protected readonly paginador = new Paginador(this.filtrados, () => [
    this.busqueda(),
    this.categoria(),
    this.soloBajos(),
    this.orden(),
  ]);

  /** El primer clic ordena de menor a mayor; los siguientes invierten el orden. */
  protected ordenarPor(columna: Columna): void {
    this.orden.update((o) => ({
      columna,
      descendente: o.columna === columna && !o.descendente,
    }));
  }

  protected direccion(columna: Columna): 'ascending' | 'descending' | null {
    const orden = this.orden();
    if (orden.columna !== columna) return null;
    return orden.descendente ? 'descending' : 'ascending';
  }

  protected iconoCategoria(nombre: string): NombreIcono {
    return this.servicioCategorias.icono(nombre);
  }

  protected limpiar(): void {
    this.busqueda.set('');
    this.categoria.set('');
    this.soloBajos.set(false);
  }
}

function comparar(a: string | number, b: string | number): number {
  return typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), 'es', { numeric: true });
}
