import { Component, computed, input } from '@angular/core';
import { Icon, IconName } from '../icon';
import { Order, ORDER_STATUSES, OrderStatus, orderStatus } from './order';

const ICONS: Record<OrderStatus, IconName> = {
  pending: 'pending',
  ready: 'current',
  partial: 'partial',
  delivered: 'deliver',
  canceled: 'cancel',
};

/** How an order is going, as an icon. */
@Component({
  selector: 'app-order-status',
  imports: [Icon],
  template: `
    <span
      class="badge"
      [class.info]="status() === 'pending' || status() === 'partial'"
      [class.success]="status() === 'ready'"
      [class.neutral]="status() === 'delivered'"
      role="img"
      [attr.data-tooltip]="name()"
      [attr.aria-label]="name()"
      ><app-icon [name]="icon()"
    /></span>
  `,
  styles: `
    .neutral {
      background: var(--background);
      color: var(--text-muted);
    }
  `,
})
export class OrderStatusBadge {
  readonly order = input.required<Order>();
  protected readonly status = computed(() => orderStatus(this.order()));
  protected readonly name = computed(() => ORDER_STATUSES[this.status()]);
  protected readonly icon = computed(() => ICONS[this.status()]);
}
