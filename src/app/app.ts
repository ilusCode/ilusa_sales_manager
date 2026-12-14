import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Signal,
  signal,
  untracked,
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
import { Notifications } from './notifications/notifications';
import { watchTables } from './table-labels';
import { VERSION } from './version';

interface Section {
  path: string;
  name: string;
  icon: IconName;
  color: string;
  /** What is to be taken care of in it. */
  alerts?: { count: Signal<number>; text: Signal<string> };
}

@Component({
  imports: [Bell, Icon, Notifications, RouterLink, RouterLinkActive, RouterOutlet, Tooltip],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly router = inject(Router);
  private readonly store = inject(Store);
  private readonly migration = inject(Migration);
  private readonly cash = inject(CashService);
  private readonly clock = inject(Today);
  private readonly discounts = inject(DiscountsService);
  private readonly dueAlerts = inject(DueAlerts);
  private readonly orderAlerts = inject(OrderAlerts);

  protected readonly sections: Section[] = [
    { path: '/sales', name: 'Ventas', icon: 'cart', color: '#0a6cf5', alerts: this.dueAlerts },
    {
      path: '/orders',
      name: 'Pedidos',
      icon: 'deliver',
      color: '#6f2fe8',
      alerts: this.orderAlerts,
    },
    { path: '/inventory', name: 'Inventario', icon: 'inventory', color: '#00a3ad' },
    { path: '/customers', name: 'Clientes', icon: 'customers', color: '#f07818' },
    { path: '/discounts', name: 'Descuentos', icon: 'discount', color: '#f03030' },
    { path: '/cash', name: 'Caja', icon: 'cash', color: '#24a32b' },
    { path: '/reports', name: 'Reportes', icon: 'report', color: '#d18f00' },
    { path: '/history', name: 'Historial', icon: 'history', color: '#f5348c' },
    { path: '/backups', name: 'Respaldos', icon: 'backup', color: '#1f8fe0' },
  ];
  /** On the phone, at the bottom of the screen; the rest go behind «Más». */
  protected readonly tabs: Section[] = [
    { path: '/', name: 'Inicio', icon: 'home', color: '#00022c' },
    ...this.sections.slice(0, 3),
  ];
  protected readonly more = this.sections.slice(3);
  protected readonly version = VERSION;
  protected readonly status = signal<'loading' | 'ready' | 'offline'>('loading');
  protected readonly moreOpen = signal(false);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** Whether the current screen is one of those behind «Más». */
  protected readonly inMore = computed(() => this.more.some((s) => this.url().startsWith(s.path)));

  constructor() {
    this.open();
    // On the phone, each value of a table shows the name of its column (see table-labels.ts).
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => destroyRef.onDestroy(watchTables(host)));
    effect(() => {
      if (this.status() === 'ready' && this.discounts.missingCodes()) {
        // If it fails, it will be done the next time.
        untracked(() => this.discounts.assignCodes().catch(() => {}));
      }
    });
    // Every minute, since the orders may have a delivery time.
    effect(() => {
      if (this.status() === 'ready' && this.clock.now()) {
        untracked(() => this.orderAlerts.announce());
      }
    });
  }

  protected async open(): Promise<void> {
    this.status.set('loading');
    try {
      await this.store.load();
      await this.migration.run();
      this.cash.start();
      this.status.set('ready');
    } catch {
      this.status.set('offline');
    }
  }
}
