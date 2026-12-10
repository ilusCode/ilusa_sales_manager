import { CurrencyPipe } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icono } from '../../icono';
import { Paginado } from '../../paginado/paginado';
import { Paginador } from '../../paginado/paginador';
import { normalizar } from '../../texto';
import { saldo, sumar } from '../../ventas/venta';
import { VentasService } from '../../ventas/ventas.service';
import { Cliente, textoTelefono } from '../cliente';
import { ClientesService } from '../clientes.service';

@Component({
  selector: 'app-clientes-lista',
  imports: [CurrencyPipe, Icono, Paginado, RouterLink],
  templateUrl: './lista.html',
  styleUrl: './lista.scss',
})
export class ListaClientes {
  private readonly servicio = inject(ClientesService);
  private readonly ventas = inject(VentasService).ventas;
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly clientes = this.servicio.clientes;
  protected readonly busqueda = signal('');
  protected readonly filtrados = computed(() => {
    const texto = normalizar(this.busqueda());
    // Encuentra el teléfono aunque se escriba con espacios o guiones.
    const digitos = /^[\d\s().+-]+$/.test(texto) ? texto.replace(/\D/g, '') : '';
    return this.clientes()
      .filter(
        (c) =>
          !texto ||
          normalizar(`${c.nombre} ${c.correo}`).includes(texto) ||
          (digitos && c.telefono.includes(digitos)),
      )
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  });
  protected readonly paginador = new Paginador(this.filtrados, () => this.busqueda());
  protected readonly textoTelefono = textoTelefono;

  protected readonly porEliminar = signal<Cliente | undefined>(undefined);
  /** Lo que debe el cliente que se va a eliminar. */
  protected readonly debe = computed(() => {
    const id = this.porEliminar()?.id;
    return sumar(
      this.ventas()
        .filter((v) => v.cliente?.id === id)
        .map(saldo),
    );
  });
  protected readonly error = signal('');

  protected confirmar(c: Cliente): void {
    this.porEliminar.set(c);
    this.error.set('');
    this.dialogo().nativeElement.showModal();
  }

  protected cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  protected eliminar(): void {
    const cliente = this.porEliminar();
    if (!cliente) return;
    try {
      this.servicio.eliminar(cliente.id);
    } catch {
      this.error.set('No se pudo eliminar. Revisa que el navegador permita guardar datos.');
      return;
    }
    this.cerrar();
  }
}
