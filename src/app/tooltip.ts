import { Component, DestroyRef, DOCUMENT, ElementRef, inject } from '@angular/core';

const DELAY = 200;
/** Space around it, in pixels. */
const GAP = 6;

/**
 * Shows the text of any element with `data-tooltip` when the mouse is over it or the keyboard
 * reaches it. Only one is needed, in `App`.
 */
@Component({
  selector: 'app-tooltip',
  template: '',
  styles: `
    :host {
      position: fixed;
      inset: 0 auto auto 0;
      width: max-content;
      max-width: min(20rem, calc(100vw - 1rem));
      margin: 0;
      padding: 0.3rem 0.6rem;
      border: 0;
      border-radius: 6px;
      background: var(--text);
      color: #fff;
      font-size: 0.8rem;
      overflow-wrap: anywhere;
      pointer-events: none;
    }
  `,
  host: {
    // As a popover it also shows above the dialogs.
    popover: 'manual',
    // Screen readers already have the name of each icon.
    'aria-hidden': 'true',
  },
})
export class Tooltip {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private owner: Element | undefined;
  private visible = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    // Not in the template, where every mouse movement would make Angular check for changes.
    const document = inject(DOCUMENT);
    const stopper = new AbortController();
    const { signal } = stopper;
    const options = { capture: true, passive: true, signal };
    document.addEventListener('pointerover', (e) => this.hover(e), options);
    document.addEventListener('focusin', (e) => this.focus(e), options);
    for (const type of ['focusout', 'pointerdown', 'click', 'scroll']) {
      document.addEventListener(type, () => this.hide(), options);
    }
    document.documentElement.addEventListener('mouseleave', () => this.hide(), { signal });
    document.addEventListener('keydown', (e) => e.key === 'Escape' && this.hide(), options);
    inject(DestroyRef).onDestroy(() => {
      stopper.abort();
      this.hide();
    });
  }

  private hover(event: PointerEvent): void {
    const owner = findOwner(event);
    if (owner === this.owner) return;
    this.hide();
    this.owner = owner;
    // When tapping a button there is no time to read it, and it would get in the way.
    const touchedButton = event.pointerType === 'touch' && owner?.closest('a, button');
    if (!owner || touchedButton) return;
    this.timer = setTimeout(() => this.show(owner), DELAY);
  }

  private focus(event: FocusEvent): void {
    const owner = findOwner(event);
    if (!owner?.matches(':focus-visible')) return;
    this.hide();
    this.show(owner);
  }

  /** Until the mouse leaves the element and comes back. */
  private hide(): void {
    clearTimeout(this.timer);
    if (this.visible) this.element.hidePopover();
    this.visible = false;
  }

  private show(owner: Element): void {
    const text = owner.getAttribute('data-tooltip');
    if (!text || !owner.isConnected) return;
    this.owner = owner;
    this.element.textContent = text;
    this.element.showPopover();
    this.visible = true;

    const { left, top, bottom, width } = owner.getBoundingClientRect();
    const { offsetWidth, offsetHeight } = this.element;
    const maxX = document.documentElement.clientWidth - offsetWidth - GAP;
    const x = Math.max(GAP, Math.min(left + (width - offsetWidth) / 2, maxX));
    const fitsBelow = bottom + GAP + offsetHeight <= window.innerHeight;
    const y = fitsBelow ? bottom + GAP : top - GAP - offsetHeight;
    this.element.style.translate = `${x}px ${y}px`;
  }
}

function findOwner(event: Event): Element | undefined {
  const target = event.target;
  return (target instanceof Element && target.closest('[data-tooltip]')) || undefined;
}
