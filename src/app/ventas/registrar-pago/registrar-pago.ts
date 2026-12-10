import { CurrencyPipe } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Icono } from '../../icono';
import { enCentavos, FormaPago, FORMAS_PAGO, saldo, Venta } from '../venta';
import { VentasService } from '../ventas.service';

/** Ventana para anotar el pago de una venta pendiente. Se abre con `abrir(venta)`. */
@Component({
  selector: 'app-registrar-pago',
  imports: [CurrencyPipe, Icono],
  templateUrl: './registrar-pago.html',
  styleUrl: './registrar-pago.scss',
})
export class RegistrarPago {
  private readonly ventas = inject(VentasService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');

  private readonly id = signal('');
  protected readonly venta = computed(() => this.ventas.obtener(this.id()));
  protected readonly saldo = computed(() => {
    const venta = this.venta();
    return venta ? saldo(venta) : 0;
  });

  protected readonly formasPago = Object.entries(FORMAS_PAGO) as [FormaPago, string][];
  protected readonly formaPago = signal<FormaPago>('efectivo');
  protected readonly importe = signal(NaN);
  protected readonly error = signal('');

  /** Propone pagar todo lo que falta. */
  abrir(venta: Venta): void {
    this.id.set(venta.id);
    this.formaPago.set('efectivo');
    this.importe.set(saldo(venta));
    this.error.set('');
    const campo = this.campo().nativeElement;
    campo.value = String(saldo(venta));
    this.dialogo().nativeElement.showModal();
    campo.select();
  }

  protected escribir(importe: number): void {
    this.importe.set(importe);
    this.error.set('');
  }

  protected cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  protected guardar(): void {
    const centavos = enCentavos(this.importe());
    const invalido = !(centavos > 0)
      ? 'Escribe un número mayor que 0.'
      : centavos > enCentavos(this.saldo())
        ? 'No puede ser más de lo que falta.'
        : '';
    if (invalido) {
      this.error.set(invalido);
      this.campo().nativeElement.focus();
      return;
    }
    try {
      this.ventas.registrarPago(this.id(), this.importe(), this.formaPago());
    } catch {
      this.error.set('No se pudo guardar. Revisa que el navegador permita guardar datos.');
      return;
    }
    this.cerrar();
  }
}
