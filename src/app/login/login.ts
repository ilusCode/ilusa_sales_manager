import { Component, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { Api, WrongPassword } from '../data/api';

/** Asks who is using the app, with their user name and password, before showing anything. */
@Component({
  selector: 'app-login',
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private readonly api = inject(Api);
  private readonly usernameField =
    viewChild.required<ElementRef<HTMLInputElement>>('usernameField');
  private readonly passwordField =
    viewChild.required<ElementRef<HTMLInputElement>>('passwordField');
  /** The user name and password were right. */
  readonly signedIn = output();

  /** No one can sign in yet. */
  protected readonly needsSetup = this.api.needsSetup;
  protected readonly username = signal('');
  protected readonly password = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected async submit(): Promise<void> {
    if (!this.username().trim()) {
      this.error.set('Escribe tu usuario.');
      this.usernameField().nativeElement.focus();
      return;
    }
    if (!this.password()) {
      this.error.set('Escribe tu contraseña.');
      this.passwordField().nativeElement.focus();
      return;
    }
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.login(this.username(), this.password());
      this.password.set('');
      this.signedIn.emit();
    } catch (error) {
      this.error.set(
        error instanceof WrongPassword
          ? error.tooMany
            ? 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.'
            : 'El usuario o la contraseña no son correctos.'
          : 'No hay conexión con el servicio. Revisa que la aplicación esté iniciada.',
      );
      this.passwordField().nativeElement.select();
    } finally {
      this.busy.set(false);
    }
  }
}
