import { DecimalPipe, formatDate } from '@angular/common';
import { Component, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { crearCsv } from '../../descargas/csv';
import { descargar } from '../../descargas/descargar';
import { ColumnaTabla, Tabla } from '../../descargas/tabla';
import { crearXlsx } from '../../descargas/xlsx';
import { CAMPOS_PRODUCTO } from '../../historial/movimiento';
import { NotificacionesService } from '../../notificaciones/notificaciones.service';
import { DatosProducto, Producto } from '../producto';

const FORMATOS = [
  { clave: 'xlsx', nombre: 'Excel', uso: 'Para abrir en Excel, Numbers o Google Sheets' },
  { clave: 'csv', nombre: 'CSV', uso: 'Para pasar los datos a otros programas' },
  { clave: 'json', nombre: 'JSON', uso: 'Para sistemas o desarrolladores' },
] as const;

type Formato = (typeof FORMATOS)[number];

const COLUMNAS: Record<keyof DatosProducto, Omit<ColumnaTabla, 'titulo'>> = {
  nombre: { ancho: 36 },
  sku: { ancho: 12 },
  categoria: { ancho: 18 },
  descripcion: { ancho: 50 },
  costo: { ancho: 16, formato: 'moneda' },
  precio: { ancho: 16, formato: 'moneda' },
  existencia: { ancho: 14, formato: 'entero' },
  existenciaMinima: { ancho: 20, formato: 'entero' },
};

/** Ventana para descargar productos en Excel, CSV o JSON. Se abre con `abrir()`. */
@Component({
  selector: 'app-descargar-inventario',
  imports: [DecimalPipe],
  templateUrl: './descargar-inventario.html',
  styleUrl: './descargar-inventario.scss',
})
export class DescargarInventario {
  private readonly notificaciones = inject(NotificacionesService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  /** Productos por descargar, en el orden en que deben quedar. */
  readonly productos = input.required<Producto[]>();
  /** Si `productos` es solo una parte del inventario. */
  readonly filtrados = input(false);
  protected readonly formatos = FORMATOS;
  protected readonly error = signal('');

  abrir(): void {
    this.error.set('');
    this.dialogo().nativeElement.showModal();
  }

  protected cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  protected descargar({ clave, nombre }: Formato): void {
    const productos = this.productos();
    const archivo = `inventario-${formatDate(new Date(), 'yyyy-MM-dd', 'en-US')}.${clave}`;
    try {
      switch (clave) {
        case 'xlsx':
          descargar(
            archivo,
            crearXlsx(crearTabla(productos)),
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          );
          break;
        case 'csv':
          descargar(archivo, crearCsv(crearTabla(productos)), 'text/csv;charset=utf-8');
          break;
        case 'json':
          descargar(archivo, JSON.stringify(productos, null, 2), 'application/json');
          break;
      }
    } catch {
      this.error.set('No se pudo crear el archivo. Inténtalo de nuevo.');
      return;
    }
    this.cerrar();
    this.notificaciones.mostrar(`Inventario descargado en ${nombre}: ${archivo}`);
  }
}

function crearTabla(productos: Producto[]): Tabla {
  const campos = Object.keys(COLUMNAS) as (keyof DatosProducto)[];
  return {
    nombre: 'Inventario',
    columnas: campos.map((campo) => ({ titulo: CAMPOS_PRODUCTO[campo], ...COLUMNAS[campo] })),
    filas: productos.map((p) => campos.map((campo) => p[campo])),
  };
}
