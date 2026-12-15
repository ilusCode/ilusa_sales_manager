import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, LOCALE_ID } from '@angular/core';
import { SummaryItem } from '../../ui/summary-item';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { Receipt } from '../../downloads/receipt/receipt';
import { Ticket } from '../../downloads/ticket';
import { Icon } from '../../icon';
import { Pagination } from '../../pagination/pagination';
import { Paginator } from '../../pagination/paginator';
import { RowLink } from '../../row-link';
import { PAYMENT_METHODS, PaymentMethod } from '../../sales/sale';
import { ExpenseForm } from '../expense-form/expense-form';
import { DayCut, netOf, netTotal } from '../cash-cut';
import { CashStatus } from '../cash-status';
import { cutTicket } from '../cut-ticket';
import { CashService } from '../cash.service';
import { Can } from '../../users/access';

@Component({
  selector: 'app-cash-cut-list',
  imports: [
    Can,
    SummaryItem,
    IconButton,
    ExpenseForm,
    CashStatus,
    CurrencyPipe,
    DatePipe,
    Icon,
    Receipt,
    Pagination,
    RouterLink,
    RowLink,
  ],
  templateUrl: './list.html',
  styleUrl: './list.scss',
})
export class CashCutList {
  private readonly locale = inject(LOCALE_ID);
  private readonly cash = inject(CashService);
  protected readonly today = this.cash.today;
  protected readonly methods = Object.entries(PAYMENT_METHODS) as [PaymentMethod, string][];
  protected readonly paginator = new Paginator(this.cash.days, () => null);
  protected readonly netOf = netOf;
  protected readonly netTotal = netTotal;

  protected readonly todayCut = computed(() => this.cash.get(this.today()));

  protected ticket(cut: DayCut): Ticket {
    return cutTicket(cut, this.cash.expensesOf(cut.day), this.locale);
  }
}
