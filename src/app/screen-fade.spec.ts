import { ActivatedRouteSnapshot, UrlSegment, ViewTransitionInfo } from '@angular/router';
import { fadeBetweenScreens } from './screen-fade';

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

function change(from: string, to: string, lessMotion?: boolean) {
  const skipTransition = vi.fn();
  const info = {
    transition: { skipTransition },
    from: route(from),
    to: route(to),
  } as unknown as ViewTransitionInfo;
  if (lessMotion === undefined) fadeBetweenScreens(info);
  else fadeBetweenScreens(info, () => lessMotion);
  return skipTransition;
}

describe('fadeBetweenScreens', () => {
  it('fades going to another section', () => {
    expect(change('inventory', 'sales', false)).not.toHaveBeenCalled();
  });

  it('fades going from a list to one of its items', () => {
    expect(change('orders', 'orders/42', false)).not.toHaveBeenCalled();
  });

  it('does not when the screen stays the same', () => {
    expect(change('inventory', 'inventory', false)).toHaveBeenCalledOnce();
  });

  it('asks the device whether to move less', () => {
    const matchMedia = vi.fn(() => ({ matches: true }));
    vi.stubGlobal('matchMedia', matchMedia);
    expect(change('inventory', 'sales')).toHaveBeenCalledOnce();
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    vi.unstubAllGlobals();
  });

  it('does not for whoever asked for less motion', () => {
    expect(change('inventory', 'sales', true)).toHaveBeenCalledOnce();
  });
});
