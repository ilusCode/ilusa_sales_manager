import { Component } from '@angular/core';

/** What is shown on opening the app: the logo, filling the whole window. */
@Component({
  selector: 'app-home',
  host: { class: 'home' },
  template: `
    <h1>
      <img src="logo.webp" width="3840" height="2560" alt="Ilusia, tienda de productos diversos" />
    </h1>
  `,
  styleUrl: './home.scss',
})
export class Home {}
