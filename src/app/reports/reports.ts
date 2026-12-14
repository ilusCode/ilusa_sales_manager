import { CurrencyPipe, DatePipe, DecimalPipe, formatCurrency, PercentPipe } from '@angular/common';
import { Component, computed, inject, LOCALE_ID, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Store } from '../data/store.service';
import { download } from '../downloads/download';
import { createXlsx } from '../downloads/xlsx';
import { NotificationsService } from '../notifications/notifications.service';
import { ProductName } from '../product-name';
import { PaymentMethod } from '../sales/sale';
import { truncate } from '../text';
import { Today } from '../today.service';
import { IconButton } from '../ui/icon-button';
import { SummaryItem } from '../ui/summary-item';
import {
  change,
  createReport,
  Period,
  positionOf,
  Preset,
  presetPeriod,
  PRESETS,
  previousPeriod,
  ReportData,
} from './report';
import { BUCKET_NAMES, bucketLabel, periodText, RECEIVED, reportTables } from './report-tables';
import { SalesChart } from './sales-chart';

/** How many rows are shown of the best-selling products and of the best customers. */
const TOP_PRODUCTS = 10;
const TOP_CUSTOMERS = 5;

/**
 * What was sold, earned, spent and bought in a period, and how the money, the inventory and the
 * orders stand. It can be downloaded in Excel or printed.
 */
@Component({
  selector: 'app-reports',
  imports: [
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    PercentPipe,
    IconButton,
    ProductName,
    RouterLink,
    SalesChart,
    SummaryItem,
  ],
  templateUrl: './reports.html',
  styleUrl: './reports.scss',
})
export class ReportsPage {
  private readonly store = inject(Store);
  private readonly locale = inject(LOCALE_ID);
  private readonly notifications = inject(NotificationsService);
  private readonly today = inject(Today).day;

  protected readonly presets = Object.entries(PRESETS) as [Preset, string][];
  protected readonly received = Object.entries(RECEIVED) as [PaymentMethod, string][];
  protected readonly bucketNames = BUCKET_NAMES;
  protected readonly bucketLabel = (key: string) =>
    bucketLabel(key, this.report().bucketSize, this.locale);
  protected readonly truncate = truncate;
  protected readonly maxNameLength = 40;

  protected readonly preset = signal<Preset | 'custom'>('month');
  /** The days chosen by hand, when `preset` is `custom`. */
  private readonly chosen = signal<Period>({ from: this.today(), to: this.today() });
  protected readonly period = computed(() => {
    const preset = this.preset();
    return preset === 'custom' ? this.chosen() : presetPeriod(preset, this.today());
  });

  private readonly data = computed((): ReportData => ({
    sales: this.store.list('sales')(),
    orders: this.store.list('orders')(),
    purchases: this.store.list('purchases')(),
    expenses: this.store.list('expenses')(),
    products: this.store.list('products')(),
  }));
  protected readonly report = computed(() => createReport(this.data(), this.period()));
  private readonly previous = computed(() =>
    createReport(this.data(), previousPeriod(this.period())),
  );
  protected readonly position = computed(() => positionOf(this.data()));

  protected readonly periodText = computed(() => periodText(this.period(), this.locale));
  protected readonly previousText = computed(() =>
    periodText(previousPeriod(this.period()), this.locale),
  );
  protected readonly salesChange = computed(() =>
    changeText(change(this.report().sales.net, this.previous().sales.net)),
  );
  protected readonly profitChange = computed(() =>
    changeText(change(this.report().profit, this.previous().profit)),
  );
  /** Of what was sold, what was left as profit. */
  protected readonly margin = computed(() => {
    const { sales, profit } = this.report();
    return sales.net > 0 ? profit / sales.net : undefined;
  });
  protected readonly topProducts = computed(() => this.report().products.slice(0, TOP_PRODUCTS));
  protected readonly topCustomers = computed(() => this.report().customers.slice(0, TOP_CUSTOMERS));
  /** Only the days or months with something to show. */
  protected readonly activeBuckets = computed(() =>
    this.report().buckets.filter((b) => b.count || b.expenses),
  );

  protected choose(preset: string): void {
    if (preset === 'custom') this.chosen.set(this.period());
    this.preset.set(preset as Preset | 'custom');
  }

  protected setFrom(from: string): void {
    if (!from) return;
    const { to } = this.period();
    this.chosen.set({ from, to: to < from ? from : to });
    this.preset.set('custom');
  }

  protected setTo(to: string): void {
    if (!to) return;
    const { from } = this.period();
    this.chosen.set({ from: from > to ? to : from, to });
    this.preset.set('custom');
  }

  /** What is taken off: `−$20.00`, or `$0.00` if nothing is. */
  protected minus(amount: number): string {
    const text = formatCurrency(Math.abs(amount), this.locale, '$', 'MXN');
    return amount > 0 ? `−${text}` : amount < 0 ? `+${text}` : text;
  }

  protected print(): void {
    window.print();
  }

  protected download(): void {
    const { from, to } = this.period();
    const file = from === to ? `reporte-${from}.xlsx` : `reporte-${from}-a-${to}.xlsx`;
    try {
      download(
        file,
        createXlsx(reportTables(this.report(), this.position(), this.locale)),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
    } catch {
      this.notifications.show('No se pudo crear el archivo. Inténtalo de nuevo.');
      return;
    }
    this.notifications.show(`Reporte descargado en Excel: ${file}`);
  }
}

function changeText(percent: number | undefined): string {
  if (percent === undefined) return '';
  if (percent === 0) return 'Igual que el periodo anterior';
  return `${Math.abs(percent)}% ${percent > 0 ? 'más' : 'menos'} que el periodo anterior`;
}
