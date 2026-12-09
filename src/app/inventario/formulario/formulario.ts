import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { InventarioService } from '../inventario.service';
import { DatosProducto } from '../producto';

const noVacio = Validators.pattern(/\S/);

@Component({
  selector: 'app-inventario-formulario',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './formulario.html',
  styleUrl: './formulario.scss',
})
export class Formulario implements OnInit {
  private readonly inventario = inject(InventarioService);
  private readonly router = inject(Router);

  /** Viene de la ruta; sin id se agrega un producto nuevo. */
  readonly id = input<string>();
  protected readonly noEncontrado = computed(() => {
    const id = this.id();
    return id !== undefined && !this.inventario.obtener(id);
  });
  protected readonly volverA = computed(() => {
    const id = this.id();
    return id && !this.noEncontrado() ? ['/inventario', id] : ['/inventario'];
  });
  protected readonly categorias = computed(() => [
    ...new Set(this.inventario.productos().map((p) => p.categoria)),
  ]);
  protected readonly errorGuardar = signal('');

  protected readonly form = new FormGroup({
    nombre: texto(120, true),
    sku: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        noVacio,
        Validators.maxLength(40),
        (c: AbstractControl<string>) =>
          this.inventario.existeSku(c.value, this.id()) ? { repetido: true } : null,
      ],
    }),
    categoria: texto(60, true),
    descripcion: texto(1000, false),
    costo: numero(),
    precio: numero(),
    existencia: numero(true),
    existenciaMinima: numero(true, 0),
  });

  protected readonly campos: { clave: keyof DatosProducto; nombre: string; paso?: string }[] = [
    { clave: 'nombre', nombre: 'Nombre' },
    { clave: 'sku', nombre: 'SKU' },
    { clave: 'categoria', nombre: 'Categoría' },
    { clave: 'costo', nombre: 'Costo', paso: '0.01' },
    { clave: 'precio', nombre: 'Precio de venta', paso: '0.01' },
    { clave: 'existencia', nombre: 'Existencia', paso: '1' },
    { clave: 'existenciaMinima', nombre: 'Existencia mínima', paso: '1' },
  ];

  ngOnInit(): void {
    const id = this.id();
    const producto = id && this.inventario.obtener(id);
    if (producto) this.form.patchValue(producto);
  }

  protected error(clave: keyof DatosProducto): string {
    const control = this.form.controls[clave];
    const errores = control.errors;
    if (!errores || !control.touched) return '';
    if (errores['repetido']) return 'Ya existe un producto con este SKU.';
    if (errores['maxlength']) return `Máximo ${errores['maxlength'].requiredLength} caracteres.`;
    if (errores['min']) return 'No puede ser negativo.';
    if (errores['max']) return 'El número es demasiado grande.';
    if (errores['required'] || typeof control.value === 'string')
      return 'Este campo es obligatorio.';
    return errores['entero'] ? 'Escribe un número entero.' : 'Revisa este campo.';
  }

  protected guardar(): void {
    this.errorGuardar.set('');
    // El inventario pudo cambiar en otra pestaña desde la última validación.
    this.form.controls.sku.updateValueAndValidity();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      const primero = this.campos.find((c) => this.form.controls[c.clave].invalid);
      document.getElementById(primero?.clave ?? 'descripcion')?.focus();
      return;
    }
    const v = this.form.getRawValue();
    const datos: DatosProducto = {
      nombre: v.nombre.trim(),
      sku: v.sku.trim(),
      categoria: v.categoria.trim(),
      descripcion: v.descripcion.trim(),
      costo: Number(v.costo),
      precio: Number(v.precio),
      existencia: Number(v.existencia),
      existenciaMinima: Number(v.existenciaMinima),
    };
    try {
      let id = this.id();
      if (id) this.inventario.modificar(id, datos);
      else id = this.inventario.agregar(datos).id;
      this.router.navigate(['/inventario', id]);
    } catch {
      this.errorGuardar.set(
        'No se pudo guardar. Revisa que el navegador tenga espacio y permita guardar datos.',
      );
    }
  }
}

function texto(maximo: number, obligatorio: boolean) {
  const validators = [Validators.maxLength(maximo)];
  if (obligatorio) validators.push(Validators.required, noVacio);
  return new FormControl('', { nonNullable: true, validators });
}

function numero(entero = false, inicial: number | null = null) {
  const validators = [Validators.required, Validators.min(0), Validators.max(999_999_999)];
  if (entero) {
    validators.push((c: AbstractControl<number | null>) =>
      c.value === null || Number.isInteger(c.value) ? null : { entero: true },
    );
  }
  return new FormControl<number | null>(inicial, validators);
}
