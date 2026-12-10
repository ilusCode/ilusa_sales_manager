import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { textoTelefono } from '../../clientes/cliente';
import { ClientesService } from '../../clientes/clientes.service';
import { Icono } from '../../icono';
import { Paginado } from '../../paginado/paginado';
import { Paginador } from '../../paginado/paginador';
import { normalizar } from '../../texto';
import { PestanasVentas } from '../pestanas/pestanas';
import { RegistrarPago } from '../registrar-pago/registrar-pago';
import { pagado, saldo, sumar, Venta } from '../venta';
import { VentasService } from '../ventas.service';

@Component({
  selector: 'app-ventas-pendientes',
  imports: [
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    Icono,
    Paginado,
    PestanasVentas,
    RegistrarPago,
    RouterLink,
  ],
  templateUrl: './pendientes.html',
  styleUrl: './pendientes.scss',
})
export class VentasPendientes {
  private readonly clientes = inject(ClientesService);
  private readonly ventas = inject(VentasService).ventas;

  /** Primero las más antiguas, que son las que más urge cobrar. */
  protected readonly pendientes = computed(() => this.ventas().filter((v) => saldo(v) > 0));
  protected readonly busqueda = signal('');
  protected readonly filtradas = computed(() => {
    const texto = normalizar(this.busqueda());
    return this.pendientes().filter(
      (v) => !texto || normalizar(`${v.folio} ${v.cliente?.nombre ?? ''}`).includes(texto),
    );
  });
  protected readonly paginador = new Paginador(this.filtradas, () => this.busqueda());

  protected readonly resumen = computed(() => [
    { nombre: 'Total por cobrar', ...sumarSaldos(this.pendientes()) },
    { nombre: 'En esta lista', ...sumarSaldos(this.filtradas()) },
  ]);

  protected readonly pagado = pagado;
  protected readonly saldo = saldo;
  protected readonly textoTelefono = textoTelefono;

  protected telefono(venta: Venta): string | undefined {
    return venta.cliente && this.clientes.obtener(venta.cliente.id)?.telefono;
  }
}

function sumarSaldos(ventas: Venta[]): { cantidad: number; total: number } {
  return { cantidad: ventas.length, total: sumar(ventas.map(saldo)) };
}
