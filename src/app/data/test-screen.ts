import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

/** Uses a screen as a person does, in tests: by what its buttons and fields say. */
export class TestScreen<T> {
  readonly element: HTMLElement;
  readonly component: T;

  private constructor(private readonly fixture: ComponentFixture<T>) {
    this.element = fixture.nativeElement;
    this.component = fixture.componentInstance;
  }

  static async open<T>(
    component: Type<T>,
    inputs: Record<string, unknown> = {},
  ): Promise<TestScreen<T>> {
    const fixture = TestBed.createComponent(component);
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    const screen = new TestScreen(fixture);
    await screen.settle();
    for (const dialog of screen.element.querySelectorAll('dialog')) {
      // jsdom may lack them.
      dialog.showModal ??= () => (dialog.open = true);
      dialog.close ??= () => (dialog.open = false);
    }
    return screen;
  }

  /** Waits until what was started is done and drawn. */
  async settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    await this.fixture.whenStable();
    this.fixture.detectChanges();
  }

  /**
   * The button that says that, or is labelled so; with several, the first. If a dialog is open,
   * only its buttons can be used.
   */
  button(name: string): HTMLButtonElement {
    const buttons = [...(this.openDialog() ?? this.element).querySelectorAll('button')];
    const found =
      buttons.find((b) => (b.getAttribute('aria-label') ?? textOf(b)) === name) ??
      buttons.find((b) => textOf(b).startsWith(name));
    if (!found) throw new Error(`There is no button «${name}».`);
    return found;
  }

  async press(name: string): Promise<void> {
    this.button(name).click();
    await this.settle();
  }

  field(selector: string): HTMLInputElement {
    const found = this.element.querySelector<HTMLInputElement>(selector);
    if (!found) throw new Error(`There is no field «${selector}».`);
    return found;
  }

  /** Writes in a field, or chooses an option of a list by its value. */
  async write(selector: string, value: string): Promise<void> {
    const field = this.field(selector);
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    await this.settle();
  }

  /** Ticks or unticks the option with that text. */
  async choose(text: string): Promise<void> {
    const label = [...this.element.querySelectorAll('label')].find((l) => textOf(l) === text);
    const option = label?.querySelector('input');
    if (!option) throw new Error(`There is no option «${text}».`);
    option.click();
    await this.settle();
  }

  /** What is shown there; without a selector, everything. */
  text(selector?: string): string {
    const found = selector ? this.element.querySelector(selector) : this.element;
    return found ? textOf(found) : '';
  }

  /** What each of those says; without a selector, each row of the tables. */
  texts(selector = 'tbody tr'): string[] {
    return [...this.element.querySelectorAll(selector)].map(textOf);
  }

  /** The errors shown. */
  errors(): string[] {
    return [...this.element.querySelectorAll('.error')].map(textOf).filter(Boolean);
  }

  isOpen(): boolean {
    return !!this.openDialog();
  }

  private openDialog(): HTMLDialogElement | undefined {
    return [...this.element.querySelectorAll('dialog')].find((d) => d.open);
  }
}

/** What is seen in its own place, and not right after what is before it. */
const BLOCKS = 'td, th, dt, dd, div, p, li';

function textOf(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  for (const block of copy.querySelectorAll(BLOCKS)) block.append(' ');
  return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
}
