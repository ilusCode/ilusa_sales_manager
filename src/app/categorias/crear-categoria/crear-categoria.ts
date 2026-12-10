import { Component, computed, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Icono, NombreIcono } from '../../icono';
import { ICONOS_CATEGORIA, sugerirIcono } from '../categoria';
import { CategoriasService } from '../categorias.service';

/** Ventana para crear una categoría. Se abre con `abrir()` y debe ir fuera de otros formularios. */
@Component({
  selector: 'app-crear-categoria',
  imports: [Icono, ReactiveFormsModule],
  templateUrl: './crear-categoria.html',
  styleUrl: './crear-categoria.scss',
})
export class CrearCategoria {
  private readonly servicio = inject(CategoriasService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  /** Emite el nombre de la categoría creada. */
  readonly creada = output<string>();
  protected readonly error = signal('');

  protected readonly iconos = ICONOS_CATEGORIA;
  private readonly texto = signal('');
  private readonly elegido = signal<NombreIcono | null>(null);
  /** Sigue al nombre que se escribe hasta que se elige un icono a mano. */
  protected readonly icono = computed(() => this.elegido() ?? sugerirIcono(this.texto()));

  protected readonly nombre = new FormControl('', {
    nonNullable: true,
    validators: [
      Validators.required,
      Validators.pattern(/\S/),
      Validators.maxLength(60),
      (c: AbstractControl<string>) => (this.servicio.existe(c.value) ? { repetida: true } : null),
    ],
  });
  protected readonly form = new FormGroup({ nombre: this.nombre });

  abrir(): void {
    this.form.reset();
    this.texto.set('');
    this.elegido.set(null);
    this.error.set('');
    this.dialogo().nativeElement.showModal();
  }

  protected escribir(nombre: string): void {
    this.texto.set(nombre);
    this.error.set('');
  }

  protected elegir(icono: NombreIcono): void {
    this.elegido.set(icono);
  }

  protected cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  protected crear(campo: HTMLInputElement): void {
    // Las categorías pudieron cambiar en otra pestaña desde la última validación.
    this.nombre.updateValueAndValidity();
    if (this.nombre.invalid) {
      this.error.set(
        this.nombre.hasError('repetida')
          ? 'Ya existe una categoría con este nombre.'
          : this.nombre.hasError('maxlength')
            ? 'Máximo 60 caracteres.'
            : 'Escribe el nombre de la categoría.',
      );
      campo.focus();
      return;
    }
    const nombre = this.nombre.value.trim();
    try {
      this.servicio.agregar(nombre, this.icono());
    } catch {
      this.error.set(
        'No se pudo guardar. Revisa que el navegador tenga espacio y permita guardar datos.',
      );
      return;
    }
    this.cerrar();
    this.creada.emit(nombre);
  }
}
