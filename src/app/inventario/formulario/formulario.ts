import { Component, computed, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CategoriasService } from '../../categorias/categorias.service';
import { CrearCategoria } from '../../categorias/crear-categoria/crear-categoria';
import { Icono } from '../../icono';
import { ImagenProducto } from '../../imagenes/imagen-producto/imagen-producto';
import {
  crearImagen,
  Imagen,
  ImagenesService,
  MAXIMO_IMAGENES,
} from '../../imagenes/imagenes.service';
import { prepararImagen } from '../../imagenes/preparar-imagen';
import { NotificacionesService } from '../../notificaciones/notificaciones.service';
import { InventarioService } from '../inventario.service';
import { CapturaProducto } from '../producto';

const noVacio = Validators.pattern(/\S/);

@Component({
  selector: 'app-inventario-formulario',
  imports: [CrearCategoria, Icono, ImagenProducto, ReactiveFormsModule, RouterLink],
  templateUrl: './formulario.html',
  styleUrl: './formulario.scss',
})
export class Formulario implements OnInit {
  private readonly inventario = inject(InventarioService);
  private readonly router = inject(Router);
  private readonly servicioImagenes = inject(ImagenesService);
  private readonly notificaciones = inject(NotificacionesService);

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
  protected readonly categorias = inject(CategoriasService).nombres;
  protected readonly errorGuardar = signal('');

  protected readonly form = new FormGroup({
    nombre: texto(120, true),
    categoria: texto(60, true),
    descripcion: texto(1000, false),
    costo: numero(),
    precio: numero(),
    existencia: numero(true),
    existenciaMinima: numero(true, 0),
  });

  private readonly categoria = toSignal(this.form.controls.categoria.valueChanges, {
    initialValue: '',
  });
  protected readonly sku = computed(() => {
    const id = this.id();
    if (id) return this.inventario.obtener(id)?.sku ?? '';
    const categoria = this.categoria();
    return categoria && this.inventario.siguienteSku(categoria);
  });

  /** Copia con los cambios por guardar; `undefined` si no se han tocado. */
  private readonly imagenesEditadas = signal<readonly Imagen[] | undefined>(undefined);
  protected readonly imagenes = computed(
    () => this.imagenesEditadas() ?? this.servicioImagenes.de(this.id()),
  );
  protected readonly maximoImagenes = MAXIMO_IMAGENES;
  protected readonly errorImagen = signal('');
  /** Mientras se preparan las imágenes o se guarda. */
  protected readonly ocupado = signal(false);

  protected readonly campos: { clave: keyof CapturaProducto; nombre: string; paso?: string }[] = [
    { clave: 'nombre', nombre: 'Nombre' },
    { clave: 'categoria', nombre: 'Categoría' },
    { clave: 'costo', nombre: 'Costo', paso: '0.01' },
    { clave: 'precio', nombre: 'Precio de venta', paso: '0.01' },
    { clave: 'existencia', nombre: 'Existencia', paso: '1' },
    { clave: 'existenciaMinima', nombre: 'Existencia mínima', paso: '1' },
  ];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.editarImagenes(() => []));
  }

  ngOnInit(): void {
    const id = this.id();
    const producto = id && this.inventario.obtener(id);
    if (producto) this.form.patchValue(producto);
  }

  protected async agregarImagenes(campo: HTMLInputElement): Promise<void> {
    const archivos = [...(campo.files ?? [])];
    campo.value = ''; // Permite volver a elegir el mismo archivo.
    if (!archivos.length) return;
    this.errorImagen.set('');
    this.ocupado.set(true);
    const resultados = await Promise.allSettled(archivos.map((a) => prepararImagen(a)));
    this.ocupado.set(false);

    const listas = resultados.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    const caben = listas.slice(0, MAXIMO_IMAGENES - this.imagenes().length);
    if (caben.length) this.editarImagenes((lista) => [...lista, ...caben.map(crearImagen)]);

    const avisos: string[] = [];
    if (listas.length < archivos.length) {
      const fallidos = archivos.filter((_, i) => resultados[i].status === 'rejected');
      avisos.push(
        `No se pudo abrir ${fallidos.map((a) => a.name).join(', ')}. Usa archivos JPG, PNG o WebP.`,
      );
    }
    if (caben.length < listas.length) {
      const sobran = listas.length - caben.length;
      avisos.push(
        `El máximo es de ${MAXIMO_IMAGENES} imágenes; ` +
          (sobran === 1 ? 'no se agregó 1.' : `no se agregaron ${sobran}.`),
      );
    }
    this.errorImagen.set(avisos.join(' '));
  }

  protected quitarImagen(indice: number): void {
    this.errorImagen.set('');
    this.editarImagenes((lista) => lista.filter((_, i) => i !== indice));
  }

  /** La principal es la primera. */
  protected hacerPrincipal(indice: number): void {
    this.editarImagenes((lista) => [lista[indice], ...lista.filter((_, i) => i !== indice)]);
  }

  private editarImagenes(cambio: (lista: readonly Imagen[]) => readonly Imagen[]): void {
    const actuales =
      this.imagenesEditadas() ??
      this.servicioImagenes.de(this.id()).map((i) => crearImagen(i.datos));
    const nuevas = cambio(actuales);
    this.imagenesEditadas.set(nuevas);
    for (const imagen of actuales) {
      if (!nuevas.includes(imagen)) URL.revokeObjectURL(imagen.url);
    }
  }

  protected error(clave: keyof CapturaProducto): string {
    const control = this.form.controls[clave];
    const errores = control.errors;
    if (!errores || !control.touched) return '';
    if (errores['maxlength']) return `Máximo ${errores['maxlength'].requiredLength} caracteres.`;
    if (errores['min']) return 'No puede ser negativo.';
    if (errores['max']) return 'El número es demasiado grande.';
    if (errores['required'] || typeof control.value === 'string')
      return 'Este campo es obligatorio.';
    return errores['entero'] ? 'Escribe un número entero.' : 'Revisa este campo.';
  }

  protected async guardar(): Promise<void> {
    if (this.ocupado()) return;
    this.errorGuardar.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      const primero = this.campos.find((c) => this.form.controls[c.clave].invalid);
      document.getElementById(primero?.clave ?? 'descripcion')?.focus();
      return;
    }
    const v = this.form.getRawValue();
    const datos: CapturaProducto = {
      nombre: v.nombre.trim(),
      categoria: v.categoria.trim(),
      descripcion: v.descripcion.trim(),
      costo: Number(v.costo),
      precio: Number(v.precio),
      existencia: Number(v.existencia),
      existenciaMinima: Number(v.existenciaMinima),
    };
    let id = this.id();
    try {
      if (id) this.inventario.modificar(id, datos);
      else id = this.inventario.agregar(datos).id;
    } catch {
      this.errorGuardar.set(
        'No se pudo guardar. Revisa que el navegador tenga espacio y permita guardar datos.',
      );
      return;
    }
    await this.guardarImagenes(id);
    this.router.navigate(['/inventario', id]);
  }

  private async guardarImagenes(id: string): Promise<void> {
    const imagenes = this.imagenesEditadas();
    const producto = this.inventario.obtener(id);
    if (!imagenes || !producto) return;
    this.ocupado.set(true);
    try {
      await this.servicioImagenes.cambiar(
        producto,
        imagenes.map((i) => i.datos),
      );
    } catch {
      this.notificaciones.mostrar(
        `Se guardó «${producto.nombre}», pero no el cambio de sus imágenes. Inténtalo de nuevo.`,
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
