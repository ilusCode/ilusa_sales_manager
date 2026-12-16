import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  OnInit,
  signal,
  Signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { CashService } from './cash/cash.service';
import { Store } from './data/store.service';
import { Migration } from './data/migration.service';
import { OrderAlerts } from './orders/order-alerts.service';
import { DueAlerts } from './sales/due-alerts.service';
import { Today } from './today.service';
import { DiscountsService } from './discounts/discounts.service';
import { Icon, IconName } from './icon';
import { Bell } from './notifications/bell/bell';
import { Tooltip } from './tooltip';
import { IconButton } from './ui/icon-button';
import { Notifications } from './notifications/notifications';
import { NotificationsService } from './notifications/notifications.service';
import { RELOAD } from './reload';
import { UpdateNotice } from './update-notice/update-notice';
import { watchTables } from './table-labels';
import { watchHeaderHeight } from './header-height';
import { VERSION } from './version';
import { Api, NotAllowed, SignedOut } from './data/api';
import { Login } from './login/login';
import { PasswordDialog } from './users/password-dialog';
import { Access } from './users/access';
import { Section as PermissionSection } from './users/permissions';
import { ROLES } from './users/user';

interface Section {
  /** Which permission shows it; «Inicio» and «Usuarios» have none. */
  section?: PermissionSection;
  path: string;
  name: string;
  icon: IconName;
  color: string;
  /** What is to be taken care of in it. */
  alerts?: { count: Signal<number>; text: Signal<string> };
}

