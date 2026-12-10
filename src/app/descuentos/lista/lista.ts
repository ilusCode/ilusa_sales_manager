import { CurrencyPipe } from '@angular/common';
import {
  Component,
  computed,
  ElementRef,
  inject,
  LOCALE_ID,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icono } from '../../icono';
import { Paginado } from '../../paginado/paginado';
import { Paginador } from '../../paginado/paginador';
import { Descuento, estado, ESTADOS, textoAlcance, textoValor, textoVigencia } from '../descuento';
import { DescuentosService } from '../descuentos.service';

@Component({
  selector: 'app-descuentos-lista',
  imports: [CurrencyPipe, Icono, Paginado, RouterLink],
  templateUrl: './lista.html',
  styleUrl: './lista.scss',
})
export class ListaDescuentos {
  private readonly servicio = inject(DescuentosService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  protected readonly locale = inject(LOCALE_ID);

  protected readonly descuentos = computed(() =>
    [...this.servicio.descuentos()].sort((a, b) =>
      a.nombre.localeCompare(b.nombre, 'es', { numeric: true }),
    ),
  );
  protected readonly paginador = new Paginador(this.descuentos, () => null);

  protected readonly estado = estado;
  protected readonly nombresEstado = ESTADOS;
  protected readonly textoValor = textoValor;
  protected readonly textoAlcance = textoAlcance;
  protected readonly textoVigencia = textoVigencia;

  protected readonly porEliminar = signal<Descuento | undefined>(undefined);
  protected readonly error = signal('');
  protected readonly errorActivar = signal('');

  protected activar(d: Descuento): void {
    this.errorActivar.set('');
    try {
      this.servicio.activar(d.id, !d.activo);
    } catch {
      this.errorActivar.set('No se pudo guardar. Revisa que el navegador permita guardar datos.');
    }
  }

  protected confirmar(d: Descuento): void {
    this.porEliminar.set(d);
    this.error.set('');
    this.dialogo().nativeElement.showModal();
  }

  protected cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  protected eliminar(): void {
    const descuento = this.porEliminar();
    if (!descuento) return;
    try {
      this.servicio.eliminar(descuento.id);
    } catch {
      this.error.set('No se pudo eliminar. Revisa que el navegador permita guardar datos.');
      return;
    }
    this.cerrar();
  }
}
