import {
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { BackLink } from '../../ui/back-link';
import { IconButton } from '../../ui/icon-button';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CategoriesService } from '../../categories/categories.service';
import { CreateCategory } from '../../categories/create-category/create-category';
import { Submission } from '../../data/submission';
import { Icon } from '../../icon';
import { ProductImage } from '../../images/product-image/product-image';
import { createPicture, Picture, ImagesService, MAX_IMAGES } from '../../images/images.service';
import { prepareImage } from '../../images/prepare-image';
import { NotificationsService } from '../../notifications/notifications.service';
import { InventoryService } from '../inventory.service';
import { isBarcode, ProductChanges, ProductInput } from '../product';
import { StockWarning } from '../stock-warning/stock-warning';

const notBlank = Validators.pattern(/\S/);

@Component({
  selector: 'app-product-form',
  imports: [
    BackLink,
    IconButton,
    CreateCategory,
    Icon,
    ProductImage,
    ReactiveFormsModule,
    RouterLink,
    StockWarning,
  ],
  templateUrl: './form.html',
  styleUrl: './form.scss',
})
export class ProductForm implements OnInit {
  private readonly inventory = inject(InventoryService);
  private readonly router = inject(Router);
  private readonly imagesService = inject(ImagesService);
  private readonly notifications = inject(NotificationsService);
  private readonly stockWarning = viewChild(StockWarning);

  /** Comes from the route; without an id a new product is added. */
  readonly id = input<string>();
  protected readonly notFound = computed(() => {
    const id = this.id();
    return id !== undefined && !this.inventory.get(id);
  });
  protected readonly backLink = computed(() => {
    const id = this.id();
    return id && !this.notFound() ? ['/inventory', id] : ['/inventory'];
  });
  /** How many there are of the product being modified, as the most its stock can be. */
  protected readonly maxStock = computed(() => {
    const id = this.id();
    return id ? this.inventory.get(id)?.stock : undefined;
  });
  /** The stock that was shown on opening. */
  private initialStock: number | undefined;
  protected readonly categories = inject(CategoriesService).names;
  private readonly submission = new Submission();
  protected readonly saveError = this.submission.error;

  protected readonly form = new FormGroup({
    name: textControl(120, true),
    category: textControl(60, true),
    description: textControl(1000, false),
    cost: numberControl(),
    price: numberControl(),
    stock: numberControl(true),
    minStock: numberControl(true, 0),
    barcode: new FormControl('', {
      nonNullable: true,
      validators: (c: AbstractControl<string>) => {
        const code = c.value.trim();
        if (!code) return null;
        if (!isBarcode(code)) return { barcode: true };
        const other = this.inventory.usingCode(code, this.id());
        return other ? { used: other.name } : null;
      },
    }),
  });

  private readonly category = toSignal(this.form.controls.category.valueChanges, {
    initialValue: '',
  });
  protected readonly sku = computed(() => {
    const id = this.id();
    if (id) return this.inventory.get(id)?.sku ?? '';
    const category = this.category();
    return category && this.inventory.nextSku(category);
  });

  /** Copy with unsaved changes; `undefined` if they have not been touched. */
  private readonly editedImages = signal<readonly Picture[] | undefined>(undefined);
  protected readonly images = computed(
    () => this.editedImages() ?? this.imagesService.of(this.id()),
  );
  protected readonly maxImages = MAX_IMAGES;
  protected readonly imageError = signal('');
  /** While images are being prepared or it is saving. */
  protected readonly busy = signal(false);

