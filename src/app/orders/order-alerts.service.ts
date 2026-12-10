import { computed, inject, Injectable, LOCALE_ID } from '@angular/core';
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
  private announced: ReadonlySet<string> = new Set();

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

  /** Shows the warnings, if there is anything new to warn about. */
  announce(): void {
    const today = this.now().slice(0, 10);
    const keys = (type: string, orders: Order[]) => orders.map((o) => `${today} ${type} ${o.id}`);
    const deliveries = [...keys('overdue', this.overdue()), ...keys('today', this.dueToday())];
    const contacts = keys('contact', this.toContact());
    const isNew = (key: string) => !this.announced.has(key);
    if (deliveries.some(isNew)) this.announceDeliveries();
    if (contacts.some(isNew)) this.announceContacts(today);
    this.announced = new Set([...deliveries, ...contacts]);
  }

  private announceDeliveries(): void {
    this.notifications.show(`Por entregar: ${joined(this.toDeliver())}. Revisa «Pedidos».`);
  }

  private announceContacts(today: string): void {
    const names = this.toContact().map(({ customer, deliveryDate, deliveryTime }) => {
      const day = deliveryDate === today ? 'hoy' : 'mañana';
      const time = deliveryTime ? ` ${atTime(deliveryTime, this.locale)}` : '';
      return `${customer.name} (${day}${time})`;
    });
    const more = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} más`] : names;
    this.notifications.show(
      `Contacta a ${joined(more)} para recordarle${names.length === 1 ? '' : 's'} su entrega. ` +
        'Revisa «Pedidos».',
    );
  }

  private withStatus(status: 'overdue' | 'today'): Order[] {
    return this.orders().filter((o) => deliveryStatus(o, this.now()) === status);
  }
}

function joined(parts: string[]): string {
  return new Intl.ListFormat('es').format(parts);
}
