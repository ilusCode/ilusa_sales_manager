import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { IconButton } from '../../ui/icon-button';
import { NotificationsService } from '../../notifications/notifications.service';
import { download } from '../download';
import { loadLogo, LOGO } from '../logo';
import { createPdf } from '../pdf';
import { centered, Ticket } from '../ticket';

const MIME_TYPE = 'application/pdf';

/** Dialog with a receipt, to download or share it. Opened with `open(ticket)`. */
@Component({
  selector: 'app-receipt',
  imports: [IconButton],
  templateUrl: './receipt.html',
  styleUrl: './receipt.scss',
})
export class Receipt {
  private readonly notifications = inject(NotificationsService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly ticket = signal<Ticket | undefined>(undefined);
  protected readonly error = signal('');
  protected readonly logo = LOGO;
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

  protected async download(): Promise<void> {
    const ticket = this.ticket();
    if (!ticket) return;
    download(ticket.fileName, await pdfOf(ticket), MIME_TYPE);
    this.close();
    this.notifications.show(`Se descargó el comprobante ${ticket.subject}.`);
  }

  protected async share(): Promise<void> {
    const ticket = this.ticket();
    if (!ticket) return;
    this.error.set('');
    const file = new File([await pdfOf(ticket)], ticket.fileName, { type: MIME_TYPE });
    try {
      await navigator.share({ files: [file], title: ticket.title });
    } catch (error) {
      // AbortError: the share menu was closed without choosing anything.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      this.error.set('No se pudo compartir. Descárgalo y envíalo como archivo.');
    }
  }
}

/** With the logo or, if it could not be loaded, with the name. */
async function pdfOf(ticket: Ticket): Promise<Uint8Array<ArrayBuffer>> {
  const logo = await loadLogo();
  return createPdf(
    logo ? { ...ticket, logo } : { ...ticket, rows: [...centered('ILUSIA', true), ...ticket.rows] },
  );
}
