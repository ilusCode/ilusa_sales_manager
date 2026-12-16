import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { Submission } from '../../data/submission';
import { Icon } from '../../icon';
import { Dialog } from '../../ui/dialog';
import { amountLeftDeposited, Order } from '../order';
import { OrdersService } from '../orders.service';

/**
 * Dialog to confirm that an order is canceled and whether its deposits are given back. Opened with
 * `open(order)`.
 */
@Component({
  selector: 'app-cancel-order',
  imports: [CurrencyPipe, Dialog, Icon],
  templateUrl: './cancel-order.html',
  styleUrl: './cancel-order.scss',
})
export class CancelOrder {
  private readonly service = inject(OrdersService);
  private readonly dialog = viewChild.required<Dialog>('dialog');

  private readonly id = signal('');
  protected readonly order = computed(() => this.service.get(this.id()));
  /** Whether the deposits are given back when it is canceled. */
  protected readonly refund = signal(true);
  protected readonly amountLeftDeposited = amountLeftDeposited;
  protected readonly submission = new Submission();

  open(order: Order): void {
    this.id.set(order.id);
    this.refund.set(true);
    this.submission.error.set('');
    this.dialog().open();
  }

  protected close(): void {
    this.dialog().close();
  }

  protected async cancel(): Promise<void> {
    const action = () => this.service.cancel(this.id(), this.refund());
    if (await this.submission.run(action, 'cancelar')) this.close();
  }
}
