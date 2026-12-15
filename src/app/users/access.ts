import {
  computed,
  Directive,
  effect,
  inject,
  Injectable,
  input,
  TemplateRef,
  ViewContainerRef,
} from '@angular/core';
import { Router } from '@angular/router';
import { Api } from '../data/api';
import { can, Level, permissionsOf, Section } from './permissions';

/** What the person signed in may do, to show only that. The service checks it again. */
@Injectable({ providedIn: 'root' })
export class Access {
  private readonly api = inject(Api);
  readonly permissions = computed(() => permissionsOf(this.api.user()));

  /** Whether they may reach `level` in `section`; `edit` by default. */
  can(section: Section, level: Level = 'edit'): boolean {
    return can(this.permissions(), section, level);
  }
}

/**
 * For a route: only who may reach `level` in `section`; anyone else goes to the home page. On
 * opening the app at that address it waits to know who is signed in.
 */
export function allowed(section: Section, level: Level = 'view') {
  return async () => {
    const api = inject(Api);
    const home = inject(Router).parseUrl('/');
    const user = api.user() === undefined ? await api.session().catch(() => null) : api.user();
    return can(permissionsOf(user), section, level) || home;
  };
}

/**
 * Shows what it is on only to who may reach a level in a section; `edit` by default:
 * `<button *appCan="'sales'">` or `<a *appCan="'backups'; level: 'view'">`.
 */
@Directive({ selector: '[appCan]' })
export class Can {
  readonly appCan = input.required<Section>();
  readonly appCanLevel = input<Level>('edit');

  constructor() {
    const access = inject(Access);
    const template = inject(TemplateRef);
    const container = inject(ViewContainerRef);
    let shown = false;
    effect(() => {
      const show = access.can(this.appCan(), this.appCanLevel());
      if (show === shown) return;
      shown = show;
      if (show) container.createEmbeddedView(template);
      else container.clear();
    });
  }
}
