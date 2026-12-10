import { computed, inject, Injectable } from '@angular/core';
import { NotificationsService } from '../notifications/notifications.service';
import { Today } from '../today.service';
import { deliveryStatus } from './delivery';
import { OrdersService } from './orders.service';

/** Warns about the orders that should be delivered by now. */
@Injectable({ providedIn: 'root' })
export class OrderAlerts {
  private readonly notifications = inject(NotificationsService);
  private readonly orders = inject(OrdersService).orders;
  private readonly today = inject(Today).day;

  private readonly statuses = computed(() =>
    this.orders().map((o) => deliveryStatus(o, this.today())),
  );
  private readonly overdue = computed(() => this.statuses().filter((s) => s === 'overdue').length);
  private readonly dueToday = computed(() => this.statuses().filter((s) => s === 'today').length);
  readonly count = computed(() => this.overdue() + this.dueToday());

  /** `2 pedidos atrasados y 1 para hoy`; empty if there are none. */
  readonly text = computed(() => {
    const overdue = this.overdue();
    const today = this.dueToday();
    const parts = [
      overdue && `${overdue} ${overdue === 1 ? 'pedido atrasado' : 'pedidos atrasados'}`,
      today && `${today} ${overdue ? '' : today === 1 ? 'pedido ' : 'pedidos '}para hoy`,
    ];
    return parts.filter(Boolean).join(' y ');
  });

  /** Shows the warning, if there is anything to warn about. */
  announce(): void {
    if (!this.count()) return;
    this.notifications.show(`Por entregar: ${this.text()}. Revisa «Pedidos».`);
  }
}
