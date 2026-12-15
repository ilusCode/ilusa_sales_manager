import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, LOCALE_ID } from '@angular/core';
import { RouterLink } from '@angular/router';
import { dayOf } from '../../day';
import { Icon } from '../../icon';
import { InventoryService } from '../../inventory/inventory.service';
import { hasLowStock } from '../../inventory/product';
import { byDeliveryDate, deliveryStatus, timeText } from '../../orders/delivery';
import { OrdersService } from '../../orders/orders.service';
import { sumSales } from '../../sales/sale';
import { SalesService } from '../../sales/sales.service';
import { truncate } from '../../text';
import { Today } from '../../today.service';
import { Can } from '../../users/access';

/** How many rows are shown of each list. */
const MAX_ROWS = 3;

/** What was sold today, the orders to deliver and the products that are running out. */
@Component({
  selector: 'app-day-summary',
  imports: [Can, CurrencyPipe, DatePipe, DecimalPipe, Icon, RouterLink],
  templateUrl: './day-summary.html',
  styleUrl: './day-summary.scss',
})
export class DaySummary {
  private readonly today = inject(Today);
  private readonly locale = inject(LOCALE_ID);
  private readonly allSales = inject(SalesService).sales;
  private readonly allOrders = inject(OrdersService).orders;
  private readonly products = inject(InventoryService).products;

  protected readonly day = this.today.day;
  protected readonly maxNameLength = 40;
  protected readonly truncate = truncate;

  protected readonly sold = computed(() =>
    sumSales(this.allSales().filter((s) => dayOf(s.date) === this.day())),
  );

  /** The late ones go first. */
  protected readonly orders = computed(() => {
    const now = this.today.now();
    return firstOnes(
      this.allOrders()
        .map((order) => ({ order, status: deliveryStatus(order, now) }))
        .filter(({ status }) => status === 'overdue' || status === 'today')
        .sort((a, b) => byDeliveryDate(a.order, b.order))
        .map(({ order, status }) => ({
          ...order,
          late: status === 'overdue',
          time: order.deliveryTime ? timeText(order.deliveryTime, this.locale) : 'Hoy',
        })),
    );
  });

  /** The ones with fewer left go first. */
  protected readonly lowStock = computed(() =>
    firstOnes(
      this.products()
        .filter(hasLowStock)
        .sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name, 'es')),
    ),
  );
}

function firstOnes<T>(all: T[]): { rows: T[]; count: number; more: string } {
  const rows = all.slice(0, MAX_ROWS);
  const left = all.length - rows.length;
  const more = !left ? '' : left === 1 ? 'Ver 1 más' : `Ver ${left} más`;
  return { rows, count: all.length, more };
}
