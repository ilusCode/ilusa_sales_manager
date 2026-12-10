import { Component, computed, inject, input } from '@angular/core';
import { Icon } from '../icon';
import { Today } from '../today.service';
import { deliveryStatus, deliveryText } from './delivery';
import { Order } from './order';

/** Warns that an order's delivery date has passed or is close; shows nothing otherwise. */
@Component({
  selector: 'app-delivery-badge',
  imports: [Icon],
  template: `
    @if (visible()) {
      <span
        class="badge"
        [class.danger]="status() === 'overdue'"
        [class.info]="status() === 'soon'"
        role="img"
        [attr.data-tooltip]="text()"
        [attr.aria-label]="text()"
        ><app-icon [name]="status() === 'overdue' ? 'expired' : 'scheduled'"
      /></span>
    }
  `,
})
export class DeliveryBadge {
  private readonly today = inject(Today).day;

  readonly order = input.required<Order>();
  protected readonly status = computed(() => deliveryStatus(this.order(), this.today()));
  protected readonly visible = computed(() => {
    const status = this.status();
    return status !== undefined && status !== 'later';
  });
  protected readonly text = computed(() =>
    deliveryText(this.order().deliveryDate ?? '', this.today()),
  );
}
