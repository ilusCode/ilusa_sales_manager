import { TestBed } from '@angular/core/testing';
import { CategoriasService } from '../categorias/categorias.service';
import { InventarioService } from '../inventario/inventario.service';
import { NotificacionesService } from './notificaciones.service';

const taza = {
  nombre: 'Taza',
  categoria: 'General',
  descripcion: '',
  costo: 10,
  precio: 20,
  existencia: 5,
  existenciaMinima: 0,
};

describe('NotificacionesService', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  const mensajes = () =>
    TestBed.inject(NotificacionesService)
      .visibles()
      .map((n) => n.mensaje);

  it('avisa cada cambio', () => {
    const inventario = TestBed.inject(InventarioService);
    const categorias = TestBed.inject(CategoriasService);
    expect(mensajes()).toEqual([]);

    const datos = { ...taza, existencia: 0 };
    const { id } = inventario.agregar(datos);
    inventario.modificar(id, datos);
    inventario.eliminar(id);
    categorias.agregar('Hogar');
    expect(mensajes()).toEqual([
      'Se agregó el producto «Taza» con SKU GEN-001.',
      'Se modificó el producto «Taza».',
      'Se eliminó el producto «Taza».',
      'Se creó la categoría «Hogar».',
    ]);
  });

  it('no avisa si el cambio falla', () => {
    const inventario = TestBed.inject(InventarioService);
    const { id } = inventario.agregar(taza);
    const antes = mensajes();
    expect(() => inventario.eliminar(id)).toThrow();
    expect(mensajes()).toEqual(antes);
  });

  it('se quita sola o al cerrarla', () => {
    const servicio = TestBed.inject(NotificacionesService);
    servicio.mostrar('uno');
    servicio.mostrar('dos');
    servicio.cerrar(servicio.visibles()[0].id);
    expect(mensajes()).toEqual(['dos']);
    vi.advanceTimersByTime(6000);
    expect(mensajes()).toEqual([]);
  });
});
