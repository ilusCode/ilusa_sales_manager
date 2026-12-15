import { ReservationsService } from '../../orders/reservations.service';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, signal, viewChild } from '@angular/core';
import { EmptyState } from '../../ui/empty-state';
import { SearchInput } from '../../ui/search-input';
import { IconButton } from '../../ui/icon-button';
import { RouterLink } from '@angular/router';
import { CategoriesService } from '../../categories/categories.service';
import { CreateCategory } from '../../categories/create-category/create-category';
import { normalize } from '../../text';
import { Icon, IconName } from '../../icon';
import { ProductImage } from '../../images/product-image/product-image';
import { ImagesService } from '../../images/images.service';
import { ProductName } from '../../product-name';
import { Pagination } from '../../pagination/pagination';
import { Paginator } from '../../pagination/paginator';
import { RowLink } from '../../row-link';
import { DownloadInventory } from '../download-inventory/download-inventory';
import { DeleteProduct } from '../delete-product/delete-product';
import { InventoryTabs } from '../tabs/tabs';
import { InventoryService } from '../inventory.service';
import { Labels } from '../labels/labels';
import { hasLowStock, searchText } from '../product';
import { Can } from '../../users/access';

type Column = 'name' | 'sku' | 'category' | 'price' | 'stock';

@Component({
  selector: 'app-product-list',
  imports: [
    Can,
    EmptyState,
    SearchInput,
    IconButton,
    CreateCategory,
    CurrencyPipe,
    DecimalPipe,
    DownloadInventory,
    DeleteProduct,
    Icon,
    InventoryTabs,
    Labels,
    ProductImage,
    ProductName,
    Pagination,
    RouterLink,
    RowLink,
  ],
  templateUrl: './list.html',
  styleUrl: './list.scss',
})
export class ProductList {
  protected readonly products = inject(InventoryService).products;
  protected readonly reservations = inject(ReservationsService);
  protected readonly images = inject(ImagesService);
  protected readonly search = signal('');
  protected readonly category = signal('');
  /** From the URL: whether to start with only the ones with low stock. */
  readonly low = input<string>();
  protected readonly onlyLow = linkedSignal(() => !!this.low());
  protected readonly lowStock = hasLowStock;

  private readonly categoriesService = inject(CategoriesService);
  protected readonly categories = this.categoriesService.names;

  protected readonly columns: { key: Column; name: string; numeric?: boolean }[] = [
    { key: 'name', name: 'Producto' },
    { key: 'sku', name: 'SKU' },
    { key: 'category', name: 'Categoría' },
    { key: 'price', name: 'Precio', numeric: true },
    { key: 'stock', name: 'Existencia', numeric: true },
  ];
  protected readonly order = signal<{ column: Column; descending: boolean }>({
    column: 'name',
    descending: false,
  });

  protected readonly filtered = computed(() => {
    const text = normalize(this.search());
    const category = this.category();
    const { column, descending } = this.order();
    const direction = descending ? -1 : 1;
    return this.products()
      .filter(
        (p) =>
          (!text || searchText(p).includes(text)) &&
          (!category || p.category === category) &&
          (!this.onlyLow() || hasLowStock(p)),
      )
      .sort((a, b) => compare(a[column], b[column]) * direction || compare(a.name, b.name));
  });

  protected readonly paginator = new Paginator(this.filtered, () => [
    this.search(),
    this.category(),
    this.onlyLow(),
    this.order(),
  ]);

  /** The first click sorts ascending; the next ones reverse the order. */
  protected sortBy(column: Column): void {
    this.order.update((o) => ({
      column,
      descending: o.column === column && !o.descending,
    }));
  }

  protected sortDirection(column: Column): 'ascending' | 'descending' | null {
    const order = this.order();
    if (order.column !== column) return null;
    return order.descending ? 'descending' : 'ascending';
  }

  protected categoryIcon(name: string): IconName {
    return this.categoriesService.icon(name);
  }

  private readonly labels = viewChild.required(Labels);

  /** For the products in the list, one for each piece there is. */
  protected openLabels(): void {
    const products = this.filtered();
    this.labels().open(
      products.map((product) => ({ product, quantity: product.stock })),
      'inventario',
    );
  }

  protected clearFilters(): void {
    this.search.set('');
    this.category.set('');
    this.onlyLow.set(false);
  }
}

function compare(a: string | number, b: string | number): number {
  return typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), 'es', { numeric: true });
}
