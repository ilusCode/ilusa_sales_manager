import { InjectionToken } from '@angular/core';

/** Opens the page again, with the newest version of the app; replaced in the tests. */
export const RELOAD = new InjectionToken<() => void>('Reload the page', {
  providedIn: 'root',
  factory: () => () => location.reload(),
});
