import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { BackLink } from '../../ui/back-link';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { Submission } from '../../data/submission';
import { OrderDraft } from '../../orders/order-draft.service';
import { CartService } from '../../sales/cart.service';
import { CustomerData, isEmail, parsePhone, phoneText } from '../customer';
import { CustomersService } from '../customers.service';

type Field = keyof CustomerData;

/** In on-screen order, to focus the first one with an error. */
const FIELDS: Field[] = ['name', 'phone', 'email', 'address'];
const LIMITS: Partial<Record<Field, number>> = { name: 120, email: 120, address: 300 };

/** Where it can be opened from, to return there. */
const ORIGINS: Record<string, { link: string; text: string }> = {
  sale: { link: '/sales/new', text: 'Volver a la venta' },
  order: { link: '/orders/new', text: 'Volver al pedido' },
};

@Component({
  selector: 'app-customer-form',
  imports: [BackLink, ReactiveFormsModule, RouterLink],
  templateUrl: './form.html',
  styleUrl: './form.scss',
})
export class CustomerForm implements OnInit {
  private readonly customers = inject(CustomersService);
  private readonly cart = inject(CartService);
  private readonly orderDraft = inject(OrderDraft);
  private readonly router = inject(Router);

  /** Comes from the route; without an id a new customer is added. */
  readonly id = input<string>();
  /** Comes from the URL; it returns to that sale or order with the customer already selected. */
  readonly from = input<string>();
  private readonly origin = computed(() => ORIGINS[this.from() ?? '']);
  protected readonly backLink = computed(() => {
    const origin = this.origin();
    if (origin) return origin.link;
    const id = this.id();
    return id && !this.notFound() ? `/customers/${id}` : '/customers';
  });
  protected readonly backText = computed(
    () =>
      this.origin()?.text ??
      (this.id() && !this.notFound() ? 'Volver al cliente' : 'Volver a clientes'),
  );
  protected readonly notFound = computed(() => {
    const id = this.id();
    return id !== undefined && !this.customers.get(id);
  });

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    phone: new FormControl('', { nonNullable: true }),
    email: new FormControl('', { nonNullable: true }),
    address: new FormControl('', { nonNullable: true }),
  });
  private readonly value = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );

  private readonly attempted = signal(false);
  private readonly allErrors = computed(() => this.check());
  /** Not shown until the first attempt to save. */
  protected readonly errors = computed(() => (this.attempted() ? this.allErrors() : {}));
  protected readonly submission = new Submission();
  protected readonly saveError = this.submission.error;

  ngOnInit(): void {
    const id = this.id();
    const customer = id && this.customers.get(id);
    if (!customer) return;
    this.form.patchValue({ ...customer, phone: phoneText(customer.phone) });
  }

  protected async save(): Promise<void> {
    this.attempted.set(true);
    const errors = this.allErrors();
    const first = FIELDS.find((c) => errors[c]);
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }
    // While saving, the new data must not be flagged as duplicate as the screen changes.
    this.attempted.set(false);
    const saved = await this.submission.run(async () => {
      const id = this.id();
      if (id) return this.customers.update(id, this.data());
      const created = await this.customers.add(this.data());
      if (this.from() === 'sale') this.cart.customerId.set(created.id);
      if (this.from() === 'order') this.orderDraft.customerId.set(created.id);
    });
    if (!saved) return;
    void this.router.navigateByUrl(this.backLink(), { replaceUrl: !!this.origin() });
  }

  private data(): CustomerData {
    const v = this.value();
    return {
      name: v.name.trim(),
      phone: parsePhone(v.phone) ?? '',
      email: v.email.trim(),
      address: v.address.trim(),
    };
  }

  private check(): Partial<Record<Field, string>> {
    const data = this.data();
    const errors: Partial<Record<Field, string>> = {};
    if (!data.name) errors.name = 'Este campo es obligatorio.';
    else if (this.customers.duplicate(data, this.id())) {
      errors.name = 'Ya existe un cliente con este nombre y teléfono.';
    }
    if (this.value().phone.trim() && !data.phone) {
      errors.phone = 'Escribe los 10 dígitos del teléfono.';
    }
    if (data.email && !isEmail(data.email)) {
      errors.email = 'Escribe un correo válido, como nombre@ejemplo.com.';
    }
    for (const field of FIELDS) {
      const max = LIMITS[field];
      if (max && data[field].length > max) errors[field] = `Máximo ${max} caracteres.`;
    }
    return errors;
  }
}
