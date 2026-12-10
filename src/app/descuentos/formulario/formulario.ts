import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, LOCALE_ID, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CategoriasService } from '../../categorias/categorias.service';
import { InventarioService } from '../../inventario/inventario.service';
import { normalizar } from '../../texto';
import {
  Alcance,
  ALCANCES,
  DatosDescuento,
  describir,
  TipoDescuento,
  TIPOS_DESCUENTO,
} from '../descuento';
import { DescuentosService } from '../descuentos.service';

const MAXIMO = 999_999_999;

type Campo = 'nombre' | 'valor' | 'categoria' | 'productos' | 'compraMinima' | 'hasta';

/** En el orden de la pantalla, para llevar al primero que tenga un error. */
const CAMPOS: Campo[] = ['nombre', 'valor', 'categoria', 'productos', 'compraMinima', 'hasta'];

@Component({
  selector: 'app-descuento-formulario',
  imports: [DecimalPipe, ReactiveFormsModule, RouterLink],
  templateUrl: './formulario.html',
  styleUrl: './formulario.scss',
})
export class FormularioDescuento implements OnInit {
  private readonly descuentos = inject(DescuentosService);
  private readonly inventario = inject(InventarioService);
  private readonly router = inject(Router);
  private readonly locale = inject(LOCALE_ID);

  /** Viene de la ruta; sin id se agrega un descuento nuevo. */
  readonly id = input<string>();
  protected readonly noEncontrado = computed(() => {
    const id = this.id();
    return id !== undefined && !this.descuentos.obtener(id);
  });

  protected readonly tipos = Object.entries(TIPOS_DESCUENTO) as [TipoDescuento, string][];
  protected readonly alcances = Object.entries(ALCANCES) as [Alcance, string][];
  protected readonly categorias = inject(CategoriasService).nombres;

  protected readonly form = new FormGroup({
    nombre: new FormControl('', { nonNullable: true }),
    tipo: new FormControl<TipoDescuento>('porcentaje', { nonNullable: true }),
    valor: new FormControl<number | null>(null),
    alcance: new FormControl<Alcance>('venta', { nonNullable: true }),
    categoria: new FormControl('', { nonNullable: true }),
    productos: new FormControl<string[]>([], { nonNullable: true }),
    compraMinima: new FormControl<number | null>(null),
    desde: new FormControl('', { nonNullable: true }),
    hasta: new FormControl('', { nonNullable: true }),
    activo: new FormControl(true, { nonNullable: true }),
  });
  protected readonly valor = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );

  private readonly intentado = signal(false);
  private readonly todosLosErrores = computed(() => this.revisar());
  /** No se muestran hasta que se intenta guardar. */
  protected readonly errores = computed(() => (this.intentado() ? this.todosLosErrores() : {}));
  protected readonly errorGuardar = signal('');
  protected readonly resumen = computed(() =>
    Object.keys(this.todosLosErrores()).some((c) => c !== 'nombre')
      ? ''
      : describir(this.datos(), this.locale),
  );

  protected readonly busqueda = signal('');
  protected readonly productos = computed(() => {
    const texto = normalizar(this.busqueda());
    return this.inventario
      .productos()
      .filter((p) => !texto || normalizar(`${p.nombre} ${p.sku}`).includes(texto))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  });
  protected readonly elegidos = computed(() => new Set(this.valor().productos));

  ngOnInit(): void {
    const id = this.id();
    const descuento = id && this.descuentos.obtener(id);
    if (!descuento) return;
    this.form.patchValue({
      ...descuento,
      valor: descuento.valor || null,
      compraMinima: descuento.compraMinima || null,
      // Omite los que ya se eliminaron del inventario.
      productos: descuento.productos.filter((p) => this.inventario.obtener(p)),
    });
  }

  protected alternar(productoId: string): void {
    const control = this.form.controls.productos;
    control.setValue(
      control.value.includes(productoId)
        ? control.value.filter((id) => id !== productoId)
        : [...control.value, productoId],
    );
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
    try {
      const id = this.id();
      if (id) this.descuentos.modificar(id, this.datos());
      else this.descuentos.agregar(this.datos());
    } catch {
      this.errorGuardar.set(
        'No se pudo guardar. Revisa que el navegador tenga espacio y permita guardar datos.',
      );
      return;
    }
    this.router.navigate(['/descuentos']);
  }

  private datos(): DatosDescuento {
    const v = this.valor();
    return {
      ...v,
      nombre: v.nombre.trim(),
      valor: v.tipo === 'costo' ? 0 : (v.valor ?? 0),
      categoria: v.alcance === 'categoria' ? v.categoria : '',
      productos: v.alcance === 'productos' ? v.productos : [],
      compraMinima: v.compraMinima ?? 0,
    };
  }

  private revisar(): Partial<Record<Campo, string>> {
    const v = this.valor();
    const errores: Partial<Record<Campo, string>> = {};
    const nombre = v.nombre.trim();
    if (!nombre) errores.nombre = 'Este campo es obligatorio.';
    else if (nombre.length > 60) errores.nombre = 'Máximo 60 caracteres.';
    else if (this.descuentos.nombreRepetido(nombre, this.id())) {
      errores.nombre = 'Ya existe un descuento con este nombre.';
    }
    if (v.tipo === 'costo') {
      // No lleva valor.
    } else if (v.valor === null || v.valor <= 0) errores.valor = 'Escribe un número mayor que 0.';
    else if (v.tipo === 'porcentaje' && v.valor > 100) errores.valor = 'No puede pasar de 100%.';
    else if (v.valor > MAXIMO) errores.valor = 'El número es demasiado grande.';
    else if (v.tipo === 'monto' && v.valor < 0.01) errores.valor = 'Lo mínimo es $0.01.';
    if (v.alcance === 'categoria' && !v.categoria) errores.categoria = 'Elige una categoría.';
    if (v.alcance === 'productos' && !v.productos.length) {
      errores.productos = 'Elige al menos un producto.';
    }
    if ((v.compraMinima ?? 0) < 0) errores.compraMinima = 'No puede ser negativo.';
    else if ((v.compraMinima ?? 0) > MAXIMO)
      errores.compraMinima = 'El número es demasiado grande.';
    if (v.desde && v.hasta && v.hasta < v.desde) {
      errores.hasta = 'No puede ser antes de la fecha de inicio.';
    }
    return errores;
  }
}
