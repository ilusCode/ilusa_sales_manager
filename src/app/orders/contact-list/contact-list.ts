import { Component, inject, LOCALE_ID } from '@angular/core';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { phoneText } from '../../customers/customer';
import { CustomersService } from '../../customers/customers.service';
import { Icon } from '../../icon';
import { Today } from '../../today.service';
import { momentText, nextReminder, unanswered } from '../contact';
import { deliveryText } from '../delivery';
import { Order } from '../order';
import { OrderAlerts } from '../order-alerts.service';
import { OrderMessageLink } from '../order-message-link';
import { RecordContact } from '../record-contact/record-contact';
import { Can } from '../../users/access';

/** The customers to contact, since their order is delivered within 24 hours; hidden if none. */
@Component({
  selector: 'app-contact-list',
  imports: [Can, IconButton, Icon, OrderMessageLink, RecordContact, RouterLink],
  templateUrl: './contact-list.html',
  styleUrl: './contact-list.scss',
})
export class ContactList {
  private readonly customers = inject(CustomersService);
  private readonly now = inject(Today).now;
  private readonly locale = inject(LOCALE_ID);
  protected readonly orders = inject(OrderAlerts).notContacted;
  protected readonly phoneText = phoneText;

  protected when(order: Order): string {
    return deliveryText(order, this.now(), this.locale);
  }

  protected phone(order: Order): string | undefined {
    return this.customers.get(order.customer.id)?.phone;
  }

  /** The last attempt, if they did not answer, and when the next reminder is. */
  protected attempt(order: Order): { date: string; next: string; note?: string } | undefined {
    const attempt = unanswered(order);
    if (!attempt) return undefined;
    const text = (date: string) => momentText(date, this.now(), this.locale);
    const { date, note } = attempt;
    return { date: text(date), next: text(nextReminder(attempt, this.now())), note };
  }
}
