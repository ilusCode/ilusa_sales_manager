import { computed, inject, Injectable } from '@angular/core';
import { NotificationsService } from '../notifications/notifications.service';
import { Today } from '../today.service';
import { byDeliveryDate, deliveryStatus, needsReminder } from './delivery';
import { Order } from './order';
import { OrdersService } from './orders.service';

/** Warns about the orders to deliver by now, and about the customers to contact before that. */
@Injectable({ providedIn: 'root' })
export class OrderAlerts {
  private readonly notifications = inject(NotificationsService);
  private readonly orders = inject(OrdersService).orders;
  private readonly today = inject(Today).day;

  private readonly overdue = computed(() => this.withStatus('overdue'));
  private readonly dueToday = computed(() => this.withStatus('today'));
  /** The ones delivered within 24 hours whose customer has not been contacted yet. */
  readonly toContact = computed(() =>
    this.orders()
      .filter((o) => needsReminder(o, this.today()))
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

  /** Shows the warnings, if there is anything to warn about. */
  announce(): void {
    const toDeliver = this.toDeliver();
    if (toDeliver.length) {
      this.notifications.show(`Por entregar: ${joined(toDeliver)}. Revisa «Pedidos».`);
    }
    const orders = this.toContact();
    if (!orders.length) return;
    const names = orders.map(
      ({ customer, deliveryDate }) =>
        `${customer.name} (${deliveryDate === this.today() ? 'hoy' : 'mañana'})`,
    );
    const more = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} más`] : names;
    this.notifications.show(
      `Contacta a ${joined(more)} para recordarle${names.length === 1 ? '' : 's'} su entrega. ` +
        'Revisa «Pedidos».',
    );
  }

  private withStatus(status: 'overdue' | 'today'): Order[] {
    return this.orders().filter((o) => deliveryStatus(o, this.today()) === status);
  }
}

function joined(parts: string[]): string {
  return new Intl.ListFormat('es').format(parts);
}
