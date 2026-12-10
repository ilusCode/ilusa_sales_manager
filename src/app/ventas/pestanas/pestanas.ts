import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { saldo } from '../venta';
import { VentasService } from '../ventas.service';

/** Para pasar de todas las ventas a las pendientes de pago. */
@Component({
  selector: 'app-pestanas-ventas',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav aria-label="Ventas">
      <a
        routerLink="/ventas"
        routerLinkActive="activa"
        ariaCurrentWhenActive="page"
        [routerLinkActiveOptions]="{ exact: true }"
        >Todas</a
      >
      <a routerLink="/ventas/pendientes" routerLinkActive="activa" ariaCurrentWhenActive="page"
        >Pendientes de pago ({{ pendientes() }})</a
      >
    </nav>
  `,
  styles: `
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-bottom: 1.5rem;
    }

    a {
      padding: 0.5rem 1rem;
      border: 1px solid var(--borde);
      border-radius: 6px;
      background: var(--superficie);
      color: var(--texto);
      text-decoration: none;

      &.activa {
        border-color: var(--acento);
        background: color-mix(in srgb, var(--acento) 12%, transparent);
        color: var(--acento);
        box-shadow: inset 0 0 0 1px var(--acento);
      }
    }
  `,
})
export class PestanasVentas {
  private readonly ventas = inject(VentasService).ventas;
  protected readonly pendientes = computed(() => this.ventas().filter((v) => saldo(v) > 0).length);
}
