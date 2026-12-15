import { watchHeaderHeight } from './header-height';

describe('watchHeaderHeight', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the height of the menu bar in --header-height until stopped', () => {
    let resized = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    const header = document.createElement('header');
    let height = 72;
    header.getBoundingClientRect = () => ({ height }) as DOMRect;
    const root = document.createElement('div');

    const stop = watchHeaderHeight(header, root);
    expect(root.style.getPropertyValue('--header-height')).toBe('72px');

    // On a narrower screen the menu takes a second row.
    height = 130;
    resized();
    expect(root.style.getPropertyValue('--header-height')).toBe('130px');

    stop();
    expect(disconnect).toHaveBeenCalled();
    expect(root.style.getPropertyValue('--header-height')).toBe('');
  });
});
