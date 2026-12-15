import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { EmptyState } from '../../ui/empty-state';
import { Dialog } from '../../ui/dialog';
import { SearchInput } from '../../ui/search-input';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { Submission } from '../../data/submission';
import { Pagination } from '../../pagination/pagination';
import { Paginator } from '../../pagination/paginator';
import { RowLink } from '../../row-link';
import { normalize } from '../../text';
import { balance, sum } from '../../sales/sale';
import { SalesService } from '../../sales/sales.service';
import { Customer, phoneText } from '../customer';
import { CustomersService } from '../customers.service';
import { Can } from '../../users/access';

@Component({
  selector: 'app-customer-list',
  imports: [
    Can,
    EmptyState,
    Dialog,
    SearchInput,
    IconButton,
    CurrencyPipe,
    Pagination,
    RouterLink,
    RowLink,
  ],
  templateUrl: './list.html',
  styleUrl: './list.scss',
})
export class CustomerList {
  private readonly service = inject(CustomersService);
  private readonly sales = inject(SalesService).sales;
  private readonly dialog = viewChild.required<Dialog>('dialog');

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
  /** What each customer owes, if anything. */
  protected readonly debts = computed(() => {
    const debts = new Map<string, number>();
    for (const sale of this.sales()) {
      const id = sale.customer?.id;
      const owed = balance(sale);
      if (id && owed > 0) debts.set(id, sum([debts.get(id) ?? 0, owed]));
    }
    return debts;
  });
  /** What the customer about to be removed owes. */
  protected readonly owes = computed(() => this.debts().get(this.toRemove()?.id ?? '') ?? 0);
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;

  protected confirm(c: Customer): void {
    this.toRemove.set(c);
    this.error.set('');
    this.dialog().open();
  }

  protected close(): void {
    this.dialog().close();
  }

  protected async remove(): Promise<void> {
    const customer = this.toRemove();
    if (!customer) return;
    const action = () => this.service.remove(customer.id);
    if (await this.submission.run(action, 'eliminar')) this.close();
  }
}
