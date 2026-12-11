import { computed, inject, Injectable } from '@angular/core';
import { Alert } from '../notifications/alert';
import { Today } from '../today.service';
import { dueStatus } from './due';
import { SalesService } from './sales.service';

/** Warns about the sales that should have been paid by now. */
@Injectable({ providedIn: 'root' })
export class DueAlerts {
  private readonly sales = inject(SalesService).sales;
  private readonly today = inject(Today).day;

  private readonly statuses = computed(() => this.sales().map((s) => dueStatus(s, this.today())));
  private readonly overdue = computed(() => this.statuses().filter((s) => s === 'overdue').length);
  private readonly dueToday = computed(() => this.statuses().filter((s) => s === 'today').length);
  readonly count = computed(() => this.overdue() + this.dueToday());

  /** `2 ventas vencidas y 1 que vence hoy`; empty if there are none. */
  readonly text = computed(() => {
    const overdue = this.overdue();
    const today = this.dueToday();
    const parts = [
      overdue && `${overdue} ${overdue === 1 ? 'venta vencida' : 'ventas vencidas'}`,
      today &&
        (overdue
          ? `${today} que ${today === 1 ? 'vence' : 'vencen'} hoy`
          : `${today} ${today === 1 ? 'venta vence' : 'ventas vencen'} hoy`),
    ];
    return parts.filter(Boolean).join(' y ');
  });

  readonly alerts = computed((): Alert[] =>
    this.count()
      ? [{ icon: 'payment', title: 'Por cobrar', text: this.text(), link: '/sales/pending' }]
      : [],
  );
}
