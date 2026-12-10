import { Component, input } from '@angular/core';
import { Icono, NombreIcono } from '../../icono';

/** Foto del producto o, si no tiene, el icono de su categoría. El tamaño se da con `--lado`. */
@Component({
  selector: 'app-imagen-producto',
  imports: [Icono],
  template: `
    @if (url(); as u) {
      <img [src]="u" [alt]="alt()" />
    } @else {
      <app-icono [nombre]="icono()" />
    }
  `,
  styleUrl: './imagen-producto.scss',
})
export class ImagenProducto {
  readonly url = input.required<string | undefined>();
  readonly icono = input.required<NombreIcono>();
  /** Vacío si el nombre del producto ya está junto a la imagen. */
  readonly alt = input('');
}
