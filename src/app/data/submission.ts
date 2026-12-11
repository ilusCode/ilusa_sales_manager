import { signal } from '@angular/core';
import { ConnectionError } from './api';

/** State of a form or dialog while saving. */
export class Submission {
  /** To disable the button and avoid saving twice. */
  readonly inProgress = signal(false);
  readonly error = signal('');

  /** Returns whether it succeeded; otherwise leaves the reason in `error`. */
  async run(action: () => Promise<unknown>, failedAction = 'guardar'): Promise<boolean> {
    if (this.inProgress()) return false;
    this.error.set('');
    this.inProgress.set(true);
    try {
      await action();
      return true;
    } catch (error) {
      this.error.set(
        error instanceof ConnectionError
          ? `No se pudo ${failedAction}. Revisa que la base de datos esté encendida e inténtalo de nuevo.`
          : `No se pudo ${failedAction} porque los datos cambiaron. Revísalos e inténtalo de nuevo.`,
      );
      return false;
    } finally {
      this.inProgress.set(false);
    }
  }
}
