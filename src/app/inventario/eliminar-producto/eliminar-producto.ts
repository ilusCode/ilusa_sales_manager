import { DecimalPipe } from '@angular/common';
import { Component, computed, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { Icono } from '../../icono';
import { InventarioService } from '../inventario.service';
import { Producto, sePuedeEliminar } from '../producto';

/** Ventana que pide confirmación antes de eliminar. Se abre con `abrir(producto)`. */
@Component({
  selector: 'app-eliminar-producto',
  imports: [DecimalPipe, Icono],
  templateUrl: './eliminar-producto.html',
  styleUrl: './eliminar-producto.scss',
})
export class EliminarProducto {
  private readonly inventario = inject(InventarioService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  /** Emite el producto eliminado. */
  readonly eliminado = output<Producto>();
  private readonly elegido = signal<Producto | undefined>(undefined);
  /** Datos actuales, por si la existencia cambió en otra pestaña. */
  protected readonly producto = computed(() => {
    const elegido = this.elegido();
    return elegido && (this.inventario.obtener(elegido.id) ?? elegido);
  });
  protected readonly bloqueado = computed(() => {
    const producto = this.producto();
    return !!producto && !sePuedeEliminar(producto);
  });
  protected readonly error = signal('');

  abrir(producto: Producto): void {
    this.elegido.set(producto);
    this.error.set('');
    this.dialogo().nativeElement.showModal();
  }

  protected cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  protected eliminar(): void {
    const producto = this.producto();
    if (!producto || this.bloqueado()) return;
    try {
      this.inventario.eliminar(producto.id);
    } catch {
      this.error.set('No se pudo eliminar. Revisa que el navegador permita guardar datos.');
      return;
    }
    this.cerrar();
    this.eliminado.emit(producto);
  }
}
