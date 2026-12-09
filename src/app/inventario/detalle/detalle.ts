import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { InventarioService } from '../inventario.service';
import { tieneExistenciaBaja } from '../producto';

@Component({
  selector: 'app-inventario-detalle',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, RouterLink],
  templateUrl: './detalle.html',
  styleUrl: './detalle.scss',
})
export class Detalle {
  private readonly inventario = inject(InventarioService);
  readonly id = input.required<string>();
  protected readonly producto = computed(() => this.inventario.obtener(this.id()));
  protected readonly existenciaBaja = tieneExistenciaBaja;
}
