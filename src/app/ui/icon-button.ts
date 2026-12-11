import { Component, ElementRef, inject, input } from '@angular/core';
import { Icon, IconName } from '../icon';

/**
 * Button or link that shows only an icon. `tooltip` is shown on hover and focus; `label` is what
 * screen readers say, when it needs more than the tooltip (such as which product it is for).
 *
 * The look comes from the global `.icon-button` class, with `bordered`, `primary`, `success`,
 * `danger` or `close` added as plain classes.
 */
@Component({
  selector: 'button[appIconButton], a[appIconButton]',
  imports: [Icon],
  template: '<app-icon [name]="icon()" /><ng-content />',
  host: {
    class: 'icon-button',
    '[attr.type]': 'isButton ? type() : null',
    '[attr.data-tooltip]': 'tooltip()',
    '[attr.aria-label]': 'label() ?? tooltip()',
  },
})
export class IconButton {
  readonly icon = input.required<IconName>();
  readonly tooltip = input.required<string>();
  readonly label = input<string>();
  /** Only for buttons. */
  readonly type = input<'button' | 'submit'>('button');

  protected readonly isButton =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement instanceof HTMLButtonElement;
}
