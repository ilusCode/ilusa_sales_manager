import { ActivatedRouteSnapshot, ViewTransitionInfo } from '@angular/router';

/** The screen a route shows, such as `orders/42`, without what comes after `?`. */
function screen(route: ActivatedRouteSnapshot): string {
  const parts: string[] = [];
  for (let r: ActivatedRouteSnapshot | null = route.root; r; r = r.firstChild) {
    parts.push(...r.url.map((segment) => segment.path));
  }
  return parts.join('/');
}

function prefersLessMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Going to another screen, the page fades from one to the other (see styles.scss). It does not when
 * the screen stays the same, such as a filter that only changes the address, nor for whoever asked
 * their device for less motion.
 */
export function fadeBetweenScreens(
  { transition, from, to }: ViewTransitionInfo,
  lessMotion = prefersLessMotion,
): void {
  if (lessMotion() || screen(from) === screen(to)) transition.skipTransition();
}
