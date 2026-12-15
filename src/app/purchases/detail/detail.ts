import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, viewChild } from '@angular/core';
import { Dialog } from '../../ui/dialog';
import { BackLink } from '../../ui/back-link';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { CategoriesService } from '../../categories/categories.service';
import { Submission } from '../../data/submission';
import { Icon, IconName } from '../../icon';
import { ImagesService } from '../../images/images.service';
import { ProductImage } from '../../images/product-image/product-image';
import { InventoryService } from '../../inventory/inventory.service';
import { LabelRequest, Labels } from '../../inventory/labels/labels';
import { ProductName } from '../../product-name';
import { RowLink } from '../../row-link';
import { amount, countItems } from '../../sales/sale';
import { PurchaseLine } from '../purchase';
import { PurchasesService } from '../purchases.service';
import { Can } from '../../users/access';

@Component({
  selector: 'app-purchase-detail',
  imports: [
    Can,
    Dialog,
    BackLink,
    IconButton,
    Labels,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    Icon,
    ProductImage,
    ProductName,
    RouterLink,
    RowLink,
  ],
  templateUrl: './detail.html',
  styleUrl: '../../sales/detail/detail.scss',
})
export class PurchaseDetail {
  private readonly service = inject(PurchasesService);
  private readonly categories = inject(CategoriesService);
  private readonly inventory = inject(InventoryService);
  private readonly dialog = viewChild.required<Dialog>('dialog');
  protected readonly images = inject(ImagesService);

  readonly id = input.required<string>();
  protected readonly purchase = computed(() => this.service.get(this.id()));
  private readonly labels = viewChild.required(Labels);

  /** One for each piece received, of the products that still exist. */
  protected openLabels(): void {
    const purchase = this.purchase();
    if (!purchase) return;
    const requests = new Map<string, LabelRequest>();
    for (const { productId, quantity } of purchase.lines) {
      const product = this.inventory.get(productId);
      if (!product) continue;
      const previous = requests.get(productId)?.quantity ?? 0;
      requests.set(productId, { product, quantity: previous + quantity });
    }
    this.labels().open([...requests.values()], purchase.folio);
  }
  /** The products that keep it from being canceled. */
  protected readonly missing = computed(() => {
    const purchase = this.purchase();
    return purchase && !purchase.canceledAt ? this.service.missing(purchase) : [];
  });
  protected readonly countItems = countItems;
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;

  protected amount({ cost, quantity }: PurchaseLine): number {
    return amount({ price: cost, quantity });
  }

  /** Its category's icon, in case it has no image. */
  protected icon(productId: string): IconName {
    const product = this.inventory.get(productId);
    return product ? this.categories.icon(product.category) : 'tag';
  }

  protected exists(productId: string): boolean {
    return !!this.inventory.get(productId);
  }

  protected confirm(): void {
    this.error.set('');
    this.dialog().open();
  }

  protected close(): void {
    this.dialog().close();
  }

  protected async cancel(): Promise<void> {
    const action = () => this.service.cancel(this.id());
    if (await this.submission.run(action, 'cancelar')) this.close();
  }
}
