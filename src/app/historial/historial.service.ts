import { inject, Injectable, signal } from '@angular/core';
import { NotificacionesService } from '../notificaciones/notificaciones.service';
import { Movimiento } from './movimiento';

const CLAVE = 'ilusia.historial';

/** Guarda en el navegador todos los cambios, del más antiguo al más reciente. */
@Injectable({ providedIn: 'root' })
export class HistorialService {
  private readonly notificaciones = inject(NotificacionesService);
  private readonly _movimientos = signal<Movimiento[]>(leer());
  readonly movimientos = this._movimientos.asReadonly();

  constructor() {
    window.addEventListener('storage', (evento) => {
      if (evento.key === CLAVE || evento.key === null) this._movimientos.set(leer());
    });
  }

  registrar(movimiento: Omit<Movimiento, 'id' | 'fecha'>): void {
    const movimientos = [
      ...this._movimientos(),
      { ...movimiento, id: crypto.randomUUID(), fecha: new Date().toISOString() },
    ];
    try {
      localStorage.setItem(CLAVE, JSON.stringify(movimientos));
    } catch {
      // El cambio ya se guardó; solo falta su registro.
      this.notificaciones.mostrar('El cambio se guardó, pero no se pudo anotar en el historial.');
      return;
    }
    this._movimientos.set(movimientos);
  }
}

function leer(): Movimiento[] {
  const guardado = localStorage.getItem(CLAVE);
  if (!guardado) return [];
  try {
    const movimientos: unknown = JSON.parse(guardado);
    if (Array.isArray(movimientos)) return movimientos;
  } catch {
    // Se respalda abajo.
  }
  // Conserva los datos ilegibles antes de que el próximo guardado los reemplace.
  localStorage.setItem(`${CLAVE}.respaldo`, guardado);
  return [];
}
