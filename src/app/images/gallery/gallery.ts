import { Component, computed, input, linkedSignal } from '@angular/core';
import { Icon, IconName } from '../../icon';
import { ProductImage } from '../product-image/product-image';
import type { Picture } from '../images.service';

/** Minimum distance, in pixels, for a swipe to switch images. */
const MIN_SWIPE = 40;

/** Large product image; if there are several, browse them with arrows, thumbnails or swipes. */
@Component({
  selector: 'app-gallery',
  imports: [Icon, ProductImage],
  templateUrl: './gallery.html',
  styleUrl: './gallery.scss',
  host: {
    '(keydown.arrowLeft)': 'move(-1)',
    '(keydown.arrowRight)': 'move(1)',
  },
})
export class Gallery {
  readonly images = input.required<readonly Picture[]>();
  readonly icon = input.required<IconName>();
  readonly name = input.required<string>();
  /** Goes back to the main one when the images change. */
  protected readonly selected = linkedSignal({ source: this.images, computation: () => 0 });
  protected readonly hasMultiple = computed(() => this.images().length > 1);

  private startX: number | null = null;

  /** After the last one comes the first, and vice versa. */
  protected move(steps: number): void {
    const total = this.images().length;
    if (total) this.selected.update((i) => (i + steps + total) % total);
  }

  protected startSwipe(event: PointerEvent): void {
    this.startX = event.isPrimary ? event.clientX : null;
  }

  protected endSwipe(event: PointerEvent): void {
    if (this.startX === null) return;
    const distance = event.clientX - this.startX;
    this.startX = null;
    if (Math.abs(distance) >= MIN_SWIPE) this.move(distance < 0 ? 1 : -1);
  }

  protected cancelSwipe(): void {
    this.startX = null;
  }
}
