import { Component, computed, inject, input, LOCALE_ID } from '@angular/core';
import { CustomersService } from '../customers/customers.service';
import { Icon } from '../icon';
import { Today } from '../today.service';
import { reminderText, whatsAppUrl } from './reminder';
import { Sale } from './sale';

/** To collect a customer's sales through WhatsApp; hidden if there is no phone to write to. */
@Component({
  selector: 'app-reminder-link',
  imports: [Icon],
  template: `
    @if (url(); as u) {
      <a
        class="icon-button success"
        [class.bordered]="bordered()"
        [href]="u"
        target="_blank"
        rel="noopener noreferrer"
        data-tooltip="Cobrar por WhatsApp"
        [attr.aria-label]="'Cobrar por WhatsApp a ' + sales()[0].customer?.name"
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
export class ReminderLink {
  private readonly customers = inject(CustomersService);
  private readonly locale = inject(LOCALE_ID);
  private readonly today = inject(Today).day;

  /** All from the same customer. */
  readonly sales = input.required<Sale[]>();
  readonly bordered = input(false);

  protected readonly url = computed(() => {
    const sales = this.sales();
    const id = sales[0]?.customer?.id;
    const phone = id && this.customers.get(id)?.phone;
    return phone && whatsAppUrl(phone, reminderText(sales, this.locale, this.today()));
  });
}
