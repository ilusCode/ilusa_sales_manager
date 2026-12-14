import { Component, inject, signal, viewChild } from '@angular/core';
import { Api } from '../data/api';
import { Submission } from '../data/submission';
import { NotificationsService } from '../notifications/notifications.service';
import { Dialog } from '../ui/dialog';
import { MIN_PASSWORD } from './user';

/** Lets whoever is signed in change their own password. Opened with `open()`. */
@Component({
  selector: 'app-password-dialog',
  imports: [Dialog],
  template: `
    <app-dialog #dialog heading="Cambiar mi contraseña" describedBy="password-dialog-note">
      <form (submit)="$event.preventDefault(); save()" novalidate>
        <p class="note" id="password-dialog-note">
          Al cambiarla se cierra tu sesión en tus otros dispositivos.
        </p>
        <label class="title" for="current-password">Contraseña actual</label>
        <input
          id="current-password"
          type="password"
          autocomplete="current-password"
          [value]="current()"
          (input)="current.set($any($event.target).value)"
        />
        <label class="title" for="new-password">Contraseña nueva</label>
        <input
          id="new-password"
          type="password"
          autocomplete="new-password"
          aria-describedby="new-password-note"
          [value]="password()"
          (input)="password.set($any($event.target).value)"
        />
        <p class="note" id="new-password-note">Al menos {{ minPassword }} caracteres.</p>
        <label class="title" for="repeat-password">Repite la contraseña nueva</label>
        <input
          id="repeat-password"
          type="password"
          autocomplete="new-password"
          [value]="repeat()"
          (input)="repeat.set($any($event.target).value)"
        />
        <p class="error" role="alert">{{ error() || submission.error() }}</p>
        <div class="actions">
          <button class="button" type="submit" [disabled]="submission.inProgress()">
            Cambiar contraseña
          </button>
          <button class="button secondary" type="button" (click)="dialog.close()">Cancelar</button>
        </div>
      </form>
    </app-dialog>
  `,
  styles: `
    form {
      display: grid;
      gap: 0.35rem;
    }

    .title {
      margin-top: 0.5rem;
      font-weight: 600;
    }

    .note {
      margin: 0;
    }

    .error {
      min-height: 1.25rem;
      margin: 0.5rem 0 0;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
    }
  `,
})
export class PasswordDialog {
  private readonly api = inject(Api);
  private readonly notifications = inject(NotificationsService);
  private readonly dialog = viewChild.required<Dialog>('dialog');

  protected readonly minPassword = MIN_PASSWORD;
  protected readonly current = signal('');
  protected readonly password = signal('');
  protected readonly repeat = signal('');
  protected readonly error = signal('');
  protected readonly submission = new Submission();

  open(): void {
    this.current.set('');
    this.password.set('');
    this.repeat.set('');
    this.error.set('');
    this.submission.error.set('');
    this.dialog().open();
  }

  protected async save(): Promise<void> {
    this.error.set(
      !this.current()
        ? 'Escribe tu contraseña actual.'
        : this.password().length < MIN_PASSWORD
          ? `La contraseña nueva debe tener al menos ${MIN_PASSWORD} caracteres.`
          : this.repeat() !== this.password()
            ? 'La contraseña nueva no coincide.'
            : '',
    );
    if (this.error()) return;
    const changed = await this.submission.run(() =>
      this.api.changePassword(this.current(), this.password()),
    );
    if (!changed) return;
    this.dialog().close();
    this.notifications.show('Tu contraseña cambió.');
  }
}
