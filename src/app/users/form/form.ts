import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../data/api';
import { Submission } from '../../data/submission';
import { BackLink } from '../../ui/back-link';
import {
  allPermissions,
  Level,
  levelName,
  Permissions,
  permissionsOf,
  Section,
  SECTIONS,
} from '../permissions';
import { MIN_PASSWORD, Role, ROLES, User, USERNAME, UserChanges } from '../user';

type Field = 'name' | 'username' | 'password' | 'repeat';

/** Adds a user, or changes the name, role, permissions or password of one. */
@Component({
  selector: 'app-user-form',
  imports: [BackLink, RouterLink],
  templateUrl: './form.html',
  styleUrl: './form.scss',
})
export class UserForm implements OnInit {
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  /** Comes from the route; without an id a new user is added. */
  readonly id = input<string>();
  /** The user being changed, once read. */
  protected readonly user = signal<User | undefined>(undefined);
  protected readonly notFound = signal(false);
  protected readonly isMe = computed(() => !!this.id() && this.id() === this.api.user()?.id);

  protected readonly roles = Object.entries(ROLES) as [Role, string][];
  protected readonly minPassword = MIN_PASSWORD;
  protected readonly name = signal('');
  protected readonly username = signal('');
  protected readonly role = signal<Role>('employee');
  protected readonly password = signal('');
  protected readonly repeat = signal('');
  /** What an employee may do in each section; an administrator may do everything. */
  protected readonly permissions = signal<Permissions>(allPermissions());
  protected readonly sections = (Object.keys(SECTIONS) as Section[]).map((section) => ({
    section,
    name: SECTIONS[section].name,
    levels: SECTIONS[section].levels.map((level) => ({
      level,
      name: levelName(section, level),
    })),
  }));

  private readonly attempted = signal(false);
  /** Not shown until the first attempt to save. */
  protected readonly errors = computed(() => (this.attempted() ? this.check() : {}));
  protected readonly reading = new Submission();
  protected readonly submission = new Submission();

  async ngOnInit(): Promise<void> {
    const id = this.id();
    if (!id) return;
    await this.reading.run(async () => {
      const found = (await this.api.users()).find((u) => u.id === id);
      if (!found) return this.notFound.set(true);
      this.user.set(found);
      this.name.set(found.name);
      this.username.set(found.username);
      this.role.set(found.role);
      this.permissions.set(permissionsOf({ role: 'employee', permissions: found.permissions }));
    }, 'leer el usuario');
  }

  protected setLevel(section: Section, level: Level): void {
    this.permissions.update((p) => ({ ...p, [section]: level }));
  }

  /** The same level in every section, or the highest each one has. */
  protected setAll(level: 'none' | 'view' | 'edit'): void {
    this.permissions.set(
      Object.fromEntries(
        this.sections.map(({ section, levels }) => [
          section,
          levels.some((l) => l.level === level) ? level : levels.at(-1)!.level,
        ]),
      ) as Permissions,
    );
  }

  private check(): Partial<Record<Field, string>> {
    const errors: Partial<Record<Field, string>> = {};
    if (!this.name().trim()) errors.name = 'Escribe el nombre.';
    else if (this.name().trim().length > 60) errors.name = 'Debe tener hasta 60 caracteres.';
    if (!this.id() && !USERNAME.test(this.username().trim().toLowerCase())) {
      errors.username =
        'De 3 a 32 letras minúsculas, números, puntos, guiones o guiones bajos, sin espacios.';
    }
    const password = this.password();
    if (!this.id() || password) {
      if (password.length < MIN_PASSWORD) {
        errors.password = `Debe tener al menos ${MIN_PASSWORD} caracteres.`;
      } else if (this.repeat() !== password) {
        errors.repeat = 'No coincide con la contraseña.';
      }
    }
    return errors;
  }

  protected async save(): Promise<void> {
    this.attempted.set(true);
    const errors = this.check();
    const first = (['name', 'username', 'password', 'repeat'] as Field[]).find((f) => errors[f]);
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }
    const id = this.id();
    const saved = await this.submission.run(async () => {
      if (!id) {
        await this.api.createUser({
          name: this.name().trim(),
          username: this.username().trim().toLowerCase(),
          role: this.role(),
          password: this.password(),
          ...(this.role() === 'employee' && { permissions: this.permissions() }),
        });
        return;
      }
      const changes: UserChanges = { name: this.name().trim() };
      if (!this.isMe()) changes.role = this.role();
      if (changes.role === 'employee') changes.permissions = this.permissions();
      if (this.password()) changes.password = this.password();
      await this.api.updateUser(id, changes);
    });
    if (saved) await this.router.navigate(['/users']);
  }
}
