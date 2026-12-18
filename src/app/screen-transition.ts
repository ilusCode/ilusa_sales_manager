import { ActivatedRouteSnapshot, ViewTransitionInfo } from '@angular/router';

/** Which way the screen moves within a section: into one of its items, or back out of it. */
export type ScreenMove = 'forward' | 'back';

/** The screen a route shows, such as `orders/42`, without what comes after `?`. */
function screen(route: ActivatedRouteSnapshot): string {
  const parts: string[] = [];
  for (let r: ActivatedRouteSnapshot | null = route.root; r; r = r.firstChild) {
    parts.push(...r.url.map((segment) => segment.path));
  }
  return parts.join('/');
}

/** Whether `inner` is a screen inside `outer`, such as `orders/42` inside `orders`. */
function inside(inner: string[], outer: string[]): boolean {
  return inner.length > outer.length && outer.every((part, i) => part === inner[i]);
}

/**
 * Going from a list to one of its items, or to «Nuevo», moves forward; coming back moves back.
 * Between sections, or between two items, there is no direction: the page only fades.
 */
export function screenMove(from: string, to: string): ScreenMove | null {
  const a = from.split('/');
  const b = to.split('/');
  if (!from || a[0] !== b[0]) return null;
  if (inside(b, a)) return 'forward';
  if (inside(a, b)) return 'back';
  return null;
}

function prefersLessMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** The transition running, so that one which ends late does not clear the next one's direction. */
let running: ViewTransition | undefined;

/**
 * Going to another screen, the page fades from one to the other, and within a section it also
 * slides the way it goes (see styles.scss, which reads `data-screen-move` on the page). Nothing
 * moves when the screen stays the same, such as a filter that only changes the address, nor for
 * whoever asked their device for less motion.
 */
export function screenTransition(
  { transition, from, to }: ViewTransitionInfo,
  lessMotion = prefersLessMotion,
): void {
  const before = screen(from);
  const after = screen(to);
  if (lessMotion() || before === after) {
    transition.skipTransition();
    return;
  }
  const page = document.documentElement;
  const move = screenMove(before, after);
  running = transition;
  if (move) page.dataset['screenMove'] = move;
  else delete page.dataset['screenMove'];
  void transition.finished.finally(() => {
    if (running === transition) delete page.dataset['screenMove'];
  });
}
