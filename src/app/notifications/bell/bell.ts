import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { Icon } from '../../icon';
import { OrderAlerts } from '../../orders/order-alerts.service';
import { DueAlerts } from '../../sales/due-alerts.service';
import { NotificationsService } from '../notifications.service';

/** Button that opens what is to be taken care of and the recent notifications. */
@Component({
  selector: 'app-bell',
  imports: [IconButton, DatePipe, Icon, RouterLink],
  templateUrl: './bell.html',
  styleUrl: './bell.scss',
})
export class Bell {
  private readonly dueAlerts = inject(DueAlerts);
  private readonly orderAlerts = inject(OrderAlerts);
  protected readonly notifications = inject(NotificationsService);

  protected readonly alerts = computed(() => [
    ...this.orderAlerts.alerts(),
    ...this.dueAlerts.alerts(),
  ]);
  protected readonly count = computed(() => this.orderAlerts.count() + this.dueAlerts.count());
  protected readonly label = computed(() => {
    const count = this.count();
    return count ? `Avisos: ${count} ${count === 1 ? 'pendiente' : 'pendientes'}` : 'Avisos';
  });
}
