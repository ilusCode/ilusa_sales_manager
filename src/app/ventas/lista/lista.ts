import { CurrencyPipe, DatePipe, DecimalPipe, formatDate } from '@angular/common';
import { Component, computed, inject, LOCALE_ID, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icono } from '../../icono';
import { Paginado } from '../../paginado/paginado';
import { Paginador } from '../../paginado/paginador';
import { normalizar } from '../../texto';
import { Comprobante } from '../comprobante/comprobante';
import { PestanasVentas } from '../pestanas/pestanas';
import { FORMAS_VENTA, FormaVenta, saldo, SIN_CLIENTE, sumar, textoPago, Venta } from '../venta';
import { VentasService } from '../ventas.service';

@Component({
  selector: 'app-ventas-lista',
  imports: [
    Comprobante,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    Icono,
    Paginado,
    PestanasVentas,
    RouterLink,
  ],
  templateUrl: './lista.html',
  styleUrl: './lista.scss',
})
export class ListaVentas {
  private readonly locale = inject(LOCALE_ID);
  protected readonly ventas = inject(VentasService).ventas;
  protected readonly textoPago = textoPago;
  protected readonly saldo = saldo;
  protected readonly sinCliente = SIN_CLIENTE;
  protected readonly formasPago = Object.entries(FORMAS_VENTA) as [FormaVenta, string][];

  protected readonly busqueda = signal('');
  protected readonly formaPago = signal('');
  protected readonly desde = signal('');
  protected readonly hasta = signal('');

  protected readonly filtradas = computed(() => {
    const texto = normalizar(this.busqueda());
    const formaPago = this.formaPago();
    const desde = this.desde();
    const hasta = this.hasta();
    return this.ventas()
      .filter((v) => {
        const dia = this.dia(v.fecha);
        const contenido = [
          v.folio,
          v.cliente?.nombre ?? SIN_CLIENTE,
          ...v.lineas.map((l) => `${l.nombre} ${l.sku}`),
        ].join(' ');
        return (
          (!texto || normalizar(contenido).includes(texto)) &&
          (!formaPago || sePagoCon(v, formaPago)) &&
          (!desde || dia >= desde) &&
          (!hasta || dia <= hasta)
        );
      })
      .reverse();
  });

  protected readonly paginador = new Paginador(this.filtradas, () => [
    this.busqueda(),
    this.formaPago(),
    this.desde(),
    this.hasta(),
  ]);

  protected readonly resumen = computed(() => {
    const hoy = this.dia(new Date());
    const ventas = this.ventas();
    return [
      { nombre: 'Hoy', ...sumarVentas(ventas.filter((v) => this.dia(v.fecha) === hoy)) },
      {
        nombre: 'Este mes',
        ...sumarVentas(ventas.filter((v) => this.dia(v.fecha).startsWith(hoy.slice(0, 7)))),
      },
      { nombre: 'En esta lista', ...sumarVentas(this.filtradas()) },
    ];
  });

  protected limpiar(): void {
    this.busqueda.set('');
    this.formaPago.set('');
    this.desde.set('');
    this.hasta.set('');
  }

  private dia(fecha: string | Date): string {
    return formatDate(fecha, 'yyyy-MM-dd', this.locale);
  }
}

/** `pendiente` son las que aún deben. */
function sePagoCon(venta: Venta, forma: string): boolean {
  if (forma === 'pendiente') return saldo(venta) > 0;
  return venta.formaPago === forma || !!venta.pagos?.some((p) => p.formaPago === forma);
}

/** Las canceladas no cuentan. */
function sumarVentas(ventas: Venta[]): { cantidad: number; total: number } {
  const validas = ventas.filter((v) => !v.cancelada);
  return { cantidad: validas.length, total: sumar(validas.map((v) => v.total)) };
}
