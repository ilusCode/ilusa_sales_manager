import {
  DatePipe,
  formatCurrency,
  formatDate,
  formatNumber,
  NgTemplateOutlet,
} from '@angular/common';
import { Component, computed, inject, LOCALE_ID, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { InventarioService } from '../inventario/inventario.service';
import { Paginado } from '../paginado/paginado';
import { Paginador } from '../paginado/paginador';
import { normalizar } from '../texto';
import { VentasService } from '../ventas/ventas.service';
import { HistorialService } from './historial.service';
import { Cambio, CAMPOS_PRODUCTO, TipoMovimiento, TIPOS_MOVIMIENTO } from './movimiento';

@Component({
  selector: 'app-historial',
  imports: [DatePipe, NgTemplateOutlet, Paginado, RouterLink],
  templateUrl: './historial.html',
  styleUrl: './historial.scss',
})
export class Historial {
  private readonly inventario = inject(InventarioService);
  private readonly ventas = inject(VentasService);
  private readonly locale = inject(LOCALE_ID);

  protected readonly movimientos = inject(HistorialService).movimientos;
  protected readonly tipos = Object.entries(TIPOS_MOVIMIENTO) as [TipoMovimiento, string][];
  protected readonly nombresTipo = TIPOS_MOVIMIENTO;

  protected readonly busqueda = signal('');
  protected readonly tipo = signal('');
  protected readonly desde = signal('');
  protected readonly hasta = signal('');

  protected readonly filtrados = computed(() => {
    const texto = normalizar(this.busqueda());
    const tipo = this.tipo();
    const desde = this.desde();
    const hasta = this.hasta();
    return this.movimientos()
      .filter((m) => {
        const dia = formatDate(m.fecha, 'yyyy-MM-dd', this.locale);
        return (
          (!texto ||
            normalizar(`${m.nombre} ${m.sku ?? ''} ${m.venta?.folio ?? ''}`).includes(texto)) &&
          (!tipo || m.tipo === tipo) &&
          (!desde || dia >= desde) &&
          (!hasta || dia <= hasta)
        );
      })
      .reverse();
  });

  protected readonly paginador = new Paginador(this.filtrados, () => [
    this.busqueda(),
    this.tipo(),
    this.desde(),
    this.hasta(),
  ]);

  protected existe(productoId: string | undefined): boolean {
    return !!productoId && !!this.inventario.obtener(productoId);
  }

  protected existeVenta(id: string | undefined): boolean {
    return !!id && !!this.ventas.obtener(id);
  }

  protected nombreCampo(campo: Cambio['campo']): string {
    return campo === 'imagenes' ? 'Imágenes' : CAMPOS_PRODUCTO[campo];
  }

  protected valor(campo: Cambio['campo'], valor: string | number): string {
    if (valor === '') return 'vacío';
    if (typeof valor === 'string') return valor;
    return campo === 'costo' || campo === 'precio'
      ? formatCurrency(valor, this.locale, '$', 'MXN')
      : formatNumber(valor, this.locale);
  }

  protected limpiar(): void {
    this.busqueda.set('');
    this.tipo.set('');
    this.desde.set('');
    this.hasta.set('');
  }
}
