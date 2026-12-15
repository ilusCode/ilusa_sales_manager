import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../data/api';
import { Submission } from '../../data/submission';
import { Icon } from '../../icon';
import { RowLink } from '../../row-link';
import { EmptyState } from '../../ui/empty-state';
import { IconButton } from '../../ui/icon-button';
import { ROLES, User } from '../user';

/** The people who can sign in, for the administrators. */
@Component({
  selector: 'app-user-list',
  imports: [EmptyState, Icon, IconButton, RouterLink, RowLink],
  templateUrl: './list.html',
  styleUrl: './list.scss',
})
export class UserList implements OnInit {
  private readonly api = inject(Api);

  /** `undefined` until they are read. */
  protected readonly users = signal<User[] | undefined>(undefined);
  protected readonly sorted = computed(() =>
    [...(this.users() ?? [])].sort(
      (a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'es'),
    ),
  );
  protected readonly me = computed(() => this.api.user()?.id);
  protected readonly roles = ROLES;
  protected readonly reading = new Submission();
  protected readonly toggling = new Submission();

  ngOnInit(): void {
    void this.read();
  }

  protected read(): Promise<boolean> {
    return this.reading.run(
      async () => this.users.set(await this.api.users()),
      'leer los usuarios',
    );
  }

  protected setActive(user: User): void {
    void this.toggling.run(async () => {
      const changed = await this.api.updateUser(user.id, { active: !user.active });
      this.users.update((list) => list?.map((u) => (u.id === changed.id ? changed : u)));
    });
  }
}
