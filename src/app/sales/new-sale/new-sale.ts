import { ReservationsService } from '../../orders/reservations.service';
import { findByCode, Product, searchText } from '../../inventory/product';
import { ScanFeedback } from '../../scan/scan-feedback';
import { ScanStatus } from '../../scan/scan-status';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, LOCALE_ID, signal } from '@angular/core';
import { EmptyState } from '../../ui/empty-state';
import { SearchInput } from '../../ui/search-input';
import { BackLink } from '../../ui/back-link';
import { IconButton } from '../../ui/icon-button';
import { Router, RouterLink } from '@angular/router';
import { CategoriesService } from '../../categories/categories.service';
import { phoneText } from '../../customers/customer';
import { CustomersService } from '../../customers/customers.service';
import { Submission } from '../../data/submission';
import { valueText } from '../../discounts/discount';
import { DiscountsService } from '../../discounts/discounts.service';
import { Icon } from '../../icon';
import { ProductImage } from '../../images/product-image/product-image';
import { ImagesService } from '../../images/images.service';
import { ProductName } from '../../product-name';
import { InventoryService } from '../../inventory/inventory.service';
import { Pagination } from '../../pagination/pagination';
import { Paginator } from '../../pagination/paginator';
import { normalize, truncate } from '../../text';
import { Today } from '../../today.service';
import { CartService } from '../cart.service';
import {
  CHARGE_METHODS,
  ChargeMethod,
  leftToPay,
  newRows,
  paidNowOf,
  SplitPayment,
  splitProblem,
} from '../split-payment/split-payment';
import { countItems, subtract, sum, NO_CUSTOMER } from '../sale';
import { installmentPlan, MAX_INSTALLMENTS } from '../installments';
import { SaleInput, SalesService } from '../sales.service';
import { OrdersService } from '../../orders/orders.service';
import { Can } from '../../users/access';

@Component({
  selector: 'app-new-sale',
  imports: [
    Can,
    EmptyState,
    SearchInput,
    BackLink,
    IconButton,
    ScanStatus,
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    Icon,
    ProductImage,
    ProductName,
    Pagination,
    RouterLink,
    SplitPayment,
  ],
  templateUrl: './new-sale.html',
  styleUrl: './new-sale.scss',
})
export class NewSale {
  private readonly sales = inject(SalesService);
  private readonly orders = inject(OrdersService);
  private readonly router = inject(Router);
  private readonly products = inject(InventoryService).products;
  protected readonly cart = inject(CartService);
  protected readonly reservations = inject(ReservationsService);
  protected readonly categories = inject(CategoriesService);
  private readonly discountsService = inject(DiscountsService);
  protected readonly locale = inject(LOCALE_ID);
  protected readonly images = inject(ImagesService);

  private readonly submission = new Submission();

  protected readonly search = signal('');
  protected readonly scan = new ScanFeedback();
  protected readonly category = signal('');
  /** Out-of-stock products go last. */
  protected readonly filtered = computed(() => {
    const text = normalize(this.search());
    const category = this.category();
    return this.products()
      .filter(
        (p) => (!text || searchText(p).includes(text)) && (!category || p.category === category),
      )
      .sort(
        (a, b) =>
          Number(this.reservations.available(a) === 0) -
            Number(this.reservations.available(b) === 0) ||
          a.name.localeCompare(b.name, 'es', { numeric: true }),
      );
  });
  protected readonly paginator = new Paginator(this.filtered, () => [
    this.search(),
    this.category(),
  ]);

  private readonly customersService = inject(CustomersService);
  protected readonly customers = computed(() =>
    [...this.customersService.customers()].sort((a, b) =>
      a.name.localeCompare(b.name, 'es', { numeric: true }),
    ),
  );
  protected readonly noCustomer = NO_CUSTOMER;
  protected readonly phoneText = phoneText;

