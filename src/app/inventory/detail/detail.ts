import { ReservationsService } from '../../orders/reservations.service';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { BackLink } from '../../ui/back-link';
import { IconButton } from '../../ui/icon-button';
import { Router, RouterLink } from '@angular/router';
import { CategoriesService } from '../../categories/categories.service';
import { Icon } from '../../icon';
import { Gallery } from '../../images/gallery/gallery';
import { ImagesService } from '../../images/images.service';
import { ProductName } from '../../product-name';
import { DeleteProduct } from '../delete-product/delete-product';
import { InventoryService } from '../inventory.service';
import { Labels } from '../labels/labels';
import { hasLowStock } from '../product';
import { Can } from '../../users/access';

@Component({
  selector: 'app-product-detail',
  imports: [
    Can,
    BackLink,
    IconButton,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    DeleteProduct,
    Gallery,
    Icon,
    Labels,
    ProductName,
    RouterLink,
  ],
  templateUrl: './detail.html',
  styleUrl: './detail.scss',
})
export class ProductDetail {
  private readonly inventory = inject(InventoryService);
  protected readonly reservations = inject(ReservationsService);
  private readonly router = inject(Router);
  protected readonly categories = inject(CategoriesService);
  protected readonly images = inject(ImagesService);
  readonly id = input.required<string>();
  protected readonly product = computed(() => this.inventory.get(this.id()));
  protected readonly lowStock = hasLowStock;
  protected readonly removed = signal(false);

  protected onDeleted(): void {
    // Avoids showing "not found" while the list opens.
    this.removed.set(true);
    void this.router.navigate(['/inventory'], { replaceUrl: true });
  }
}
