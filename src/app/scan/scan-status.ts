import { Component, input, output } from '@angular/core';
import { Icon } from '../icon';
import { ScanFeedback } from './scan-feedback';

/** A scanner types this fast, much faster than a person. */
const MAX_KEY_INTERVAL = 60;
/** Shorter codes are taken as typing. */
const MIN_CODE_LENGTH = 3;

/**
 * Shows what happened with the last code, and listens for the scanner even when no field has the
 * focus: it types the code and presses Enter.
 */
@Component({
  selector: 'app-scan-status',
  imports: [Icon],
  host: { '(document:keydown)': 'listen($event)' },
  template: `
    <p role="status">
      @if (feedback().message(); as m) {
        <span class="scan-status" [class.error]="!m.ok">
          <app-icon [name]="m.ok ? 'check' : 'alert'" />{{ m.text }}
        </span>
      }
    </p>
  `,
  styles: `
    p {
      margin: 0;
    }

    .scan-status {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: -0.25rem 0 1rem;
      color: var(--success);
      font-size: 0.95rem;

      &.error {
        color: var(--error);
      }
    }
  `,
})
export class ScanStatus {
  readonly feedback = input.required<ScanFeedback>();
  readonly scanned = output<string>();
  private code = '';
  private lastKey = 0;

  protected listen(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey || isEditable(event.target)) return;
    const now = event.timeStamp;
    const fast = now - this.lastKey <= MAX_KEY_INTERVAL;
    this.lastKey = now;
    if (event.key.length === 1) {
      this.code = (fast ? this.code : '') + event.key;
    } else if (event.key === 'Enter' && fast && this.code.length >= MIN_CODE_LENGTH) {
      // So the button that has the focus is not pressed.
      event.preventDefault();
      this.scanned.emit(this.code);
      this.code = '';
    }
  }
}

function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || !!target.closest('input, textarea, select'))
  );
}
