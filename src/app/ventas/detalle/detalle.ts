import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ClientesService } from '../../clientes/clientes.service';
import { Icono } from '../../icono';
import { InventarioService } from '../../inventario/inventario.service';
import { Comprobante } from '../comprobante/comprobante';
import { RegistrarPago } from '../registrar-pago/registrar-pago';
import {
  contarArticulos,
  FORMAS_PAGO,
  importe,
  Pago,
  pagado,
  restar,
  saldo,
  SIN_CLIENTE,
  textoPago,
} from '../venta';
import { VentasService } from '../ventas.service';

@Component({
  selector: 'app-venta-detalle',
  imports: [Comprobante, CurrencyPipe, DatePipe, DecimalPipe, Icono, RegistrarPago, RouterLink],
  templateUrl: './detalle.html',
  styleUrl: './detalle.scss',
})
export class DetalleVenta {
  private readonly ventas = inject(VentasService);
  private readonly clientes = inject(ClientesService);
  private readonly inventario = inject(InventarioService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly dialogoPago = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoPago');

  readonly id = input.required<string>();
  protected readonly venta = computed(() => this.ventas.obtener(this.id()));
  protected readonly nombresPago = FORMAS_PAGO;
  protected readonly textoPago = textoPago;
  protected readonly pagado = pagado;
  protected readonly saldo = saldo;
  protected readonly sinCliente = SIN_CLIENTE;
  protected readonly importe = importe;
  protected readonly restar = restar;
  protected readonly contarArticulos = contarArticulos;
  protected readonly error = signal('');
  protected readonly pagoPorQuitar = signal<Pago | undefined>(undefined);

  protected existe(productoId: string): boolean {
    return !!this.inventario.obtener(productoId);
  }

  protected existeCliente(id: string): boolean {
    return !!this.clientes.obtener(id);
  }

  protected confirmar(): void {
    this.error.set('');
    this.dialogo().nativeElement.showModal();
  }

  protected cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  protected confirmarQuitar(pago: Pago): void {
    this.pagoPorQuitar.set(pago);
    this.error.set('');
    this.dialogoPago().nativeElement.showModal();
  }

  protected cerrarPago(): void {
    this.dialogoPago().nativeElement.close();
  }

  protected quitarPago(): void {
    const pago = this.pagoPorQuitar();
    if (!pago) return;
    try {
      this.ventas.quitarPago(this.id(), pago.id);
    } catch {
      this.error.set('No se pudo quitar. Revisa que el navegador permita guardar datos.');
      return;
    }
    this.cerrarPago();
  }

  protected cancelar(): void {
    try {
      this.ventas.cancelar(this.id());
    } catch {
      this.error.set('No se pudo cancelar. Revisa que el navegador permita guardar datos.');
      return;
    }
    this.cerrar();
  }
}
