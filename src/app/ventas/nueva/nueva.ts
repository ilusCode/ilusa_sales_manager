import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, LOCALE_ID, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CategoriasService } from '../../categorias/categorias.service';
import { textoTelefono } from '../../clientes/cliente';
import { ClientesService } from '../../clientes/clientes.service';
import { textoValor } from '../../descuentos/descuento';
import { DescuentosService } from '../../descuentos/descuentos.service';
import { Icono } from '../../icono';
import { ImagenProducto } from '../../imagenes/imagen-producto/imagen-producto';
import { ImagenesService } from '../../imagenes/imagenes.service';
import { InventarioService } from '../../inventario/inventario.service';
import { Paginado } from '../../paginado/paginado';
import { Paginador } from '../../paginado/paginador';
import { normalizar } from '../../texto';
import { CarritoService } from '../carrito.service';
import { contarArticulos, FORMAS_VENTA, FormaVenta, restar, SIN_CLIENTE } from '../venta';
import { VentasService } from '../ventas.service';

@Component({
  selector: 'app-venta-nueva',
  imports: [CurrencyPipe, DecimalPipe, Icono, ImagenProducto, Paginado, RouterLink],
  templateUrl: './nueva.html',
  styleUrl: './nueva.scss',
})
export class NuevaVenta {
  private readonly ventas = inject(VentasService);
  private readonly router = inject(Router);
  private readonly productos = inject(InventarioService).productos;
  protected readonly carrito = inject(CarritoService);
  protected readonly categorias = inject(CategoriasService);
  private readonly servicioDescuentos = inject(DescuentosService);
  protected readonly locale = inject(LOCALE_ID);
  protected readonly imagenes = inject(ImagenesService);

  protected readonly busqueda = signal('');
  protected readonly categoria = signal('');
  /** Los agotados van al final. */
  protected readonly filtrados = computed(() => {
    const texto = normalizar(this.busqueda());
    const categoria = this.categoria();
    return this.productos()
      .filter(
        (p) =>
          (!texto || normalizar(`${p.nombre} ${p.sku}`).includes(texto)) &&
          (!categoria || p.categoria === categoria),
      )
      .sort(
        (a, b) =>
          Number(a.existencia === 0) - Number(b.existencia === 0) ||
          a.nombre.localeCompare(b.nombre, 'es', { numeric: true }),
      );
  });
  protected readonly paginador = new Paginador(this.filtrados, () => [
    this.busqueda(),
    this.categoria(),
  ]);

  private readonly servicioClientes = inject(ClientesService);
  protected readonly clientes = computed(() =>
    [...this.servicioClientes.clientes()].sort((a, b) =>
      a.nombre.localeCompare(b.nombre, 'es', { numeric: true }),
    ),
  );
  protected readonly sinCliente = SIN_CLIENTE;
  protected readonly textoTelefono = textoTelefono;

  protected readonly descuentos = computed(() =>
    this.servicioDescuentos
      .vigentes()
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true })),
  );
  /** El elegido, si no descuenta nada en esta venta. */
  protected readonly descuentoSinEfecto = computed(() =>
    this.carrito.descuento()
      ? undefined
      : this.descuentos().find((d) => d.id === this.carrito.descuentoId()),
  );
  protected readonly textoValor = textoValor;

  protected readonly formasPago = Object.entries(FORMAS_VENTA) as [FormaVenta, string][];
  protected readonly formaPago = this.carrito.formaPago;
  protected readonly pendiente = computed(() => this.formaPago() === 'pendiente');
  protected readonly recibido = signal(NaN);
  /** Negativo si el pago no alcanza; `null` si no se anotó. */
  protected readonly cambio = computed(() =>
    this.formaPago() === 'efectivo' && this.esNumero(this.recibido())
      ? restar(this.recibido(), this.carrito.total())
      : null,
  );
  protected readonly articulos = computed(() =>
    contarArticulos(this.carrito.lineas().filter((l) => !l.error)),
  );
  protected readonly puedeCobrar = computed(
    () =>
      this.carrito.valido() &&
      (this.cambio() ?? 0) >= 0 &&
      (!this.pendiente() || (!!this.carrito.cliente() && this.carrito.total() > 0)),
  );
  protected readonly error = signal('');

  /** Para agregar con Enter o con un lector de códigos: SKU exacto o único resultado. */
  protected agregarBuscado(): void {
    const sku = normalizar(this.busqueda());
    const encontrados = this.filtrados();
    const producto =
      encontrados.find((p) => normalizar(p.sku) === sku) ??
      (encontrados.length === 1 ? encontrados[0] : undefined);
    if (!sku || !producto) return;
    this.carrito.agregar(producto);
    this.busqueda.set('');
  }

  protected esNumero(valor: number): boolean {
    return !Number.isNaN(valor);
  }

  protected vaciar(): void {
    this.carrito.vaciar();
    this.recibido.set(NaN);
    this.error.set('');
  }

  protected cobrar(): void {
    if (!this.puedeCobrar()) return;
    this.error.set('');
    try {
      const { id } = this.ventas.registrar({
        lineas: this.carrito
          .lineas()
          .map((l) => ({ productoId: l.producto.id, cantidad: l.cantidad })),
        formaPago: this.formaPago(),
        clienteId: this.carrito.cliente()?.id,
        descuentoId: this.carrito.descuento()?.id,
        recibido: this.cambio() === null ? undefined : this.recibido(),
      });
      this.carrito.vaciar();
      this.router.navigate(['/ventas', id], { replaceUrl: true });
    } catch {
      this.error.set(
        'No se pudo registrar la venta. Revisa que el navegador tenga espacio y permita guardar datos.',
      );
    }
  }
}
