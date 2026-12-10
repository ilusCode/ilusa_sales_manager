import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Icon } from '../../icon';
import { NotificationsService } from '../../notifications/notifications.service';
import { download } from '../download';
import { createPdf } from '../pdf';
import { Ticket } from '../ticket';

const MIME_TYPE = 'application/pdf';

/** Dialog with a receipt, to download or share it. Opened with `open(ticket)`. */
@Component({
  selector: 'app-receipt',
  imports: [Icon],
  templateUrl: './receipt.html',
  styleUrl: './receipt.scss',
})
export class Receipt {
  private readonly notifications = inject(NotificationsService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly ticket = signal<Ticket | undefined>(undefined);
  protected readonly error = signal('');
  /** Not every browser allows sharing files. */
  protected readonly canShareFiles = !!navigator.canShare?.({
    files: [new File([''], 'comprobante.pdf', { type: MIME_TYPE })],
  });

  open(ticket: Ticket): void {
    this.ticket.set(ticket);
    this.error.set('');
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected download(): void {
    const ticket = this.ticket();
    if (!ticket) return;
    download(ticket.fileName, createPdf(ticket), MIME_TYPE);
    this.close();
    this.notifications.show(`Se descargó el comprobante ${ticket.subject}.`);
  }

  protected async share(): Promise<void> {
    const ticket = this.ticket();
    if (!ticket) return;
    this.error.set('');
    const file = new File([createPdf(ticket)], ticket.fileName, { type: MIME_TYPE });
    try {
      await navigator.share({ files: [file], title: ticket.title });
    } catch (error) {
      // AbortError: the share menu was closed without choosing anything.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      this.error.set('No se pudo compartir. Descárgalo y envíalo como archivo.');
    }
  }
}
