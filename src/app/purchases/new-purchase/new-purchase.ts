import { findByCode, Product, searchText } from '../../inventory/product';
import { ScanFeedback } from '../../scan/scan-feedback';
import { ScanStatus } from '../../scan/scan-status';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { EmptyState } from '../../ui/empty-state';
import { SearchInput } from '../../ui/search-input';
import { BackLink } from '../../ui/back-link';
import { IconButton } from '../../ui/icon-button';
import { Router, RouterLink } from '@angular/router';
import { CategoriesService } from '../../categories/categories.service';
import { Submission } from '../../data/submission';
import { Icon } from '../../icon';
import { ImagesService } from '../../images/images.service';
import { ProductImage } from '../../images/product-image/product-image';
import { InventoryService } from '../../inventory/inventory.service';
import { Pagination } from '../../pagination/pagination';
import { Paginator } from '../../pagination/paginator';
import { ProductName } from '../../product-name';
import { countItems } from '../../sales/sale';
import { normalize } from '../../text';
import { PurchaseDraft } from '../purchase-draft.service';
import { PurchasesService } from '../purchases.service';

@Component({
  selector: 'app-new-purchase',
  imports: [
    EmptyState,
    SearchInput,
    BackLink,
    IconButton,
    ScanStatus,
    CurrencyPipe,
    DecimalPipe,
    Icon,
    Pagination,
    ProductImage,
    ProductName,
    RouterLink,
  ],
  templateUrl: './new-purchase.html',
  styleUrls: ['../../sales/new-sale/new-sale.scss', './new-purchase.scss'],
})
export class NewPurchase {
  private readonly service = inject(PurchasesService);
  private readonly router = inject(Router);
  private readonly products = inject(InventoryService).products;
  protected readonly draft = inject(PurchaseDraft);
  protected readonly categories = inject(CategoriesService);
  protected readonly images = inject(ImagesService);
  protected readonly suppliers = this.service.suppliers;

  protected readonly search = signal('');
  protected readonly scan = new ScanFeedback();
  /** The ones with the least stock go first, since they are the ones usually bought. */
  protected readonly filtered = computed(() => {
    const text = normalize(this.search());
    return this.products()
      .filter((p) => !text || searchText(p).includes(text))
      .sort(
        (a, b) =>
          a.stock - a.minStock - (b.stock - b.minStock) ||
          a.name.localeCompare(b.name, 'es', { numeric: true }),
      );
  });
  protected readonly paginator = new Paginator(this.filtered, () => this.search());

  protected readonly items = computed(() =>
    countItems(this.draft.lines().filter((l) => !l.quantityError)),
  );
  private readonly submission = new Submission();
  protected readonly error = this.submission.error;
  protected readonly canSave = computed(
    () =>
      !this.submission.inProgress() && this.draft.valid() && this.draft.supplier().trim() !== '',
  );

  /** With Enter in the search: by its barcode or SKU, or the only one found. */
  protected addFromSearch(): void {
    const text = this.search().trim();
    if (!text) return;
    const matches = this.filtered();
    const product =
      findByCode(this.products(), text) ?? (matches.length === 1 ? matches[0] : undefined);
    if (product) {
      this.addScanned(product);
      this.search.set('');
    } else if (!matches.length) {
      this.scan.failed(`No hay ningún producto con el código ${text}.`);
    }
  }

  /** What the scanner read while no field had the focus. */
  protected addCode(code: string): void {
    const product = findByCode(this.products(), code);
    if (product) this.addScanned(product);
    else this.scan.failed(`No hay ningún producto con el código ${code}.`);
  }

  private addScanned(product: Product): void {
    this.draft.add(product);
    this.scan.added(product, this.draft.quantity(product.id), 'la entrada');
  }

  protected isNumber(value: number): boolean {
    return !Number.isNaN(value);
  }

  protected clear(): void {
    this.draft.clear();
    this.error.set('');
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) return;
    const action = async () => {
      const { id } = await this.service.record({
        supplier: this.draft.supplier(),
        paidWithCash: this.draft.paidWithCash(),
        lines: this.draft.lines().map(({ product, quantity, cost }) => ({
          productId: product.id,
          quantity,
          cost,
        })),
      });
      this.draft.clear();
      void this.router.navigate(['/inventory/purchases', id], { replaceUrl: true });
    };
    await this.submission.run(action, 'registrar la entrada');
  }
}