  protected readonly fields: { key: keyof ProductInput; name: string; step?: string }[] = [
    { key: 'name', name: 'Nombre' },
    { key: 'category', name: 'Categoría' },
    { key: 'cost', name: 'Costo', step: '0.01' },
    { key: 'price', name: 'Precio de venta', step: '0.01' },
    { key: 'stock', name: 'Existencia', step: '1' },
    { key: 'minStock', name: 'Existencia mínima', step: '1' },
    { key: 'barcode', name: 'Código de barras (opcional)' },
  ];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.editImages(() => []));
  }

  ngOnInit(): void {
    const id = this.id();
    const product = id && this.inventory.get(id);
    if (!product) return;
    this.form.patchValue(product);
    this.initialStock = product.stock;
  }

  protected async addImages(field: HTMLInputElement): Promise<void> {
    const files = [...(field.files ?? [])];
    field.value = ''; // Allows choosing the same file again.
    if (!files.length) return;
    this.imageError.set('');
    this.busy.set(true);
    const results = await Promise.allSettled(files.map((a) => prepareImage(a)));
    this.busy.set(false);

    const prepared = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    const fitting = prepared.slice(0, MAX_IMAGES - this.images().length);
    if (fitting.length) this.editImages((list) => [...list, ...fitting.map(createPicture)]);

    const warnings: string[] = [];
    if (prepared.length < files.length) {
      const failed = files.filter((_, i) => results[i].status === 'rejected');
      warnings.push(
        `No se pudo abrir ${failed.map((a) => a.name).join(', ')}. Usa archivos JPG, PNG o WebP.`,
      );
    }
    if (fitting.length < prepared.length) {
      const excess = prepared.length - fitting.length;
      warnings.push(
        `El máximo es de ${MAX_IMAGES} imágenes; ` +
          (excess === 1 ? 'no se agregó 1.' : `no se agregaron ${excess}.`),
      );
    }
    this.imageError.set(warnings.join(' '));
  }

  protected removeImage(index: number): void {
    this.imageError.set('');
    this.editImages((list) => list.filter((_, i) => i !== index));
  }

  /** The first one is the main one. */
  protected makeMain(index: number): void {
    this.editImages((list) => [list[index], ...list.filter((_, i) => i !== index)]);
  }

  private editImages(change: (list: readonly Picture[]) => readonly Picture[]): void {
    const current = this.images();
    const newPictures = change(current);
    this.editedImages.set(newPictures);
    for (const image of current) {
      if (image.data && !newPictures.includes(image)) URL.revokeObjectURL(image.url);
    }
  }

  protected error(key: keyof ProductInput): string {
    const control = this.form.controls[key];
    const errors = control.errors;
    if (!errors || !control.touched) return '';
    if (errors['maxlength']) return `Máximo ${errors['maxlength'].requiredLength} caracteres.`;
    if (errors['min']) return 'No puede ser negativo.';
    if (errors['max']) return 'El número es demasiado grande.';
    if (errors['barcode']) return 'Usa hasta 48 letras, números o símbolos, sin espacios.';
    if (errors['used']) return `Ya lo tiene el producto «${errors['used']}».`;
    if (errors['required'] || typeof control.value === 'string')
      return 'Este campo es obligatorio.';
    return errors['integer'] ? 'Escribe un número entero.' : 'Revisa este campo.';
  }

  /** Changing the stock of a product that already exists has to be confirmed. */
  protected async save(): Promise<void> {
    if (this.busy()) return;
    this.saveError.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      const first = this.fields.find((c) => this.form.controls[c.key].invalid);
      document.getElementById(first?.key ?? 'description')?.focus();
      return;
    }
    const current = this.maxStock();
    const stock = Number(this.form.controls.stock.value);
    if (current !== undefined && stock !== this.initialStock && stock !== current) {
      this.stockWarning()?.open(this.form.controls.name.value.trim(), current, stock);
      return;
    }
    await this.store();
  }

  protected keepStock(): void {
    const current = this.maxStock();
    if (current === undefined) return;
    this.form.controls.stock.setValue(current);
    this.initialStock = current;
  }

  /** With the reason why the stock is lowered, if it is. */
  protected async store(reason?: string): Promise<void> {
    const v = this.form.getRawValue();
    const data: ProductInput = {
      name: v.name.trim(),
      category: v.category.trim(),
      description: v.description.trim(),
      cost: Number(v.cost),
      price: Number(v.price),
      stock: Number(v.stock),
      minStock: Number(v.minStock),
      barcode: v.barcode.trim(),
    };
    let id = this.id() ?? '';
    this.busy.set(true);
    const saved = await this.submission.run(async () => {
      if (id) await this.inventory.update(id, this.changes(data), reason);
      else id = (await this.inventory.add(data)).id;
    });
    this.busy.set(false);
    if (!saved) return;
    await this.saveImages(id);
    void this.router.navigate(['/inventory', id]);
  }

  /** If the stock was not touched, whatever was sold in the meantime is not put back. */
  private changes(data: ProductInput): ProductChanges {
    return data.stock === this.initialStock ? { ...data, stock: undefined } : data;
  }

  private async saveImages(id: string): Promise<void> {
    const images = this.editedImages();
    const product = this.inventory.get(id);
    if (!images || !product) return;
    this.busy.set(true);
    try {
      await this.imagesService.update(product, images);
    } catch {
      this.notifications.show(
        `Se guardó «${product.name}», pero no el cambio de sus imágenes. Inténtalo de nuevo.`,
      );
    }
  }
}

function textControl(max: number, required: boolean) {
  const validators = [Validators.maxLength(max)];
  if (required) validators.push(Validators.required, notBlank);
  return new FormControl('', { nonNullable: true, validators });
}

function numberControl(integer = false, initial: number | null = null) {
  const validators = [Validators.required, Validators.min(0), Validators.max(999_999_999)];
  if (integer) {
    validators.push((c: AbstractControl<number | null>) =>
      c.value === null || Number.isInteger(c.value) ? null : { integer: true },
    );
  }
  return new FormControl<number | null>(initial, validators);
}
