import { Component, input, output } from '@angular/core';

/**
 * Message shown instead of a list when it has nothing. With `clearText` it also has a button,
 * such as to remove the search or the filters that left it empty.
 */
@Component({
  selector: 'app-empty-state',
  template: `
    <p><ng-content /></p>
    @if (clearText(); as text) {
      <button class="button secondary" type="button" (click)="clear.emit()">{{ text }}</button>
    }
  `,
  host: { class: 'panel empty' },
  styles: `
    :host {
      display: block;
    }
  `,
})
export class EmptyState {
  readonly clearText = input<string>();
  readonly clear = output();
}
