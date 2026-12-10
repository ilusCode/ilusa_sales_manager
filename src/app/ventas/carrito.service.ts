import { computed, inject, Injectable, signal } from '@angular/core';
import { ClientesService } from '../clientes/clientes.service';
import { DescuentosService } from '../descuentos/descuentos.service';
import { InventarioService } from '../inventario/inventario.service';
import { Producto } from '../inventario/producto';
import { FormaVenta, importe, restar, sumar } from './venta';

/** La venta que se está armando. Se conserva al visitar otras pantallas, no al recargar. */
@Injectable({ providedIn: 'root' })
export class CarritoService {
  private readonly clientes = inject(ClientesService);
  private readonly descuentos = inject(DescuentosService);
  private readonly inventario = inject(InventarioService);
  private readonly cantidades = signal<ReadonlyMap<string, number>>(new Map());

  /** Usa los precios y existencias actuales; omite los productos que se hayan eliminado. */
  readonly lineas = computed(() =>
    [...this.cantidades()].flatMap(([id, cantidad]) => {
      const producto = this.inventario.obtener(id);
      if (!producto) return [];
      const error = revisar(cantidad, producto.existencia);
      const subtotal = error ? 0 : importe({ precio: producto.precio, cantidad });
      return [{ producto, cantidad, error, subtotal }];
    }),
  );
  readonly subtotal = computed(() => sumar(this.lineas().map((l) => l.subtotal)));
  /** El cliente que se eligió, o vacío. */
  readonly clienteId = signal('');
  /** `undefined` si no se eligió o si ya se eliminó. */
  readonly cliente = computed(() => this.clientes.obtener(this.clienteId()));
  readonly formaPago = signal<FormaVenta>('efectivo');
  /** El descuento que se eligió, o vacío. */
  readonly descuentoId = signal('');
  /** `undefined` si no se eligió o si no aplica a estos productos. */
  readonly descuento = computed(() =>
    this.descuentos.aplicar(
      this.descuentoId(),
      this.lineas()
        .filter((l) => !l.error)
        .map(({ producto: { id, categoria, precio, costo }, cantidad }) => ({
          productoId: id,
          categoria,
          precio,
          costo,
          cantidad,
        })),
    ),
  );
  readonly total = computed(() => restar(this.subtotal(), this.descuento()?.importe ?? 0));
  readonly valido = computed(() => {
    const lineas = this.lineas();
    return lineas.length > 0 && lineas.every((l) => !l.error);
  });

  cantidad(productoId: string): number {
    return this.cantidades().get(productoId) ?? 0;
  }

  /** Agrega una unidad, si todavía hay existencia. */
  agregar(producto: Producto): void {
    const cantidad = (this.cantidad(producto.id) || 0) + 1;
    if (cantidad <= producto.existencia) this.cambiar(producto.id, cantidad);
  }

  cambiar(productoId: string, cantidad: number): void {
    this.cantidades.update((c) => new Map(c).set(productoId, cantidad));
  }

  quitar(productoId: string): void {
    this.cantidades.update((c) => new Map([...c].filter(([id]) => id !== productoId)));
  }

  vaciar(): void {
    this.cantidades.set(new Map());
    this.clienteId.set('');
    this.formaPago.set('efectivo');
    this.descuentoId.set('');
  }
}

function revisar(cantidad: number, existencia: number): string {
  if (!Number.isInteger(cantidad) || cantidad < 1) return 'Escribe un número entero mayor que 0.';
  if (cantidad > existencia)
    return existencia ? `Solo hay ${existencia}.` : 'Ya no hay existencia.';
  return '';
}
