import { Component, computed, inject, LOCALE_ID, signal, viewChild } from '@angular/core';
import { Submission } from '../../data/submission';
import { Today } from '../../today.service';
import { Dialog } from '../../ui/dialog';
import {
  CONTACT_RESULTS,
  ContactResult,
  DEFAULT_INTERVAL,
  momentText,
  nextReminder,
  REMINDER_INTERVALS,
  unanswered,
} from '../contact';
import { Order } from '../order';
import { OrdersService } from '../orders.service';

/**
 * Dialog to write down how contacting the customer of an order went, with a note, and when to be
 * reminded again if they did not answer. Opened with `open(order, result)`.
 */
@Component({
  selector: 'app-record-contact',
  imports: [Dialog],
  templateUrl: './record-contact.html',
  styleUrl: './record-contact.scss',
})
export class RecordContact {
  private readonly service = inject(OrdersService);
  private readonly clock = inject(Today);
  private readonly locale = inject(LOCALE_ID);
  private readonly dialog = viewChild.required<Dialog>('dialog');

  private readonly id = signal('');
  protected readonly order = computed(() => this.service.get(this.id()));
  protected readonly results = Object.entries(CONTACT_RESULTS) as [ContactResult, string][];
  protected readonly intervals = REMINDER_INTERVALS;
  protected readonly result = signal<ContactResult>('contacted');
  protected readonly note = signal('');
  protected readonly remindEvery = signal(DEFAULT_INTERVAL);

  private readonly firstReminder = computed(() =>
    nextReminder(
      {
        date: new Date(this.clock.now()).toISOString(),
        result: 'noAnswer',
        remindEvery: this.remindEvery(),
      },
      this.clock.now(),
    ),
  );
  protected readonly reminderText = computed(() =>
    momentText(this.firstReminder(), this.clock.now(), this.locale),
  );
  /** Reminders end at the delivery, so there would be none. */
  protected readonly tooLate = computed(() => {
    const { deliveryDate, deliveryTime = '23:59' } = this.order() ?? {};
    return !!deliveryDate && this.firstReminder() > `${deliveryDate}T${deliveryTime}`;
  });

  protected readonly submission = new Submission();

  open(order: Order, result: ContactResult): void {
    this.id.set(order.id);
    this.result.set(result);
    this.note.set('');
    // The same as the last time, if there was one.
    this.remindEvery.set(unanswered(order)?.remindEvery ?? DEFAULT_INTERVAL);
    this.clock.refresh();
    this.submission.error.set('');
    this.dialog().open();
  }

  protected close(): void {
    this.dialog().close();
  }

  protected async save(): Promise<void> {
    const action = () =>
      this.service.recordContact(this.id(), {
        result: this.result(),
        note: this.note(),
        remindEvery: this.remindEvery(),
      });
    if (await this.submission.run(action)) this.close();
  }
}
