import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID, OnInit, signal } from '@angular/core';
import { SearchInput } from '../../ui/search-input';
import { BackLink } from '../../ui/back-link';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CategoriesService } from '../../categories/categories.service';
import { Submission } from '../../data/submission';
import { InventoryService } from '../../inventory/inventory.service';
import { normalize } from '../../text';
import {
  Scope,
  SCOPES,
  DiscountData,
  describeDiscount,
  DiscountType,
  DISCOUNT_TYPES,
} from '../discount';
import { DiscountsService } from '../discounts.service';

const MAX = 999_999_999;

type Field = 'name' | 'value' | 'category' | 'products' | 'minPurchase' | 'to';

/** In on-screen order, to focus the first one with an error. */
const FIELDS: Field[] = ['name', 'value', 'category', 'products', 'minPurchase', 'to'];

@Component({
  selector: 'app-discount-form',
  imports: [SearchInput, BackLink, DecimalPipe, ReactiveFormsModule, RouterLink],
  templateUrl: './form.html',
  styleUrl: './form.scss',
})
export class DiscountForm implements OnInit {
  private readonly discounts = inject(DiscountsService);
  private readonly inventory = inject(InventoryService);
  private readonly router = inject(Router);
  private readonly locale = inject(LOCALE_ID);

  /** Comes from the route; without an id a new discount is added. */
  readonly id = input<string>();
  protected readonly notFound = computed(() => {
    const id = this.id();
    return id !== undefined && !this.discounts.get(id);
  });

  protected readonly code = computed(() => {
    const id = this.id();
    return id ? (this.discounts.get(id)?.code ?? '') : this.discounts.nextCode();
  });

  protected readonly types = Object.entries(DISCOUNT_TYPES) as [DiscountType, string][];
  protected readonly scopes = Object.entries(SCOPES) as [Scope, string][];
  protected readonly categories = inject(CategoriesService).names;

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    type: new FormControl<DiscountType>('percentage', { nonNullable: true }),
    value: new FormControl<number | null>(null),
    scope: new FormControl<Scope>('sale', { nonNullable: true }),
    category: new FormControl('', { nonNullable: true }),
    products: new FormControl<string[]>([], { nonNullable: true }),
    minPurchase: new FormControl<number | null>(null),
    from: new FormControl('', { nonNullable: true }),
    to: new FormControl('', { nonNullable: true }),
    active: new FormControl(true, { nonNullable: true }),
  });
  protected readonly value = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );

  private readonly attempted = signal(false);
  private readonly allErrors = computed(() => this.check());
  /** Not shown until the first attempt to save. */
  protected readonly errors = computed(() => (this.attempted() ? this.allErrors() : {}));
  protected readonly submission = new Submission();
  protected readonly saveError = this.submission.error;
  protected readonly summary = computed(() =>
    Object.keys(this.allErrors()).some((c) => c !== 'name')
      ? ''
      : describeDiscount(this.data(), this.locale),
  );

  protected readonly search = signal('');
  protected readonly products = computed(() => {
    const text = normalize(this.search());
    return this.inventory
      .products()
      .filter((p) => !text || normalize(`${p.name} ${p.sku}`).includes(text))
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
  });
  protected readonly selected = computed(() => new Set(this.value().products));

  ngOnInit(): void {
    const id = this.id();
    const discount = id && this.discounts.get(id);
    if (!discount) return;
    this.form.patchValue({
      ...discount,
      value: discount.value || null,
      minPurchase: discount.minPurchase || null,
      // Skips the ones already removed from the inventory.
      products: discount.products.filter((p) => this.inventory.get(p)),
    });
  }

  protected toggle(productId: string): void {
    const control = this.form.controls.products;
    control.setValue(
      control.value.includes(productId)
        ? control.value.filter((id) => id !== productId)
        : [...control.value, productId],
    );
  }

  protected async save(): Promise<void> {
    this.attempted.set(true);
    const errors = this.allErrors();
    const first = FIELDS.find((c) => errors[c]);
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }
    // While saving, the new name must not be flagged as duplicate as the screen changes.
    this.attempted.set(false);
    const id = this.id();
    const saved = await this.submission.run(async () => {
      if (id) await this.discounts.update(id, this.data());
      else await this.discounts.add(this.data());
    });
    if (!saved) return;
    void this.router.navigate(['/discounts']);
  }

  private data(): DiscountData {
    const v = this.value();
    return {
      ...v,
      name: v.name.trim(),
      value: v.type === 'cost' ? 0 : (v.value ?? 0),
      category: v.scope === 'category' ? v.category : '',
      products: v.scope === 'products' ? v.products : [],
      minPurchase: v.minPurchase ?? 0,
    };
  }

  private check(): Partial<Record<Field, string>> {
    const v = this.value();
    const errors: Partial<Record<Field, string>> = {};
    const name = v.name.trim();
    if (!name) errors.name = 'Este campo es obligatorio.';
    else if (name.length > 60) errors.name = 'Máximo 60 caracteres.';
    else if (this.discounts.isNameTaken(name, this.id())) {
      errors.name = 'Ya existe un descuento con este nombre.';
    }
    if (v.type === 'cost') {
      // It has no value.
    } else if (v.value === null || v.value <= 0) errors.value = 'Escribe un número mayor que 0.';
    else if (v.type === 'percentage' && v.value > 100) errors.value = 'No puede pasar de 100%.';
    else if (v.value > MAX) errors.value = 'El número es demasiado grande.';
    else if (v.type === 'amount' && v.value < 0.01) errors.value = 'Lo mínimo es $0.01.';
    if (v.scope === 'category' && !v.category) errors.category = 'Elige una categoría.';
    if (v.scope === 'products' && !v.products.length) {
      errors.products = 'Elige al menos un producto.';
    }
    if ((v.minPurchase ?? 0) < 0) errors.minPurchase = 'No puede ser negativo.';
    else if ((v.minPurchase ?? 0) > MAX) errors.minPurchase = 'El número es demasiado grande.';
    if (v.from && v.to && v.to < v.from) {
      errors.to = 'No puede ser antes de la fecha de inicio.';
    }
    return errors;
  }
}
