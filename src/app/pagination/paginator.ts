import { computed, linkedSignal, Signal, signal } from '@angular/core';

/** Splits a list into pages. Goes back to the first one when what `resetOn` reads changes. */
export class Paginator<T> {
  readonly pageSize = signal(10);
  readonly total = computed(() => this.items().length);
  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));

  private readonly selected = linkedSignal({
    source: () => [this.pageSize(), this.resetOn()],
    computation: () => 1,
  });
  /** Adjusts if the last page becomes empty, for example when its only item is removed. */
  readonly page = computed(() => Math.min(this.selected(), this.totalPages()));
  readonly start = computed(() => (this.page() - 1) * this.pageSize());
  readonly visible = computed(() =>
    this.items().slice(this.start(), this.start() + this.pageSize()),
  );

  constructor(
    private readonly items: Signal<T[]>,
    private readonly resetOn: () => unknown,
  ) {}

  goTo(page: number): void {
    this.selected.set(page);
  }
}
