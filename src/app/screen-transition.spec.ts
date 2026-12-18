import { ActivatedRouteSnapshot, UrlSegment, ViewTransitionInfo } from '@angular/router';
import { screenMove, screenTransition } from './screen-transition';

/** The route of a screen such as `orders/42`, as the router gives it. */
function route(path: string): ActivatedRouteSnapshot {
  const parts = path.split('/').filter(Boolean);
  const leaf = { url: parts.slice(1).map((p) => new UrlSegment(p, {})), firstChild: null };
  const section = { url: parts.slice(0, 1).map((p) => new UrlSegment(p, {})), firstChild: leaf };
  const root = { url: [], firstChild: section } as unknown as ActivatedRouteSnapshot;
  Object.assign(root, { root });
  Object.assign(section, { root });
  Object.assign(leaf, { root });
  return leaf as unknown as ActivatedRouteSnapshot;
}

/** Goes from one screen to another; `finish` ends the transition. */
function change(from: string, to: string, lessMotion?: boolean) {
  const skipTransition = vi.fn();
  let finish!: () => void;
  const finished = new Promise<void>((resolve) => (finish = resolve));
  const info = {
    transition: { skipTransition, finished },
    from: route(from),
    to: route(to),
  } as unknown as ViewTransitionInfo;
  if (lessMotion === undefined) screenTransition(info);
  else screenTransition(info, () => lessMotion);
  return { skipTransition, finish };
}

const move = () => document.documentElement.dataset['screenMove'];

afterEach(() => {
  vi.unstubAllGlobals();
  delete document.documentElement.dataset['screenMove'];
});

describe('screenMove', () => {
  it('moves forward into an item of the list, or to a new one', () => {
    expect(screenMove('orders', 'orders/42')).toBe('forward');
    expect(screenMove('orders', 'orders/new')).toBe('forward');
    expect(screenMove('inventory/purchases', 'inventory/purchases/7')).toBe('forward');
  });

  it('moves back out of it', () => {
    expect(screenMove('orders/42', 'orders')).toBe('back');
    expect(screenMove('orders/42/edit', 'orders/42')).toBe('back');
  });

  it('has no direction between sections or between two items', () => {
    expect(screenMove('orders', 'sales')).toBeNull();
    expect(screenMove('', 'orders')).toBeNull();
    expect(screenMove('orders', '')).toBeNull();
    expect(screenMove('orders/41', 'orders/42')).toBeNull();
    expect(screenMove('orders/new', 'orders/42')).toBeNull();
  });
});

describe('screenTransition', () => {
  it('fades going to another section, without a direction', () => {
    expect(change('inventory', 'sales', false).skipTransition).not.toHaveBeenCalled();
    expect(move()).toBeUndefined();
  });

  it('slides forward going from a list to one of its items, until the transition ends', async () => {
    const { skipTransition, finish } = change('orders', 'orders/42', false);
    expect(skipTransition).not.toHaveBeenCalled();
    expect(move()).toBe('forward');
    finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(move()).toBeUndefined();
  });

  it('slides back coming out of it', () => {
    change('orders/42', 'orders', false);
    expect(move()).toBe('back');
  });

  it('keeps the direction of the next screen when the previous transition ends late', async () => {
    const first = change('orders', 'orders/42', false);
    change('orders/42', 'orders', false);
    first.finish();
    await Promise.resolve();
    await Promise.resolve();
    expect(move()).toBe('back');
  });

  it('clears an old direction going to another section', () => {
    change('orders', 'orders/42', false);
    change('orders/42', 'sales', false);
    expect(move()).toBeUndefined();
  });

  it('does not move when the screen stays the same', () => {
    expect(change('inventory', 'inventory', false).skipTransition).toHaveBeenCalledOnce();
    expect(move()).toBeUndefined();
  });

  it('does not move for whoever asked for less motion', () => {
    expect(change('orders', 'orders/42', true).skipTransition).toHaveBeenCalledOnce();
    expect(move()).toBeUndefined();
  });

  it('asks the device whether to move less', () => {
    const matchMedia = vi.fn(() => ({ matches: true }));
    vi.stubGlobal('matchMedia', matchMedia);
    expect(change('inventory', 'sales').skipTransition).toHaveBeenCalledOnce();
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
  });
});
