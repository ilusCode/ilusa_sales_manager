import { Directive, ElementRef, inject } from '@angular/core';

/** Clicking anywhere on the row follows its first link, if it has any. */
@Directive({
  selector: 'tr[appRowLink]',
  host: { class: 'row-link', '(click)': 'follow($event)' },
})
export class RowLink {
  private readonly row = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected follow(event: MouseEvent): void {
    // Its other links and buttons do their own thing.
    if ((event.target as Element).closest('a, button')) return;
    // The user is selecting text, such as to copy it.
    if (getSelection()?.toString()) return;
    const { ctrlKey, metaKey, shiftKey } = event;
    this.row
      .querySelector('a')
      ?.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey, metaKey, shiftKey }),
      );
  }
}
