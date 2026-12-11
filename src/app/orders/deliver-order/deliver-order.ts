import { ReservationsService } from '../reservations.service';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { Submission } from '../../data/submission';
import { SALE_PAYMENT_METHODS, SalePaymentMethod } from '../../sales/sale';
import { isOpen, Order, orderBalance } from '../order';
import { OrdersService } from '../orders.service';

/** Dialog to deliver an order, which turns it into a sale. Opened with `open(order)`. */
@Component({
  selector: 'app-deliver-order',
  imports: [IconButton, CurrencyPipe, DecimalPipe, RouterLink],
  templateUrl: './deliver-order.html',
  styleUrls: ['../../cash/dialog.scss', './deliver-order.scss'],
})
export class DeliverOrder {
  private readonly service = inject(OrdersService);
  private readonly reservations = inject(ReservationsService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  private readonly id = signal('');
  protected readonly order = computed(() => this.service.get(this.id()));
  protected readonly missing = computed(() => {
    const order = this.order();
    return order && isOpen(order) ? this.service.missing(order) : [];
  });
  /** The orders that would be left short, since what is put aside for them would be used. */
  protected readonly leftShort = computed(() => {
    const order = this.order();
    return order && isOpen(order) ? this.reservations.leftShort(order).map((o) => o.folio) : [];
  });
  protected readonly balance = computed(() => {
    const order = this.order();
    return order ? orderBalance(order) : 0;
  });

  protected readonly paymentMethods = Object.entries(SALE_PAYMENT_METHODS) as [
    SalePaymentMethod,
    string,
  ][];
  protected readonly paymentMethod = signal<SalePaymentMethod>('cash');
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;

  open(order: Order): void {
    this.id.set(order.id);
    this.paymentMethod.set('cash');
    this.error.set('');
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected async save(): Promise<void> {
    const action = () => this.service.deliver(this.id(), this.paymentMethod());
    if (await this.submission.run(action, 'entregar')) this.close();
  }
}
