import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CategoriasService } from '../../categorias/categorias.service';
import { Icono } from '../../icono';
import { Galeria } from '../../imagenes/galeria/galeria';
import { ImagenesService } from '../../imagenes/imagenes.service';
import { AgregarExistencias } from '../agregar-existencias/agregar-existencias';
import { EliminarProducto } from '../eliminar-producto/eliminar-producto';
import { InventarioService } from '../inventario.service';
import { tieneExistenciaBaja } from '../producto';

@Component({
  selector: 'app-inventario-detalle',
  imports: [
    AgregarExistencias,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    EliminarProducto,
    Galeria,
    Icono,
    RouterLink,
  ],
  templateUrl: './detalle.html',
  styleUrl: './detalle.scss',
})
export class Detalle {
  private readonly inventario = inject(InventarioService);
  private readonly router = inject(Router);
  protected readonly categorias = inject(CategoriasService);
  protected readonly imagenes = inject(ImagenesService);
  readonly id = input.required<string>();
  protected readonly producto = computed(() => this.inventario.obtener(this.id()));
  protected readonly existenciaBaja = tieneExistenciaBaja;
  protected readonly eliminado = signal(false);

  protected alEliminar(): void {
    // Evita mostrar "no encontrado" mientras se abre la lista.
    this.eliminado.set(true);
    this.router.navigate(['/inventario'], { replaceUrl: true });
  }
}
