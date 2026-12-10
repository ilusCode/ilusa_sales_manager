import { DecimalPipe } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { InventarioService } from '../inventario.service';
import { EXISTENCIA_MAXIMA, Producto } from '../producto';

/** Ventana para sumar unidades a un producto. Se abre con `abrir(producto)`. */
@Component({
  selector: 'app-agregar-existencias',
  imports: [DecimalPipe],
  templateUrl: './agregar-existencias.html',
  styleUrl: './agregar-existencias.scss',
})
export class AgregarExistencias {
  private readonly inventario = inject(InventarioService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');

  private readonly elegido = signal<Producto | undefined>(undefined);
  /** Datos actuales, por si la existencia cambió en otra pestaña. */
  protected readonly producto = computed(() => {
    const elegido = this.elegido();
    return elegido && (this.inventario.obtener(elegido.id) ?? elegido);
  });
  private readonly cantidad = signal(NaN);
  /** Existencia que quedaría, o `null` si la cantidad no es válida. */
  protected readonly nuevaExistencia = computed(() => {
    const cantidad = this.cantidad();
    const total = (this.producto()?.existencia ?? 0) + cantidad;
    return Number.isInteger(cantidad) && cantidad > 0 && total <= EXISTENCIA_MAXIMA ? total : null;
  });
  protected readonly error = signal('');

  abrir(producto: Producto): void {
    this.elegido.set(producto);
    this.escribir(NaN);
    this.campo().nativeElement.value = '';
    this.dialogo().nativeElement.showModal();
  }

  protected cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  protected escribir(cantidad: number): void {
    this.cantidad.set(cantidad);
    this.error.set('');
  }

  protected agregar(evento: Event): void {
    evento.preventDefault();
    const producto = this.producto();
    if (!producto) return;
    const cantidad = this.cantidad();
    if (this.nuevaExistencia() === null) {
      this.error.set(
        Number.isInteger(cantidad) && cantidad > 0
          ? 'La cantidad es demasiado grande.'
          : 'Escribe un número entero mayor que 0.',
      );
      this.campo().nativeElement.focus();
      return;
    }
    if (!this.inventario.obtener(producto.id)) {
      this.error.set('Este producto ya no existe en el inventario.');
      return;
    }
    try {
      this.inventario.agregarExistencias(producto.id, cantidad);
    } catch {
      this.error.set(
        'No se pudo guardar. Revisa que el navegador tenga espacio y permita guardar datos.',
      );
      return;
    }
    this.cerrar();
  }
}
