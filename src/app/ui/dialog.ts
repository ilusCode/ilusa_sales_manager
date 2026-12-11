import { Component, ElementRef, input, viewChild } from '@angular/core';
import { IconButton } from './icon-button';

let lastId = 0;

/**
 * Modal window with its title and the X to close it; what goes inside is projected. Opened with
 * `open()`. Its look is in the global styles; `--dialog-width` changes its width.
 */
@Component({
  selector: 'app-dialog',
  imports: [IconButton],
  template: `
    <dialog
      #dialog
      [attr.aria-labelledby]="titleId"
      [attr.aria-describedby]="describedBy() ?? null"
    >
      <h2 [id]="titleId">{{ heading() }}</h2>
      <button appIconButton icon="close" tooltip="Cerrar" class="close" (click)="close()"></button>
      <ng-content />
    </dialog>
  `,
})
export class Dialog {
  readonly heading = input.required<string>();
  /** Id of the text that explains it, if any. */
  readonly describedBy = input<string>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly titleId = `dialog-title-${++lastId}`;

  open(): void {
    this.dialog().nativeElement.showModal();
  }

  close(): void {
    this.dialog().nativeElement.close();
  }
}
