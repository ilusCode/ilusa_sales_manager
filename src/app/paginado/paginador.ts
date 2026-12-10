import { computed, linkedSignal, Signal, signal } from '@angular/core';

/** Divide una lista en páginas. Vuelve a la primera cuando cambia lo que lee `reinicio`. */
export class Paginador<T> {
  readonly porPagina = signal(10);
  readonly total = computed(() => this.elementos().length);
  readonly totalPaginas = computed(() => Math.max(1, Math.ceil(this.total() / this.porPagina())));

  private readonly elegida = linkedSignal({
    source: () => [this.porPagina(), this.reinicio()],
    computation: () => 1,
  });
  /** Se ajusta si la última página queda vacía, por ejemplo al eliminar su único elemento. */
  readonly pagina = computed(() => Math.min(this.elegida(), this.totalPaginas()));
  readonly inicio = computed(() => (this.pagina() - 1) * this.porPagina());
  readonly visibles = computed(() =>
    this.elementos().slice(this.inicio(), this.inicio() + this.porPagina()),
  );

  constructor(
    private readonly elementos: Signal<T[]>,
    private readonly reinicio: () => unknown,
  ) {}

  irA(pagina: number): void {
    this.elegida.set(pagina);
  }
}
