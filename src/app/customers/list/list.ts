import { CurrencyPipe } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Submission } from '../../data/submission';
import { Icon } from '../../icon';
import { Pagination } from '../../pagination/pagination';
import { Paginator } from '../../pagination/paginator';
import { RowLink } from '../../row-link';
import { normalize } from '../../text';
import { balance, sum } from '../../sales/sale';
import { SalesService } from '../../sales/sales.service';
import { Customer, phoneText } from '../customer';
import { CustomersService } from '../customers.service';

@Component({
  selector: 'app-customer-list',
  imports: [CurrencyPipe, Icon, Pagination, RouterLink, RowLink],
  templateUrl: './list.html',
  styleUrl: './list.scss',
})
export class CustomerList {
  private readonly service = inject(CustomersService);
  private readonly sales = inject(SalesService).sales;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly customers = this.service.customers;
  protected readonly search = signal('');
  protected readonly filtered = computed(() => {
    const text = normalize(this.search());
    // Finds the phone even if it is typed with spaces or dashes.
    const digits = /^[\d\s().+-]+$/.test(text) ? text.replace(/\D/g, '') : '';
    return this.customers()
      .filter(
        (c) =>
          !text ||
          normalize(`${c.name} ${c.email}`).includes(text) ||
          (digits && c.phone.includes(digits)),
      )
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
  });
  protected readonly paginator = new Paginator(this.filtered, () => this.search());
  protected readonly phoneText = phoneText;

  protected readonly toRemove = signal<Customer | undefined>(undefined);
  /** What the customer about to be removed owes. */
  protected readonly owes = computed(() => {
    const id = this.toRemove()?.id;
    return sum(
      this.sales()
        .filter((v) => v.customer?.id === id)
        .map(balance),
    );
  });
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;

  protected confirm(c: Customer): void {
    this.toRemove.set(c);
    this.error.set('');
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected async remove(): Promise<void> {
    const customer = this.toRemove();
    if (!customer) return;
    const action = () => this.service.remove(customer.id);
    if (await this.submission.run(action, 'eliminar')) this.close();
  }
}