@Component({
  imports: [
    Bell,
    Icon,
    IconButton,
    Login,
    Notifications,
    PasswordDialog,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    Tooltip,
    UpdateNotice,
  ],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App implements OnInit {
  private readonly router = inject(Router);
  private readonly store = inject(Store);
  private readonly migration = inject(Migration);
  private readonly cash = inject(CashService);
  private readonly clock = inject(Today);
  private readonly discounts = inject(DiscountsService);
  private readonly dueAlerts = inject(DueAlerts);
  private readonly orderAlerts = inject(OrderAlerts);
  private readonly api = inject(Api);
  private readonly access = inject(Access);
  private readonly notifications = inject(NotificationsService);
  private readonly reload = inject(RELOAD);
  private readonly passwordDialog = viewChild.required(PasswordDialog);
  /** The menu bar, only there once someone is signed in. */
  private readonly header = viewChild<ElementRef<HTMLElement>>('header');

  /** Who is signed in: `undefined` while it is checked, `null` when no one is. */
  protected readonly user = this.api.user;
  protected readonly roleName = computed(() => {
    const role = this.user()?.role;
    return role ? ROLES[role] : '';
  });
  private readonly allSections: Section[] = [
    {
      section: 'sales',
      path: '/sales',
      name: 'Ventas',
      icon: 'cart',
      color: '#0a6cf5',
      alerts: this.dueAlerts,
    },
    {
      section: 'orders',
      path: '/orders',
      name: 'Pedidos',
      icon: 'deliver',
      color: '#6f2fe8',
      alerts: this.orderAlerts,
    },
    {
      section: 'inventory',
      path: '/inventory',
      name: 'Inventario',
      icon: 'inventory',
      color: '#00a3ad',
    },
    {
      section: 'customers',
      path: '/customers',
      name: 'Clientes',
      icon: 'customers',
      color: '#f07818',
    },
    {
      section: 'discounts',
      path: '/discounts',
      name: 'Descuentos',
      icon: 'discount',
      color: '#f03030',
    },
    { section: 'cash', path: '/cash', name: 'Caja', icon: 'cash', color: '#24a32b' },
    { section: 'reports', path: '/reports', name: 'Reportes', icon: 'report', color: '#d18f00' },
    { section: 'history', path: '/history', name: 'Historial', icon: 'history', color: '#f5348c' },
    { section: 'backups', path: '/backups', name: 'Respaldos', icon: 'backup', color: '#1f8fe0' },
  ];
  private readonly usersSection: Section = {
    path: '/users',
    name: 'Usuarios',
    icon: 'user',
    color: '#4b5ad8',
  };
  /** Those the person may see; «Usuarios» only for administrators. */
  protected readonly sections = computed(() => {
    const allowed = this.allSections.filter(
      (s) => !s.section || this.access.can(s.section, 'view'),
    );
    return this.user()?.role === 'admin' ? [...allowed, this.usersSection] : allowed;
  });
  /** On the phone, at the bottom of the screen; the rest go behind «Más». */
  protected readonly tabs = computed<Section[]>(() => [
    { path: '/', name: 'Inicio', icon: 'home', color: '#00022c' },
    ...this.sections().slice(0, 3),
  ]);
  protected readonly more = computed(() => this.sections().slice(3));
  protected readonly version = VERSION;
  protected readonly status = signal<'loading' | 'ready' | 'offline'>('loading');
  protected readonly moreOpen = signal(false);
  protected readonly refreshing = signal(false);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** Whether the current screen is one of those behind «Más». */
  protected readonly inMore = computed(() =>
    this.more().some((s) => this.url().startsWith(s.path)),
  );

  constructor() {
    // On the phone, each value of a table shows the name of its column (see table-labels.ts).
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => destroyRef.onDestroy(watchTables(host)));
    // On coming back to the app, or when the connection does, the data may have changed.
    const resume = () => this.resume();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
    destroyRef.onDestroy(() => {
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
    });
    // The menu bar stays on top; what also sticks to the top goes below it.
    effect((onCleanup) => {
      const header = this.header()?.nativeElement;
      if (header) onCleanup(watchHeaderHeight(header));
    });
    effect(() => {
      // Only who may change the discounts gives them their codes.
      if (
        this.status() === 'ready' &&
        this.access.can('discounts') &&
        this.discounts.missingCodes()
      ) {
        // If it fails, it will be done the next time.
        untracked(() => void this.discounts.assignCodes().catch(() => {}));
      }
    });
    // Every minute, since the orders may have a delivery time.
    effect(() => {
      if (this.status() === 'ready' && this.clock.now()) {
        untracked(() => this.orderAlerts.announce());
      }
    });
  }

  ngOnInit(): void {
    void this.open();
  }

  protected async open(): Promise<void> {
    this.status.set('loading');
    try {
      // Without a session, the sign-in screen is shown instead; it calls this again.
      if (!(await this.api.session())) return;
      await this.store.load();
      // What the browser had is moved only by who may save all of it; it waits for them.
      await this.migration.run().catch((error) => {
        if (!(error instanceof NotAllowed)) throw error;
      });
      this.cash.start();
      this.status.set('ready');
    } catch {
      if (this.user() !== null) this.status.set('offline');
    }
  }

  /** Brings what is shown up to date, without losing what is being written. */
  private resume(): void {
    if (document.visibilityState !== 'visible') return;
    this.clock.refresh();
    if (this.status() === 'offline') void this.open();
    else if (this.status() === 'ready') this.api.reconnect();
  }

  /** Opens the app again, only if the service answers: without it, the page would be left blank. */
  protected async refresh(): Promise<void> {
    this.refreshing.set(true);
    try {
      await this.api.version();
      this.reload();
    } catch (error) {
      this.refreshing.set(false);
      // If the session ended, the sign-in screen is already shown.
      if (error instanceof SignedOut) return;
      this.notifications.flash('No se pudo actualizar: no hay conexión con el servicio.');
    }
  }

  protected changePassword(): void {
    this.moreOpen.set(false);
    this.passwordDialog().open();
  }

  protected async logout(): Promise<void> {
    this.moreOpen.set(false);
    // If it fails, the session stays; nothing is lost.
    await this.api.logout().catch(() => {});
    await this.router.navigateByUrl('/');
  }
}
