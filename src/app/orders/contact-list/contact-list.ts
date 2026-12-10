import { Component, inject } from '@angular/core';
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

/** The customers to contact, since their order is delivered within 24 hours; hidden if none. */
@Component({
  selector: 'app-contact-list',
  imports: [Icon, OrderMessageLink, RouterLink],
  templateUrl: './contact-list.html',
  styleUrl: './contact-list.scss',
})
export class ContactList {
  private readonly service = inject(OrdersService);
  private readonly customers = inject(CustomersService);
  private readonly today = inject(Today).day;
  protected readonly orders = inject(OrderAlerts).toContact;
  protected readonly submission = new Submission();
  protected readonly phoneText = phoneText;

  protected when(order: Order): string {
    return deliveryText(order.deliveryDate ?? '', this.today());
  }

  protected phone(order: Order): string | undefined {
    return this.customers.get(order.customer.id)?.phone;
  }

  protected setContacted(order: Order): void {
    this.submission.run(() => this.service.setContacted(order.id, true));
  }
}
