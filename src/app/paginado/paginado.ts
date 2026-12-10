import { Component, input } from '@angular/core';
import { Icono } from '../icono';
import { Paginador } from './paginador';

@Component({
  selector: 'app-paginado',
  imports: [Icono],
  templateUrl: './paginado.html',
  styleUrl: './paginado.scss',
})
export class Paginado {
  readonly paginador = input.required<Paginador<unknown>>();
  protected readonly tamanos = [5, 10, 25, 50];
}