  protected readonly discounts = computed(() =>
    this.discountsService
      .current()
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true })),
  );
  /** The selected one, if it discounts nothing in this sale. */
  protected readonly unusableDiscount = computed(() =>
    this.cart.discount()
      ? undefined
      : this.discounts().find((d) => d.id === this.cart.discountId()),
  );
  protected readonly valueText = valueText;

  protected readonly paymentMethods = Object.entries(CHARGE_METHODS) as [ChargeMethod, string][];
  protected readonly paymentMethod = this.cart.paymentMethod;
  protected readonly pending = computed(() => this.paymentMethod() === 'pending');
  protected readonly today = inject(Today).day;
  protected readonly dueDateError = computed(() => {
    const day = this.cart.dueDate();
    return this.pending() && !this.plan().length && day && day < this.today()
      ? 'Elige hoy o un día posterior.'
      : '';
  });
  protected readonly deliveryDateError = computed(() => {
    const day = this.cart.deliveryDate();
    return this.cart.later() && day && day < this.today() ? 'Elige hoy o un día posterior.' : '';
  });
  protected readonly received = signal(Number.NaN);
  /** Negative if the payment falls short; `null` if it was not entered. */
  protected readonly changeDue = computed(() =>
    this.paymentMethod() === 'cash' && this.isNumber(this.received())
      ? subtract(this.received(), this.cart.total())
      : null,
  );
  /** What is wrong with the amounts of a combined payment, or of what is paid now. */
  protected readonly splitProblem = computed(() => {
    const [method, rows, total] = [this.paymentMethod(), this.cart.split(), this.cart.total()];
    if (method === 'combined') return splitProblem(rows, total, 'combined');
    if (method === 'pending' && paidNowOf(rows).length) return splitProblem(rows, total, 'partial');
    return '';
  });
  /** What is left owed of a pending sale, after what is paid now. */
  protected readonly owedLater = computed(() =>
    this.splitProblem() ? this.cart.total() : leftToPay(this.cart.split(), this.cart.total()),
  );
  protected readonly installmentOptions = Array.from({ length: MAX_INSTALLMENTS }, (_, i) => i + 1);
  /** The monthly payments what is left owed is split into; empty if it is paid at once. */
  protected readonly plan = computed(() => {
    const months = this.cart.installments();
    if (!this.pending() || this.cart.later() || months < 2 || !(this.owedLater() > 0)) return [];
    return installmentPlan(this.owedLater(), months, this.today());
  });
  /**
   * When a part is handed over later: what is paid now goes first to what is taken, and the rest of
   * the order is charged when it is delivered.
   */
  protected readonly breakdown = computed(() => {
    const [total, taken] = [this.cart.total(), this.cart.handedTotal()];
    const method = this.paymentMethod();
    const paid =
      method !== 'pending'
        ? total
        : this.splitProblem()
          ? 0
          : sum(paidNowOf(this.cart.split()).map((p) => p.amount));
    const rest = subtract(total, taken);
    const extra = Math.max(0, subtract(paid, taken));
    return {
      taken,
      rest,
      paid,
      owedNow: Math.max(0, subtract(taken, paid)),
      onDelivery: subtract(rest, extra),
    };
  });
  protected readonly items = computed(() => countItems(this.cart.lines().filter((l) => !l.error)));
  protected readonly canCheckout = computed(
    () =>
      !this.submission.inProgress() &&
      this.cart.valid() &&
      (this.changeDue() ?? 0) >= 0 &&
      !this.dueDateError() &&
      !this.deliveryDateError() &&
      !this.splitProblem() &&
      (!this.cart.later() || !!this.cart.customer()) &&
      (!this.pending() || (!!this.cart.customer() && this.cart.total() > 0)),
  );
  protected readonly error = this.submission.error;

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
    const quantity = this.cart.quantity(product.id) || 0;
    const available = this.reservations.available(product);
    if (!this.cart.canAdd(product)) {
      const name = `«${truncate(product.name, 40)}»`;
      this.scan.failed(
        available
          ? `Solo hay ${available} de ${name} y ya están en la venta.`
          : product.stock
            ? `Lo que hay de ${name} está apartado para pedidos.`
            : `${name} está agotado.`,
      );
      return;
    }
    this.cart.add(product);
    this.scan.added(product, quantity + 1, 'la venta');
  }

  /** Shows the field for the discount of that product, or removes it. */
  protected toggleDiscount(productId: string): void {
    const shown = this.cart.hasDiscount(productId);
    this.cart.setDiscount(productId, shown ? undefined : Number.NaN);
    if (!shown) {
      // Once it is drawn.
      setTimeout(() => document.getElementById(`discount-${productId}`)?.focus());
    }
  }

  protected choose(method: ChargeMethod): void {
    this.paymentMethod.set(method);
    this.cart.split.set(
      method === 'combined' ? newRows('combined') : method === 'pending' ? newRows('partial') : [],
    );
  }

  protected isNumber(value: number): boolean {
    return !Number.isNaN(value);
  }

  protected clear(): void {
    this.cart.clear();
    this.received.set(Number.NaN);
    this.error.set('');
  }

  protected async checkout(): Promise<void> {
    if (!this.canCheckout()) return;
    const method = this.paymentMethod();
    const saleInput: SaleInput = {
      lines: this.cart.lines().map((l) => ({
        productId: l.product.id,
        quantity: l.quantity,
        ...(l.discount && { discount: l.discount }),
      })),
      total: this.cart.total(),
      // Several methods at once are payments of a sale that ends up paid.
      paymentMethod: method === 'combined' ? 'pending' : method,
      paidNow: paidNowOf(this.cart.split()),
      customerId: this.cart.customer()?.id,
      discountId: this.cart.discount()?.id,
      dueDate: this.pending() && !this.plan().length ? this.cart.dueDate() || undefined : undefined,
      installments: this.plan().length || undefined,
      received: this.changeDue() === null ? undefined : this.received(),
    };
    const action = async () => {
      const { id } = this.cart.later()
        ? (await this.sellInPart(saleInput)).sale
        : await this.sales.record(saleInput);
      this.cart.clear();
      void this.router.navigate(['/sales', id], { replaceUrl: true });
    };
    await this.submission.run(action, 'registrar la venta');
  }

  /** The products handed over are a sale, and the rest an order of the customer. */
  private sellInPart({ lines, total = 0, paymentMethod, paidNow, discountId, dueDate }: SaleInput) {
    return this.orders.sellInPart({
      customerId: this.cart.customer()?.id ?? '',
      lines,
      total,
      discountId,
      handed: this.cart.lines().map((l) => ({ productId: l.product.id, quantity: l.handed })),
      paymentMethod,
      paidNow,
      dueDate,
      deliveryDate: this.cart.deliveryDate() || undefined,
    });
  }
}
