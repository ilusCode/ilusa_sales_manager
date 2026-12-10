import { TestBed } from '@angular/core/testing';
import { CategoriasService } from '../categorias/categorias.service';
import { InventarioService } from '../inventario/inventario.service';
import { HistorialService } from './historial.service';

const taza = {
  nombre: 'Taza',
  categoria: 'General',
  descripcion: '',
  costo: 100,
  precio: 150,
  existencia: 10,
  existenciaMinima: 3,
};

describe('HistorialService', () => {
  beforeEach(() => localStorage.clear());

  it('registra cada cambio y lo conserva al recargar', () => {
    const inventario = TestBed.inject(InventarioService);
    const categorias = TestBed.inject(CategoriasService);
    expect(TestBed.inject(HistorialService).movimientos()).toEqual([]);

    const datos = { ...taza, existencia: 1 };
    const { id } = inventario.agregar(datos);
    inventario.modificar(id, { ...datos, precio: 200 });
    inventario.agregarExistencias(id, 4);
    inventario.modificar(id, { ...datos, precio: 200, existencia: 0 });
    inventario.eliminar(id);
    categorias.agregar('Juguetes');

    TestBed.resetTestingModule();
    const movimientos = TestBed.inject(HistorialService).movimientos();
    expect(movimientos.map((m) => m.tipo)).toEqual([
      'agregar',
      'modificar',
      'existencias',
      'modificar',
      'eliminar',
      'categoria',
    ]);
    expect(movimientos[1].cambios).toEqual([{ campo: 'precio', antes: 150, despues: 200 }]);
    expect(movimientos[2].cambios).toEqual([{ campo: 'existencia', antes: 1, despues: 5 }]);
    expect(movimientos[4].cambios).toContainEqual({ campo: 'precio', antes: 200 });
    expect(movimientos[5].nombre).toBe('Juguetes');
  });

  it('no registra intentos fallidos ni guardados sin cambios', () => {
    const inventario = TestBed.inject(InventarioService);
    const producto = inventario.agregar(taza);
    expect(() => inventario.eliminar(producto.id)).toThrow();
    inventario.modificar(producto.id, producto);
    const movimientos = TestBed.inject(HistorialService).movimientos();
    expect(movimientos.map((m) => m.tipo)).toEqual(['agregar']);
  });
});
