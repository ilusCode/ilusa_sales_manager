import { Component, computed, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Submission } from '../../data/submission';
import { Icon, IconName } from '../../icon';
import { CATEGORY_ICONS, suggestIcon } from '../category';
import { CategoriesService } from '../categories.service';

/** Dialog to create a category. Opened with `open()`; it must be placed outside other forms. */
@Component({
  selector: 'app-create-category',
  imports: [Icon, ReactiveFormsModule],
  templateUrl: './create-category.html',
  styleUrl: './create-category.scss',
})
export class CreateCategory {
  private readonly service = inject(CategoriesService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Emits the name of the created category. */
  readonly created = output<string>();
  protected readonly submission = new Submission();
  protected readonly error = this.submission.error;

  protected readonly icons = CATEGORY_ICONS;
  private readonly text = signal('');
  private readonly selected = signal<IconName | null>(null);
  /** Follows the name being typed until an icon is picked by hand. */
  protected readonly icon = computed(() => this.selected() ?? suggestIcon(this.text()));

  protected readonly name = new FormControl('', {
    nonNullable: true,
    validators: [
      Validators.required,
      Validators.pattern(/\S/),
      Validators.maxLength(60),
      (c: AbstractControl<string>) => (this.service.exists(c.value) ? { duplicate: true } : null),
    ],
  });
  protected readonly form = new FormGroup({ name: this.name });

  open(): void {
    this.form.reset();
    this.text.set('');
    this.selected.set(null);
    this.error.set('');
    this.dialog().nativeElement.showModal();
  }

  protected onNameInput(name: string): void {
    this.text.set(name);
    this.error.set('');
  }

  protected select(icon: IconName): void {
    this.selected.set(icon);
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected async create(field: HTMLInputElement): Promise<void> {
    // The categories may have changed in another tab since the last validation.
    this.name.updateValueAndValidity();
    if (this.name.invalid) {
      this.error.set(
        this.name.hasError('duplicate')
          ? 'Ya existe una categoría con este nombre.'
          : this.name.hasError('maxlength')
            ? 'Máximo 60 caracteres.'
            : 'Escribe el nombre de la categoría.',
      );
      field.focus();
      return;
    }
    const name = this.name.value.trim();
    if (!(await this.submission.run(() => this.service.add(name, this.icon())))) return;
    this.close();
    this.created.emit(name);
  }
}
