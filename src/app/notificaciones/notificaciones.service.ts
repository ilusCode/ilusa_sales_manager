import { Injectable, signal } from '@angular/core';

export interface Notificacion {
  id: number;
  mensaje: string;
}

const DURACION_MS = 6000;

@Injectable({ providedIn: 'root' })
export class NotificacionesService {
  private readonly _visibles = signal<Notificacion[]>([]);
  readonly visibles = this._visibles.asReadonly();
  private siguienteId = 1;

  mostrar(mensaje: string): void {
    const id = this.siguienteId++;
    this._visibles.update((lista) => [...lista, { id, mensaje }]);
    setTimeout(() => this.cerrar(id), DURACION_MS);
  }

  cerrar(id: number): void {
    this._visibles.update((lista) => lista.filter((n) => n.id !== id));
  }
}
