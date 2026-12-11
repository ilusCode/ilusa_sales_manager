import { Component, input } from '@angular/core';
import { Icon, IconName } from '../../icon';

/** Product photo or, if it has none, its category icon. Sized with `--side`. */
@Component({
  selector: 'app-product-image',
  imports: [Icon],
  template: `
    @if (url(); as u) {
      <img [src]="u" [alt]="alt()" />
    } @else {
      <app-icon [name]="icon()" data-tooltip="Sin imagen" />
    }
  `,
  styleUrl: './product-image.scss',
})
export class ProductImage {
  readonly url = input.required<string | undefined>();
  readonly icon = input.required<IconName>();
  /** Empty if the product name is already next to the image. */
  readonly alt = input('');
}
