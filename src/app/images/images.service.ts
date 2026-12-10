import { computed, inject, Injectable } from '@angular/core';
import { Store } from '../data/store.service';
import { Api, fileUrl } from '../data/api';
import { HistoryService } from '../history/history.service';
import type { Product } from '../inventory/product';

export const MAX_IMAGES = 5;

/** A product's images; the first one is the main one. */
export interface ProductImages {
  /** The product's id. */
  id: string;
  /** The ids of its images. */
  files: string[];
}

export interface Picture {
  /** URL to display it. */
  url: string;
  /** Its id, if it is already saved. */
  file?: string;
  /** Its content, if it is not saved yet. */
  data?: Blob;
}

const NO_PICTURES: readonly Picture[] = [];

@Injectable({ providedIn: 'root' })
export class ImagesService {
  private readonly store = inject(Store);
  private readonly api = inject(Api);
  private readonly history = inject(HistoryService);
  private readonly saved = this.store.list('images');
  private readonly images = computed(
    () =>
      new Map(
        this.saved().map(({ id, files }) => [
          id,
          files.map((file): Picture => ({ file, url: fileUrl(file) })),
        ]),
      ),
  );

  /** URL of the main image. */
  url(productId: string): string | undefined {
    return this.of(productId)[0]?.url;
  }

  of(productId: string | undefined): readonly Picture[] {
    return (productId && this.images().get(productId)) || NO_PICTURES;
  }

  /** Replaces the product's images with these. */
  async update(product: Product, newPictures: readonly Picture[]): Promise<void> {
    if (newPictures.length > MAX_IMAGES) throw new Error('Too many images.');
    if (!this.of(product.id).length && !newPictures.length) return;
    const files = await Promise.all(
      newPictures.map((image) => image.file ?? this.api.upload(image.data!)),
    );
    await this.store.save(() => {
      const before = this.of(product.id).length;
      const after = files.length;
      this.remove(product.id);
      if (after) {
        this.store.put('images', [...this.saved(), { id: product.id, files }]);
      }
      this.history.record({
        type: after ? 'image' : 'imageRemoved',
        name: product.name,
        sku: product.sku,
        productId: product.id,
        changes: before === after ? [] : [{ field: 'images', before, after }],
      });
    });
  }

  /** Removes a product's images. Used inside `Store.save`. */
  remove(productId: string): void {
    this.store.put(
      'images',
      this.saved().filter((i) => i.id !== productId),
    );
  }
}

/** An image that is not saved yet. */
export function createPicture(data: Blob): Picture {
  return { data, url: URL.createObjectURL(data) };
}
