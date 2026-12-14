import { ReservationsService } from '../../orders/reservations.service';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { IconButton } from '../../ui/icon-button';
import { CategoriesService } from '../../categories/categories.service';
import { Submission } from '../../data/submission';
import { IconName } from '../../icon';
import { ProductImage } from '../../images/product-image/product-image';
import { ImagesService } from '../../images/images.service';
import { InventoryService } from '../../inventory/inventory.service';
import { ProductName } from '../../product-name';
import {
  discountText,
  amount,
  amountPaid,
  balance,
  checkQuantity,
  countItems,
  Sale,
  subtract,
  unitPrice,
} from '../sale';
import { SalesService } from '../sales.service';

/** Changes the quantities of a pending sale or takes products off it; nothing until saved. */
@Component({
  selector: 'app-edit-products',
  imports: [IconButton, CurrencyPipe, DecimalPipe, ProductImage, ProductName],
  templateUrl: './edit-products.html',
  styleUrl: './edit-products.scss',
})
export class EditProducts implements OnInit {
  protected readonly unitPrice = unitPrice;
  protected readonly discountText = discountText;
  private readonly sales = inject(SalesService);
  private readonly categories = inject(CategoriesService);
  private readonly inventory = inject(InventoryService);
  private readonly reservations = inject(ReservationsService);
  protected readonly images = inject(ImagesService);

  readonly sale = input.required<Sale>();
  readonly done = output();

  /** By product; the ones taken off are missing. */
  private readonly quantities = signal<ReadonlyMap<string, number>>(new Map());
  protected readonly revised = computed(() => this.sales.revise(this.sale(), this.quantities()));
  protected readonly lines = computed(() =>
    this.revised().lines.map((line) => {
      const product = this.inventory.get(line.productId);
      // What the sale already has can be kept, besides what is left and not put aside.
      const sold = this.sale().lines.find((l) => l.productId === line.productId)?.quantity ?? 0;
      const available = product ? this.reservations.available(product) : 0;
      const max = sold + available;
      const error = checkQuantity(line.quantity, max, (product?.stock ?? 0) - available);
      const icon: IconName = product ? this.categories.icon(product.category) : 'tag';
      return { ...line, max, icon, error, amount: error ? 0 : amount(line) };
    }),
  );
  protected readonly valid = computed(() => this.lines().every((l) => !l.error));
  protected readonly paid = computed(() => amountPaid(this.sale()));
  /** Why it cannot be saved, when the quantities are fine. */
  protected readonly problem = computed<'' | 'paid' | 'zero'>(() => {
    if (!this.valid()) return '';
    if (balance(this.revised()) < 0) return 'paid';
    return this.revised().total > 0 ? '' : 'zero';
  });

  protected readonly balance = balance;
  protected readonly countItems = countItems;
  protected readonly subtract = subtract;
  protected readonly submission = new Submission();

  ngOnInit(): void {
    this.quantities.set(new Map(this.sale().lines.map((l) => [l.productId, l.quantity])));
  }

  protected change(productId: string, quantity: number): void {
    this.submission.error.set('');
    this.quantities.update((q) => new Map(q).set(productId, quantity));
  }

  protected remove(productId: string): void {
    this.submission.error.set('');
    this.quantities.update((q) => new Map([...q].filter(([id]) => id !== productId)));
  }

  protected isNumber(value: number): boolean {
    return !Number.isNaN(value);
  }

  protected async save(): Promise<void> {
    if (!this.valid() || this.problem()) return;
    const action = () =>
      this.sales.updateProducts(this.sale().id, this.quantities(), this.revised().total);
    if (await this.submission.run(action)) this.done.emit();
  }
}
