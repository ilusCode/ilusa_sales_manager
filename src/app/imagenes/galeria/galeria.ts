import { Component, computed, input, linkedSignal } from '@angular/core';
import { Icono, NombreIcono } from '../../icono';
import { ImagenProducto } from '../imagen-producto/imagen-producto';
import type { Imagen } from '../imagenes.service';

/** Distancia mínima, en píxeles, para que deslizar el dedo cambie de imagen. */
const DESLIZAMIENTO_MINIMO = 40;

/** Imagen grande del producto; si hay varias, se recorren con flechas, miniaturas o el dedo. */
@Component({
  selector: 'app-galeria',
  imports: [Icono, ImagenProducto],
  templateUrl: './galeria.html',
  styleUrl: './galeria.scss',
  host: {
    '(keydown.arrowLeft)': 'mover(-1)',
    '(keydown.arrowRight)': 'mover(1)',
  },
})
export class Galeria {
  readonly imagenes = input.required<readonly Imagen[]>();
  readonly icono = input.required<NombreIcono>();
  readonly nombre = input.required<string>();
  /** Vuelve a la principal cuando cambian las imágenes. */
  protected readonly elegida = linkedSignal({ source: this.imagenes, computation: () => 0 });
  protected readonly varias = computed(() => this.imagenes().length > 1);

  private inicioX: number | null = null;

  /** Después de la última sigue la primera, y al revés. */
  protected mover(pasos: number): void {
    const total = this.imagenes().length;
    if (total) this.elegida.update((i) => (i + pasos + total) % total);
  }

  protected empezarDeslizar(evento: PointerEvent): void {
    this.inicioX = evento.isPrimary ? evento.clientX : null;
  }

  protected terminarDeslizar(evento: PointerEvent): void {
    if (this.inicioX === null) return;
    const distancia = evento.clientX - this.inicioX;
    this.inicioX = null;
    if (Math.abs(distancia) >= DESLIZAMIENTO_MINIMO) this.mover(distancia < 0 ? 1 : -1);
  }

  protected cancelarDeslizar(): void {
    this.inicioX = null;
  }
}
