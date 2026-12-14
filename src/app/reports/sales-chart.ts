import { formatCurrency, formatDate } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID } from '@angular/core';
import { Bucket, BucketSize } from './report';
import { bucketLabel } from './report-tables';

/** At most this many names of days or months below the bars, so they do not run into each other. */
const MAX_NAMES = 5;

/**
 * What was sold each day, month or year of the period, as columns. Each one gives its figures on
 * hover and on focus; the table below the chart has them too.
 */
@Component({
  selector: 'app-sales-chart',
  template: `
    @if (chart(); as c) {
      <div class="plot">
        @for (t of c.ticks; track t.value) {
          <div class="tick" [style.bottom.%]="t.at">
            <span>{{ t.label }}</span>
          </div>
        }
        <ul class="bars" [attr.aria-label]="title()">
          @for (b of c.bars; track b.key) {
            <li tabindex="0" [attr.data-tooltip]="b.text" [attr.aria-label]="b.text">
              <span class="bar" [style.height.%]="b.height"></span>
            </li>
          }
        </ul>
      </div>
      <div class="names" aria-hidden="true">
        @for (b of c.bars; track b.key) {
          <span>{{ b.name }}</span>
        }
      </div>
    } @else {
      <p class="note">No hubo ventas en este periodo.</p>
    }
  `,
  styles: `
    :host {
      --bar: #0a6cf5;
      --axis-width: 4rem;

      display: block;
    }

    .plot {
      position: relative;
      height: 11rem;
      margin: 0.5rem 0 0 var(--axis-width);
    }

    .tick {
      position: absolute;
      right: 0;
      left: 0;
      border-top: 1px solid var(--border);

      span {
        position: absolute;
        right: calc(100% + 0.5rem);
        color: var(--text-muted);
        font-size: 0.75rem;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        transform: translateY(-50%);
      }
    }

    .bars {
      position: absolute;
      inset: 0;
      display: flex;
      gap: 2px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    /* The whole column answers to the pointer, not only the bar. */
    li {
      display: flex;
      flex: 1;
      align-items: flex-end;
      justify-content: center;
      min-width: 0;
      border-radius: 4px;

      &:hover,
      &:focus-visible {
        background: color-mix(in srgb, var(--bar) 8%, transparent);

        .bar {
          background: color-mix(in srgb, var(--bar), #fff 25%);
        }
      }

      &:focus-visible {
        outline-offset: 0;
      }
    }

    .bar {
      width: min(24px, 70%);
      border-radius: 4px 4px 0 0;
      background: var(--bar);
    }

    .names {
      display: flex;
      gap: 2px;
      margin-left: var(--axis-width);
      padding-top: 0.35rem;
      color: var(--text-muted);
      font-size: 0.75rem;

      span {
        flex: 1;
        min-width: 0;
        text-align: center;
        white-space: nowrap;
      }
    }
  `,
})
export class SalesChart {
  private readonly locale = inject(LOCALE_ID);
  readonly buckets = input.required<Bucket[]>();
  readonly size = input.required<BucketSize>();
  /** What the chart shows, for screen readers. */
  readonly title = input.required<string>();

  protected readonly chart = computed(() => {
    const buckets = this.buckets();
    const highest = Math.max(0, ...buckets.map((b) => b.sales));
    if (!highest) return undefined;
    const step = niceStep(highest);
    const top = Math.ceil(highest / step) * step;
    const money = (value: number) =>
      top >= 10_000
        ? `$${new Intl.NumberFormat(this.locale, { notation: 'compact' }).format(value)}`
        : formatCurrency(value, this.locale, '$', 'MXN', '1.0-2');
    const every = Math.ceil(buckets.length / MAX_NAMES);
    const size = this.size();
    return {
      ticks: Array.from({ length: Math.round(top / step) + 1 }, (_, i) => ({
        value: i * step,
        at: ((i * step) / top) * 100,
        label: money(i * step),
      })),
      bars: buckets.map((b, i) => {
        const sold = formatCurrency(b.sales, this.locale, '$', 'MXN');
        const profit = formatCurrency(b.profit, this.locale, '$', 'MXN');
        return {
          key: b.key,
          height: (Math.max(b.sales, 0) / top) * 100,
          name: i % every === 0 ? this.shortName(b.key, size) : '',
          text: `${bucketLabel(b.key, size, this.locale)}: vendido ${sold}, ganancia ${profit}`,
        };
      }),
    };
  });

  private shortName(key: string, size: BucketSize): string {
    if (size === 'year') return key;
    if (size === 'month') return formatDate(`${key}-01`, 'MMM yy', this.locale);
    return formatDate(key, 'd MMM', this.locale);
  }
}

/** A round step for the axis, so it has about four lines: 1, 2, 2.5 or 5 times a power of ten. */
export function niceStep(highest: number): number {
  const rough = highest / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 2.5, 5, 10].map((m) => m * power).find((step) => step >= rough) ?? 10 * power;
}
