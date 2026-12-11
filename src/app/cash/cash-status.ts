import { formatCurrency } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID } from '@angular/core';
import { Icon, IconName } from '../icon';
import { cashDifference, DayCut } from './cash-cut';

/** Whether the cash that was counted is what there should be. */
@Component({
  selector: 'app-cash-status',
  imports: [Icon],
  template: `
    <span
      class="badge"
      [class]="status().type"
      role="img"
      [attr.data-tooltip]="status().text"
      [attr.aria-label]="status().text"
    >
      <app-icon [name]="status().icon" />
    </span>
  `,
  styles: `
    .badge {
      padding: 0.3rem;
      vertical-align: middle;
    }

    .neutral {
      background: var(--background);
      color: var(--text-muted);
    }
  `,
})
export class CashStatus {
  private readonly locale = inject(LOCALE_ID);
  readonly cut = input.required<DayCut>();

  protected readonly status = computed((): { type: string; icon: IconName; text: string } => {
    const difference = cashDifference(this.cut());
    if (difference === undefined) {
      return { type: 'neutral', icon: 'cash', text: 'Efectivo sin contar' };
    }
    if (difference === 0) return { type: 'success', icon: 'current', text: 'El efectivo cuadra' };
    const amount = formatCurrency(Math.abs(difference), this.locale, '$', 'MXN');
    const text = difference < 0 ? `Faltan ${amount}` : `Sobran ${amount}`;
    return { type: '', icon: 'alert', text };
  });
}
