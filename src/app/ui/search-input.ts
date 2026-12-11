import { Directive, input, model } from '@angular/core';

/**
 * Search field bound to a signal: `<input appSearch [(query)]="search" placeholder="…" />`. The
 * placeholder is also its name for screen readers, unless `label` says otherwise.
 */
@Directive({
  selector: 'input[appSearch]',
  host: {
    type: 'search',
    '[attr.placeholder]': 'placeholder()',
    '[attr.aria-label]': 'label() ?? placeholder()',
    '[value]': 'query()',
    '(input)': 'onInput($event)',
  },
})
export class SearchInput {
  readonly query = model('');
  readonly placeholder = input.required<string>();
  readonly label = input<string>();

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }
}
