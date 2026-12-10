import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CategoriesService } from '../../categories/categories.service';
import { phoneText } from '../../customers/customer';
import { CustomersService } from '../../customers/customers.service';
import { Submission } from '../../data/submission';
import { DiscountsService } from '../../discounts/discounts.service';
import { Icon } from '../../icon';
import { ImagesService } from '../../images/images.service';
import { ProductImage } from '../../images/product-image/product-image';
import { InventoryService } from '../../inventory/inventory.service';
import { Pagination } from '../../pagination/pagination';
import { Paginator } from '../../pagination/paginator';
import { ProductName } from '../../product-name';
import { countItems, PAYMENT_METHODS, PaymentMethod } from '../../sales/sale';
import { normalize } from '../../text';
import { Today } from '../../today.service';
import { isOpen } from '../order';
import { OrderDraft } from '../order-draft.service';
import { OrderInput, OrdersService } from '../orders.service';

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, 'es', { numeric: true });

/** To put together a new order, or to change one that has not been delivered. */
@Component({
  selector: 'app-order-form',
  imports: [CurrencyPipe, DecimalPipe, Icon, Pagination, ProductImage, ProductName, RouterLink],
  templateUrl: './form.html',
  styleUrls: ['../../sales/new-sale/new-sale.scss', './form.scss'],
})
export class OrderForm implements OnInit {
  private readonly service = inject(OrdersService);
  private readonly router = inject(Router);
  private readonly products = inject(InventoryService).products;
  private readonly allCustomers = inject(CustomersService).customers;
  private readonly allDiscounts = inject(DiscountsService);
  protected readonly draft = inject(OrderDraft);
  protected readonly categories = inject(CategoriesService);
  protected readonly images = inject(ImagesService);
  protected readonly today = inject(Today).day;

  /** Comes from the route; without an id a new order is added. */
  readonly id = input<string>();
  protected readonly notFound = computed(() => {
    const id = this.id();
    const order = id && this.service.get(id);
    return !!id && (!order || !isOpen(order));
  });

  protected readonly search = signal('');
  protected readonly category = signal('');
  protected readonly filtered = computed(() => {
    const text = normalize(this.search());
    const category = this.category();
    return this.products()
      .filter(
        (p) =>
          (!text || normalize(`${p.name} ${p.sku}`).includes(text)) &&
          (!category || p.category === category),
      )
      .sort(byName);
  });
  protected readonly paginator = new Paginator(this.filtered, () => [
    this.search(),
    this.category(),
  ]);

  /** Includes the one it was ordered by, even if it was removed later. */
  protected readonly customers = computed(() => {
    const customers = [...this.allCustomers()];
    const original = this.draft.original()?.customer;
    const removed = original && !customers.some((c) => c.id === original.id);
    return [...customers, ...(removed ? [{ ...original, phone: '' }] : [])].sort(byName);
  });
  /** Includes the one it already has, even if it can no longer be used in new orders. */
  protected readonly discounts = computed(() => {
    const current: { id: string; name: string }[] = this.allDiscounts.current();
    const original = this.draft.original()?.discount;
    const ended = original && !current.some((d) => d.id === original.id);
    return [...current, ...(ended ? [original] : [])].sort(byName);
  });
  protected readonly phoneText = phoneText;

  protected readonly paymentMethods = Object.entries(PAYMENT_METHODS) as [PaymentMethod, string][];
  protected readonly items = computed(() => countItems(this.draft.lines().filter((l) => !l.error)));
  protected readonly dateError = computed(() => {
    const day = this.draft.deliveryDate();
    return day && day < this.today() && day !== this.draft.original()?.deliveryDate
      ? 'Elige hoy o un día posterior.'
      : '';
  });
  private readonly submission = new Submission();
  protected readonly error = this.submission.error;
  protected readonly canSave = computed(
    () =>
      !this.submission.inProgress() &&
      this.draft.valid() &&
      !!this.draft.customer() &&
      !this.dateError() &&
      !this.draft.depositError() &&
      !this.draft.excess(),
  );

  ngOnInit(): void {
    const id = this.id();
    const order = id && this.service.get(id);
    if (order) this.draft.load(order);
  }

  /** To add with Enter or a barcode scanner: exact SKU or only result. */
  protected addFromSearch(): void {
    const sku = normalize(this.search());
    const matches = this.filtered();
    const product =
      matches.find((p) => normalize(p.sku) === sku) ??
      (matches.length === 1 ? matches[0] : undefined);
    if (!sku || !product) return;
    this.draft.add(product.id);
    this.search.set('');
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
    const { draft } = this;
    const input: OrderInput = {
      customerId: draft.customerId(),
      lines: draft.lines().map(({ productId, quantity }) => ({ productId, quantity })),
      total: draft.total(),
      discountId: draft.discount()?.id,
      deliveryDate: draft.deliveryDate() || undefined,
      notes: draft.notes(),
    };
    const amount = draft.deposit();
    const deposit = this.isNumber(amount)
      ? { amount, paymentMethod: draft.depositMethod() }
      : undefined;
    const action = async () => {
      let id = this.id();
      if (id) await this.service.update(id, input);
      else {
        id = (await this.service.record(input, deposit)).id;
        draft.clear();
      }
      this.router.navigate(['/orders', id], { replaceUrl: true });
    };
    await this.submission.run(action, this.id() ? 'guardar' : 'registrar el pedido');
  }
}
