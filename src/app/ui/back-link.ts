import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../icon';

/** Link at the top of a page to go back to where it comes from, such as its list. */
@Component({
  selector: 'app-back-link',
  imports: [Icon, RouterLink],
  template: ` <a class="back" [routerLink]="to()"><app-icon name="back" /><ng-content /></a> `,
  styles: `
    :host {
      display: block;
      margin: 1rem 0;
    }
  `,
})
export class BackLink {
  /** Where it goes, as for `routerLink`. */
  readonly to = input.required<string | readonly unknown[]>();
}
