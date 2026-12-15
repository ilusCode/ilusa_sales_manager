import { Component, inject, LOCALE_ID } from '@angular/core';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { phoneText } from '../../customers/customer';
import { CustomersService } from '../../customers/customers.service';
import { Submission } from '../../data/submission';
import { Icon } from '../../icon';
import { Today } from '../../today.service';
import { deliveryText } from '../delivery';
import { Order } from '../order';
import { OrderAlerts } from '../order-alerts.service';
import { OrderMessageLink } from '../order-message-link';
import { OrdersService } from '../orders.service';
import { Can } from '../../users/access';

/** The customers to contact, since their order is delivered within 24 hours; hidden if none. */
@Component({
  selector: 'app-contact-list',
  imports: [Can, IconButton, Icon, OrderMessageLink, RouterLink],
  templateUrl: './contact-list.html',
  styleUrl: './contact-list.scss',
})
export class ContactList {
  private readonly service = inject(OrdersService);
  private readonly customers = inject(CustomersService);
  private readonly now = inject(Today).now;
  private readonly locale = inject(LOCALE_ID);
  protected readonly orders = inject(OrderAlerts).toContact;
  protected readonly submission = new Submission();
  protected readonly phoneText = phoneText;

  protected when(order: Order): string {
    return deliveryText(order, this.now(), this.locale);
  }

  protected phone(order: Order): string | undefined {
    return this.customers.get(order.customer.id)?.phone;
  }

  protected setContacted(order: Order): void {
    this.submission.run(() => this.service.setContacted(order.id, true));
  }
}
