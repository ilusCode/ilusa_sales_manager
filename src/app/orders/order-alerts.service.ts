import { computed, inject, Injectable, LOCALE_ID } from '@angular/core';
import { Alert } from '../notifications/alert';
import { NotificationsService } from '../notifications/notifications.service';
import { Today } from '../today.service';
import { remindersSince, unanswered } from './contact';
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
  /**
   * The ones delivered within 24 hours whose customer has not been contacted yet, even if there is
   * nothing to do until the next reminder.
   */
  readonly notContacted = computed(() =>
    this.orders()
      .filter((o) => needsReminder(o, this.now()))
      .sort(byDeliveryDate),
  );
  /** Those to contact now: who did not answer is left out until the next reminder. */
  readonly toContact = computed(() => this.notContacted().filter((o) => this.reminders(o) !== 0));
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
    const isRetry = (order: Order) => this.reminders(order) !== undefined;
    const contacts = keys(
      'contact',
      this.toContact().filter((o) => !isRetry(o)),
    );
    // Each reminder is new, so it is announced again every time.
    const retries = this.toContact()
      .filter(isRetry)
      .map((order) => ({
        order,
        key: `retry ${order.id} ${unanswered(order)?.date} ${this.reminders(order)}`,
      }));
    const before = this.announced;
    this.announced = new Set([...deliveries, ...contacts, ...retries.map((r) => r.key)]);
    if (!before) return;
    const isNew = (key: string) => !before.has(key);
    const news = [
      ...(deliveries.some(isNew) ? ['pedidos por entregar'] : []),
      ...(contacts.some(isNew) ? ['clientes por contactar'] : []),
    ];
    if (news.length) this.notifications.flash(`Tienes ${joined(news)}. Revisa la campana.`);
    const again = retries.filter((r) => isNew(r.key)).map(({ order }) => order);
    // Kept among the recent ones, in case no one is looking.
    if (again.length) {
      const who = joined(again.map((o) => `${o.customer.name} (${o.folio})`));
      this.notifications.show(`Vuelve a contactar a ${who}.`);
    }
  }

  private contactText(order: Order): string {
    const { customer, deliveryDate, deliveryTime } = order;
    const day = deliveryDate === this.now().slice(0, 10) ? 'hoy' : 'mañana';
    const time = deliveryTime ? ` ${atTime(deliveryTime, this.locale)}` : '';
    return `${customer.name} (${day}${time}${unanswered(order) ? ', no contestó' : ''})`;
  }

  /** How many reminders since they did not answer; `undefined` if that did not happen. */
  private reminders(order: Order): number | undefined {
    const attempt = unanswered(order);
    return attempt && remindersSince(attempt, this.now());
  }

  private withStatus(status: 'overdue' | 'today'): Order[] {
    return this.orders().filter((o) => deliveryStatus(o, this.now()) === status);
  }
}

function joined(parts: string[]): string {
  return new Intl.ListFormat('es').format(parts);
}
