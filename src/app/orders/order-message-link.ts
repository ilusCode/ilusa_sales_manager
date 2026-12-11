import { Component, computed, inject, input, LOCALE_ID } from '@angular/core';
import { IconButton } from '../ui/icon-button';
import { CustomersService } from '../customers/customers.service';
import { whatsAppUrl } from '../sales/reminder';
import { Today } from '../today.service';
import { needsReminder } from './delivery';
import { isOpen, Order } from './order';
import { deliveryReminder, orderMessage } from './order-message';

/** To write to an order's customer through WhatsApp; hidden if there is no phone to write to. */
@Component({
  selector: 'app-order-message-link',
  imports: [IconButton],
  template: `
    @if (url(); as u) {
      <a
        appIconButton
        icon="whatsapp"
        [tooltip]="text()"
        [label]="text() + ' a ' + order().customer.name"
        class="success"
        [class.bordered]="bordered()"
        [href]="u"
        target="_blank"
        rel="noopener noreferrer"
      ></a>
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

  private readonly now = inject(Today).now;

  readonly order = input.required<Order>();
  readonly bordered = input(false);

  private readonly reminds = computed(() => needsReminder(this.order(), this.now()));
  protected readonly text = computed(() =>
    this.reminds()
      ? 'Recordar la entrega por WhatsApp'
      : this.order().readyAt
        ? 'Avisar por WhatsApp que está listo'
        : 'Confirmar por WhatsApp',
  );
  protected readonly url = computed(() => {
    const order = this.order();
    const phone = this.customers.get(order.customer.id)?.phone;
    if (!phone || !isOpen(order)) return undefined;
    const text = this.reminds()
      ? deliveryReminder(order, this.locale, this.now())
      : orderMessage(order, this.locale);
    return whatsAppUrl(phone, text);
  });
}
