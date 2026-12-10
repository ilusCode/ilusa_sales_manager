import { Component, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CashService } from './cash/cash.service';
import { Store } from './data/store.service';
import { Migration } from './data/migration.service';
import { OrderAlerts } from './orders/order-alerts.service';
import { DueAlerts } from './sales/due-alerts.service';
import { Today } from './today.service';
import { Tooltip } from './tooltip';
import { Notifications } from './notifications/notifications';

@Component({
  imports: [Notifications, RouterLink, RouterLinkActive, RouterOutlet, Tooltip],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly store = inject(Store);
  private readonly migration = inject(Migration);
  private readonly cash = inject(CashService);
  private readonly clock = inject(Today);
  protected readonly dueAlerts = inject(DueAlerts);
  protected readonly orderAlerts = inject(OrderAlerts);
  protected readonly status = signal<'loading' | 'ready' | 'offline'>('loading');

  constructor() {
    this.open();
    // When the app is opened and every time the day changes.
    effect(() => {
      if (this.status() === 'ready' && this.clock.day()) {
        untracked(() => this.dueAlerts.announce());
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
