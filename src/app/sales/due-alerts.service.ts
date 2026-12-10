import { computed, inject, Injectable } from '@angular/core';
import { NotificationsService } from '../notifications/notifications.service';
import { Today } from '../today.service';
import { dueStatus } from './due';
import { SalesService } from './sales.service';

/** Warns about the sales that should have been paid by now. */
@Injectable({ providedIn: 'root' })
export class DueAlerts {
  private readonly notifications = inject(NotificationsService);
  private readonly sales = inject(SalesService).sales;
  private readonly today = inject(Today).day;

  private readonly statuses = computed(() => this.sales().map((s) => dueStatus(s, this.today())));
  private readonly overdue = computed(() => this.statuses().filter((s) => s === 'overdue').length);
  private readonly dueToday = computed(() => this.statuses().filter((s) => s === 'today').length);
  readonly count = computed(() => this.overdue() + this.dueToday());

  /** `2 ventas vencidas y 1 que vence hoy`; empty if there are none. */
  readonly text = computed(() => {
    const overdue = this.overdue();
    const today = this.dueToday();
    const parts = [
      overdue && `${overdue} ${overdue === 1 ? 'venta vencida' : 'ventas vencidas'}`,
      today &&
        (overdue
          ? `${today} que ${today === 1 ? 'vence' : 'vencen'} hoy`
          : `${today} ${today === 1 ? 'venta vence' : 'ventas vencen'} hoy`),
    ];
    return parts.filter(Boolean).join(' y ');
  });

  /** Shows the warning, if there is anything to warn about. */
  announce(): void {
    if (!this.count()) return;
    this.notifications.show(`Por cobrar: ${this.text()}. Revisa «Pendientes de pago».`);
  }
}
