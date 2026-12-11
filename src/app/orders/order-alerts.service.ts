import { computed, inject, Injectable, LOCALE_ID } from '@angular/core';
import { Alert } from '../notifications/alert';
import { NotificationsService } from '../notifications/notifications.service';
import { Today } from '../today.service';
import { atTime, byDeliveryDate, deliveryStatus, needsReminder } from './delivery';
import { Order } from './order';
import { OrdersService } from './orders.service';

/** Warns about the orders to deliver by now, and about the customers to contact before that. */
@Injectable({ providedIn: 'root' })
export class OrderAlerts {
  private readonly notifications = inject(NotificationsService);
  private readonly orders = inject(OrdersService).orders;
  private readonly now = inject(Today).now;
  private readonly locale = inject(LOCALE_ID);
  /** What was already warned about, so it is not repeated until the next day. */
  private announced: ReadonlySet<string> | undefined;

  private readonly overdue = computed(() => this.withStatus('overdue'));
  private readonly dueToday = computed(() => this.withStatus('today'));
  /** The ones delivered within 24 hours whose customer has not been contacted yet. */
  readonly toContact = computed(() =>
    this.orders()
      .filter((o) => needsReminder(o, this.now()))
      .sort(byDeliveryDate),
  );
  /** Each order counts once. */
  readonly count = computed(
    () => new Set([...this.overdue(), ...this.dueToday(), ...this.toContact()]).size,
  );

  /** `2 pedidos atrasados, 1 para hoy y 1 cliente por contactar`; empty if there are none. */
  readonly text = computed(() => {
    const contact = this.toContact().length;
    return joined([
      ...this.toDeliver(),
      ...(contact ? [`${contact} ${contact === 1 ? 'cliente' : 'clientes'} por contactar`] : []),
    ]);
  });

  private readonly toDeliver = computed(() => {
    const overdue = this.overdue().length;
    const today = this.dueToday().length;
    return [
      ...(overdue ? [`${overdue} ${overdue === 1 ? 'pedido atrasado' : 'pedidos atrasados'}`] : []),
      ...(today ? [`${today} ${overdue ? '' : today === 1 ? 'pedido ' : 'pedidos '}para hoy`] : []),
    ];
  });

  readonly alerts = computed((): Alert[] => {
    const deliver = joined(this.toDeliver());
    const contact = joined(this.toContact().map((o) => this.contactText(o)));
    const link = '/orders';
    return [
      ...(deliver
        ? [{ icon: 'deliver', title: 'Por entregar', text: deliver, link } as const]
        : []),
      ...(contact
        ? [{ icon: 'reminder', title: 'Clientes por contactar', text: contact, link } as const]
        : []),
    ];
  });

  /** Says what is new to warn about; nothing the first time, when all of it is in the bell. */
  announce(): void {
    const today = this.now().slice(0, 10);
    const keys = (type: string, orders: Order[]) => orders.map((o) => `${today} ${type} ${o.id}`);
    const deliveries = [...keys('overdue', this.overdue()), ...keys('today', this.dueToday())];
    const contacts = keys('contact', this.toContact());
    const before = this.announced;
    this.announced = new Set([...deliveries, ...contacts]);
    if (!before) return;
    const isNew = (key: string) => !before.has(key);
    const news = [
      ...(deliveries.some(isNew) ? ['pedidos por entregar'] : []),
      ...(contacts.some(isNew) ? ['clientes por contactar'] : []),
    ];
    if (news.length) this.notifications.flash(`Tienes ${joined(news)}. Revisa la campana.`);
  }

  private contactText({ customer, deliveryDate, deliveryTime }: Order): string {
    const day = deliveryDate === this.now().slice(0, 10) ? 'hoy' : 'mañana';
    const time = deliveryTime ? ` ${atTime(deliveryTime, this.locale)}` : '';
    return `${customer.name} (${day}${time})`;
  }

  private withStatus(status: 'overdue' | 'today'): Order[] {
    return this.orders().filter((o) => deliveryStatus(o, this.now()) === status);
  }
}

function joined(parts: string[]): string {
  return new Intl.ListFormat('es').format(parts);
}
