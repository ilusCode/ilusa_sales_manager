import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, LOCALE_ID, signal, viewChild } from '@angular/core';
import { EmptyState } from '../../ui/empty-state';
import { Dialog } from '../../ui/dialog';
import { SearchInput } from '../../ui/search-input';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { Submission } from '../../data/submission';
import { Icon } from '../../icon';
import { Pagination } from '../../pagination/pagination';
import { Paginator } from '../../pagination/paginator';
import { RowLink } from '../../row-link';
import { normalize } from '../../text';
import { Discount, status, STATUSES, scopeText, valueText, validityText } from '../discount';
import { DiscountsService } from '../discounts.service';
import { Access, Can } from '../../users/access';

@Component({
  selector: 'app-discount-list',
  imports: [
    Can,
    EmptyState,
    Dialog,
    SearchInput,
    IconButton,
    CurrencyPipe,
    Icon,
    Pagination,
    RouterLink,
    RowLink,
  ],
  templateUrl: './list.html',
  styleUrl: './list.scss',
})
export class DiscountList {
  protected readonly access = inject(Access);
  private readonly service = inject(DiscountsService);
  private readonly dialog = viewChild.required<Dialog>('dialog');
  protected readonly locale = inject(LOCALE_ID);

  protected readonly discounts = computed(() =>
    [...this.service.discounts()].sort((a, b) =>
      a.name.localeCompare(b.name, 'es', { numeric: true }),
    ),
  );
  protected readonly search = signal('');
  protected readonly filtered = computed(() => {
    const text = normalize(this.search());
    return this.discounts().filter(
      (d) => !text || normalize(`${d.code ?? ''} ${d.name}`).includes(text),
    );
  });
  protected readonly paginator = new Paginator(this.filtered, () => this.search());

  protected readonly status = status;
  protected readonly statusNames = STATUSES;
  protected readonly valueText = valueText;
  protected readonly scopeText = scopeText;
  protected readonly validityText = validityText;

  protected readonly toRemove = signal<Discount | undefined>(undefined);
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;
  private readonly toggling = new Submission();
  protected readonly toggleError = this.toggling.error;

  protected setActive(d: Discount): void {
    void this.toggling.run(() => this.service.setActive(d.id, !d.active));
  }

  protected confirm(d: Discount): void {
    this.toRemove.set(d);
    this.error.set('');
    this.dialog().open();
  }

  protected close(): void {
    this.dialog().close();
  }

  protected async remove(): Promise<void> {
    const discount = this.toRemove();
    if (!discount) return;
    const action = () => this.service.remove(discount.id);
    if (await this.submission.run(action, 'eliminar')) this.close();
  }
}
