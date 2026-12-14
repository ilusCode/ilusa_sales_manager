import { dueDay } from './installments';
import { Component, computed, inject, input } from '@angular/core';
import { Icon } from '../icon';
import { Today } from '../today.service';
import { dueStatus, dueText } from './due';
import { Sale } from './sale';

/** Warns that a sale's due date has passed or is close; shows nothing otherwise. */
@Component({
  selector: 'app-due-badge',
  imports: [Icon],
  template: `
    @if (visible()) {
      <span
        class="badge"
        [class.danger]="status() === 'overdue'"
        [class.info]="status() === 'soon'"
        role="img"
        [attr.data-tooltip]="text()"
        [attr.aria-label]="text()"
        ><app-icon [name]="status() === 'overdue' ? 'expired' : 'scheduled'"
      /></span>
    }
  `,
})
export class DueBadge {
  private readonly today = inject(Today).day;

  readonly sale = input.required<Sale>();
  protected readonly status = computed(() => dueStatus(this.sale(), this.today()));
  protected readonly visible = computed(() => {
    const status = this.status();
    return status !== undefined && status !== 'later';
  });
  protected readonly text = computed(() => dueText(dueDay(this.sale()) ?? '', this.today()));
}
