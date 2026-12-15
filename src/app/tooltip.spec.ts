import { TestBed } from '@angular/core/testing';
import { TestScreen } from './data/test-screen';
import { Tooltip } from './tooltip';

describe('Tooltip', () => {
  let tooltip: HTMLElement;
  let button: HTMLButtonElement;
  let outside: HTMLElement;
  const shown = () => tooltip.dataset['shown'] === 'yes';

  beforeEach(async () => {
    // jsdom does not have them.
    Object.assign(HTMLElement.prototype, {
      showPopover(this: HTMLElement) {
        this.dataset['shown'] = 'yes';
      },
      hidePopover(this: HTMLElement) {
        delete this.dataset['shown'];
      },
    });
    tooltip = (await TestScreen.open(Tooltip)).element;
    document.body.insertAdjacentHTML(
      'beforeend',
      '<div id="area"><button data-tooltip="Eliminar"><i></i></button><p>Nada</p></div>',
    );
    button = document.querySelector('#area button')!;
    outside = document.querySelector('#area p')!;
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    document.querySelector('#area')!.remove();
    TestBed.resetTestingModule();
    const added = HTMLElement.prototype as Partial<HTMLElement>;
    delete added.showPopover;
    delete added.hidePopover;
  });

  const hover = (element: Element, pointerType = 'mouse') =>
    element.dispatchEvent(
      Object.assign(new MouseEvent('pointerover', { bubbles: true }), { pointerType }),
    );
  const place = (element: Element, box: Partial<DOMRect>) =>
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(box as DOMRect);

  it('shows the text a moment after the mouse gets there, and hides it when it leaves', () => {
    hover(button.querySelector('i')!);
    vi.advanceTimersByTime(199);
    expect(shown()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(shown()).toBe(true);
    expect(tooltip.textContent).toBe('Eliminar');
    hover(outside);
    expect(shown()).toBe(false);
  });

  it('does not show it if the mouse was only passing by, or the element is gone', () => {
    hover(button);
    vi.advanceTimersByTime(100);
    hover(outside);
    vi.advanceTimersByTime(500);
    expect(shown()).toBe(false);
    hover(button);
    button.remove();
    vi.advanceTimersByTime(500);
    expect(shown()).toBe(false);
  });

  it('is not in the way when a button is touched', () => {
    hover(button, 'touch');
    vi.advanceTimersByTime(500);
    expect(shown()).toBe(false);
  });

  it('shows it at once with the keyboard, until it is used or Escape is pressed', () => {
    const visible = vi.spyOn(button, 'matches').mockReturnValue(true);
    const focus = () => button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    focus();
    expect(shown()).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    expect(shown()).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(shown()).toBe(false);
    focus();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(shown()).toBe(false);
    visible.mockReturnValue(false);
    focus();
    expect(shown()).toBe(false);
  });

  it('goes below, or above if it does not fit, and never out of the screen', () => {
    const show = (box: Partial<DOMRect>) => {
      hover(outside);
      place(button, box);
      hover(button);
      vi.advanceTimersByTime(200);
      return tooltip.style.translate;
    };
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(400);
    vi.spyOn(tooltip, 'offsetWidth', 'get').mockReturnValue(100);
    vi.spyOn(tooltip, 'offsetHeight', 'get').mockReturnValue(20);
    expect(show({ left: 200, width: 20, top: 50, bottom: 70 })).toBe('160px 76px');
    const bottom = window.innerHeight;
    expect(show({ left: 200, width: 20, top: bottom - 20, bottom })).toBe(`160px ${bottom - 46}px`);
    expect(show({ left: 0, width: 20, top: 50, bottom: 70 })).toBe('6px 76px');
    expect(show({ left: 390, width: 10, top: 50, bottom: 70 })).toBe('294px 76px');
    vi.restoreAllMocks();
  });
});
