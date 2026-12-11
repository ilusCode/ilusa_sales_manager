import { Component, computed, input } from '@angular/core';
import { toLines } from './text';

const MAX_PER_LINE = 40;

/** A product's name, with at most 40 characters per line. */
@Component({
  selector: 'app-product-name',
  template: `{{ lines() }}`,
  styles: `
    :host {
      white-space: pre-line;
      overflow-wrap: break-word;
      min-width: 0;
    }

    /* Fewer than 40 fit here, so it breaks wherever needed. */
    @media (max-width: 36rem) {
      :host {
        white-space: normal;
      }
    }
  `,
})
export class ProductName {
  readonly name = input.required<string>();
  protected readonly lines = computed(() => toLines(this.name(), MAX_PER_LINE).join('\n'));
}
