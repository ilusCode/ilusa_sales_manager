import { signal } from '@angular/core';
import { truncate } from '../text';

export interface ScanMessage {
  text: string;
  ok: boolean;
}

/** How long the product that was just added stays highlighted. */
const HIGHLIGHT_TIME = 1500;

/** Tells what happened with the last product added by its code. */
export class ScanFeedback {
  readonly message = signal<ScanMessage | undefined>(undefined);
  /** The product that was just added. */
  readonly highlighted = signal<string | undefined>(undefined);
  private timer: ReturnType<typeof setTimeout> | undefined;

  added({ id, name }: { id: string; name: string }, quantity: number, where: string): void {
    this.message.set({
      text: `Se agregó «${truncate(name, 40)}». Llevas ${quantity} en ${where}.`,
      ok: true,
    });
    this.highlighted.set(id);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.highlighted.set(undefined), HIGHLIGHT_TIME);
  }

  failed(text: string): void {
    this.message.set({ text, ok: false });
  }

  clear(): void {
    this.message.set(undefined);
  }
}
