import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CarritoService } from '../../ventas/carrito.service';
import { DatosCliente, esCorreo, leerTelefono, textoTelefono } from '../cliente';
import { ClientesService } from '../clientes.service';

type Campo = keyof DatosCliente;

/** En el orden de la pantalla, para llevar al primero que tenga un error. */
const CAMPOS: Campo[] = ['nombre', 'telefono', 'correo', 'direccion'];
const MAXIMOS: Partial<Record<Campo, number>> = { nombre: 120, correo: 120, direccion: 300 };

@Component({
  selector: 'app-cliente-formulario',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './formulario.html',
  styleUrl: './formulario.scss',
})
export class FormularioCliente implements OnInit {
  private readonly clientes = inject(ClientesService);
  private readonly carrito = inject(CarritoService);
  private readonly router = inject(Router);

  /** Viene de la ruta; sin id se agrega un cliente nuevo. */
  readonly id = input<string>();
  /** Viene de la dirección; con «venta» se regresa a la venta con el cliente ya elegido. */
  readonly desde = input<string>();
  protected readonly volverA = computed(() =>
    this.desde() === 'venta' ? '/ventas/nueva' : '/clientes',
  );
  protected readonly noEncontrado = computed(() => {
    const id = this.id();
    return id !== undefined && !this.clientes.obtener(id);
  });

  protected readonly form = new FormGroup({
    nombre: new FormControl('', { nonNullable: true }),
    telefono: new FormControl('', { nonNullable: true }),
    correo: new FormControl('', { nonNullable: true }),
    direccion: new FormControl('', { nonNullable: true }),
  });
  private readonly valor = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );

  private readonly intentado = signal(false);
  private readonly todosLosErrores = computed(() => this.revisar());
  /** No se muestran hasta que se intenta guardar. */
  protected readonly errores = computed(() => (this.intentado() ? this.todosLosErrores() : {}));
  protected readonly errorGuardar = signal('');

  ngOnInit(): void {
    const id = this.id();
    const cliente = id && this.clientes.obtener(id);
    if (!cliente) return;
    this.form.patchValue({ ...cliente, telefono: textoTelefono(cliente.telefono) });
  }

  protected guardar(): void {
    this.errorGuardar.set('');
    this.intentado.set(true);
    const errores = this.todosLosErrores();
    const primero = CAMPOS.find((c) => errores[c]);
    if (primero) {
      document.getElementById(primero)?.focus();
      return;
    }
    // Al guardar, los datos nuevos no deben marcarse como repetidos mientras se cambia de pantalla.
    this.intentado.set(false);
    try {
      const id = this.id();
      if (id) this.clientes.modificar(id, this.datos());
      else {
        const nuevo = this.clientes.agregar(this.datos());
        if (this.desde() === 'venta') this.carrito.clienteId.set(nuevo.id);
      }
    } catch {
      this.errorGuardar.set(
        'No se pudo guardar. Revisa que el navegador tenga espacio y permita guardar datos.',
      );
      return;
    }
    this.router.navigateByUrl(this.volverA(), { replaceUrl: this.desde() === 'venta' });
  }

  private datos(): DatosCliente {
    const v = this.valor();
    return {
      nombre: v.nombre.trim(),
      telefono: leerTelefono(v.telefono) ?? '',
      correo: v.correo.trim(),
      direccion: v.direccion.trim(),
    };
  }

  private revisar(): Partial<Record<Campo, string>> {
    const datos = this.datos();
    const errores: Partial<Record<Campo, string>> = {};
    if (!datos.nombre) errores.nombre = 'Este campo es obligatorio.';
    else if (this.clientes.repetido(datos, this.id())) {
      errores.nombre = 'Ya existe un cliente con este nombre y teléfono.';
    }
    if (this.valor().telefono.trim() && !datos.telefono) {
      errores.telefono = 'Escribe los 10 dígitos del teléfono.';
    }
    if (datos.correo && !esCorreo(datos.correo)) {
      errores.correo = 'Escribe un correo válido, como nombre@ejemplo.com.';
    }
    for (const campo of CAMPOS) {
      const maximo = MAXIMOS[campo];
      if (maximo && datos[campo].length > maximo) errores[campo] = `Máximo ${maximo} caracteres.`;
    }
    return errores;
  }
}
