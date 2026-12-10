import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { CashService } from './cash/cash.service';
import { Store } from './data/store.service';
import { Migration } from './data/migration.service';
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
  protected readonly status = signal<'loading' | 'ready' | 'offline'>('loading');

  constructor() {
    this.open();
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
