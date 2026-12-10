import { Component, computed, inject, input, LOCALE_ID } from '@angular/core';
import { CustomersService } from '../customers/customers.service';
import { Icon } from '../icon';
import { whatsAppUrl } from '../sales/reminder';
import { isOpen, Order } from './order';
import { orderMessage } from './order-message';

/** To write to an order's customer through WhatsApp; hidden if there is no phone to write to. */
@Component({
  selector: 'app-order-message-link',
  imports: [Icon],
  template: `
    @if (url(); as u) {
      <a
        class="icon-button success"
        [class.bordered]="bordered()"
        [href]="u"
        target="_blank"
        rel="noopener noreferrer"
        [attr.data-tooltip]="text()"
        [attr.aria-label]="text() + ' a ' + order().customer.name"
        ><app-icon name="whatsapp"
      /></a>
    }
  `,
  styles: `
    :host {
      display: contents;
    }
  `,
})
export class OrderMessageLink {
  private readonly customers = inject(CustomersService);
  private readonly locale = inject(LOCALE_ID);

  readonly order = input.required<Order>();
  readonly bordered = input(false);

  protected readonly text = computed(() =>
    this.order().readyAt ? 'Avisar por WhatsApp que está listo' : 'Confirmar por WhatsApp',
  );
  protected readonly url = computed(() => {
    const order = this.order();
    const phone = this.customers.get(order.customer.id)?.phone;
    return phone && isOpen(order) && whatsAppUrl(phone, orderMessage(order, this.locale));
  });
}
