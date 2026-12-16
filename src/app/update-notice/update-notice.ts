import { Component, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { Api } from '../data/api';
import { Icon } from '../icon';
import { RELOAD } from '../reload';
import { Dialog } from '../ui/dialog';
import { VERSION } from '../version';

/**
 * Asks before updating when the service has another version of the app than the one that is open.
 * It looks every time the live notices connect: on opening, on coming back to the app, and when
 * the service starts again, which is how a new version arrives.
 */
@Component({
  selector: 'app-update-notice',
  imports: [Dialog, Icon],
  templateUrl: './update-notice.html',
})
export class UpdateNotice {
  private readonly api = inject(Api);
  private readonly reload = inject(RELOAD);
  private readonly dialog = viewChild.required<Dialog>('dialog');

  protected readonly current = VERSION;
  /** The last version it asked about: it asks only once for each. */
  protected readonly latest = signal(VERSION);
  protected readonly updating = signal(false);

  constructor() {
    effect(() => {
      if (this.api.connections()) untracked(() => void this.check());
    });
  }

  private async check(): Promise<void> {
    // Without an answer, it looks again the next time it connects.
    const version = await this.api.version().catch(() => VERSION);
    if (version === VERSION || version === this.latest()) return;
    this.latest.set(version);
    this.dialog().close();
    this.dialog().open();
  }

  protected update(): void {
    this.updating.set(true);
    this.reload();
  }
}
