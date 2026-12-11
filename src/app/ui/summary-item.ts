import { Component, input } from '@angular/core';

/**
 * One figure of a `<dl class="summary">`: its name, the figure in large and, projected, a short
 * note below, such as how many sales it adds up.
 */
@Component({
  selector: 'div[appSummaryItem]',
  template: `
    <dt>{{ label() }}</dt>
    <dd>
      <strong>{{ value() }}</strong>
      <ng-content />
    </dd>
  `,
  host: { class: 'panel', '[class.warning]': 'warning()' },
  styles: `
    :host {
      padding: 1rem 1.25rem;
    }

    dt,
    dd {
      color: var(--text-muted);
      font-size: 0.875rem;
    }

    dd {
      margin: 0;
    }

    strong {
      display: block;
      color: var(--text);
      font-size: 1.4rem;
      line-height: 1.3;
    }

    :host(.warning) strong {
      color: var(--warning);
    }
  `,
})
export class SummaryItem {
  readonly label = input.required<string>();
  readonly value = input.required<string | null>();
  /** Shows the figure as something to take care of. */
  readonly warning = input(false);
}
