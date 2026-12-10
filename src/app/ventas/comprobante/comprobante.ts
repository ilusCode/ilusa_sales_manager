import {
  Component,
  computed,
  ElementRef,
  inject,
  LOCALE_ID,
  signal,
  viewChild,
} from '@angular/core';
import { descargar } from '../../descargas/descargar';
import { crearPdf } from '../../descargas/pdf';
import { Icono } from '../../icono';
import { NotificacionesService } from '../../notificaciones/notificaciones.service';
import { Venta } from '../venta';
import { crearTicket } from './ticket';

const TIPO = 'application/pdf';

/** Ventana con el comprobante de una venta. Se abre con `abrir(venta)`. */
@Component({
  selector: 'app-comprobante',
  imports: [Icono],
  templateUrl: './comprobante.html',
  styleUrl: './comprobante.scss',
})
export class Comprobante {
  private readonly locale = inject(LOCALE_ID);
  private readonly notificaciones = inject(NotificacionesService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  private readonly venta = signal<Venta | undefined>(undefined);
  protected readonly ticket = computed(() => {
    const venta = this.venta();
    return venta && crearTicket(venta, this.locale);
  });
  protected readonly error = signal('');
  /** No todos los navegadores permiten compartir archivos. */
  protected readonly sePuedeCompartir = !!navigator.canShare?.({
    files: [new File([''], 'comprobante.pdf', { type: TIPO })],
  });

  abrir(venta: Venta): void {
    this.venta.set(venta);
    this.error.set('');
    this.dialogo().nativeElement.showModal();
  }

  protected cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  protected descargar(): void {
    const venta = this.venta();
    const ticket = this.ticket();
    if (!venta || !ticket) return;
    descargar(nombreArchivo(venta), crearPdf(ticket), TIPO);
    this.cerrar();
    this.notificaciones.mostrar(`Se descargó el comprobante de la venta ${venta.folio}.`);
  }

  protected async compartir(): Promise<void> {
    const venta = this.venta();
    const ticket = this.ticket();
    if (!venta || !ticket) return;
    this.error.set('');
    const archivo = new File([crearPdf(ticket)], nombreArchivo(venta), { type: TIPO });
    try {
      await navigator.share({ files: [archivo], title: ticket.titulo });
    } catch (error) {
      // AbortError: se cerró el menú de compartir sin elegir nada.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      this.error.set('No se pudo compartir. Descárgalo y envíalo como archivo.');
    }
  }
}

function nombreArchivo(venta: Venta): string {
  return `comprobante-${venta.folio}.pdf`;
}
