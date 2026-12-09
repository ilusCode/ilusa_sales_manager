import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { InventarioService } from '../inventario.service';
import { tieneExistenciaBaja } from '../producto';

@Component({
  selector: 'app-inventario-lista',
  imports: [CurrencyPipe, DecimalPipe, RouterLink],
  templateUrl: './lista.html',
  styleUrl: './lista.scss',
})
export class Lista {
  protected readonly productos = inject(InventarioService).productos;
  protected readonly busqueda = signal('');
  protected readonly categoria = signal('');
  protected readonly soloBajos = signal(false);
  protected readonly existenciaBaja = tieneExistenciaBaja;

  protected readonly categorias = computed(() =>
    [...new Set(this.productos().map((p) => p.categoria))].sort((a, b) => a.localeCompare(b)),
  );

  protected readonly filtrados = computed(() => {
    const texto = normalizar(this.busqueda().trim());
    const categoria = this.categoria();
    return this.productos()
      .filter(
        (p) =>
          (!texto || normalizar(`${p.nombre} ${p.sku}`).includes(texto)) &&
          (!categoria || p.categoria === categoria) &&
          (!this.soloBajos() || tieneExistenciaBaja(p)),
      )
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  });

  protected limpiar(): void {
    this.busqueda.set('');
    this.categoria.set('');
    this.soloBajos.set(false);
  }
}

/** Ignora mayúsculas y acentos. */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
