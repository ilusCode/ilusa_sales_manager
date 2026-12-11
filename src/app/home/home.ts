import { Component } from '@angular/core';
import { DaySummary } from './day-summary/day-summary';

/** What is shown on opening the app: the logo, and next to it how the day is going. */
@Component({
  selector: 'app-home',
  imports: [DaySummary],
  host: { class: 'home' },
  template: `
    <h1>
      <img src="logo.webp" width="3840" height="2560" alt="Ilusia, tienda de productos diversos" />
    </h1>
    <app-day-summary />
  `,
  styleUrl: './home.scss',
})
export class Home {}
