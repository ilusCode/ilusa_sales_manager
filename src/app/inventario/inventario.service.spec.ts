import { TestBed } from '@angular/core/testing';
import { InventarioService } from './inventario.service';
import { CapturaProducto } from './producto';

const datos: CapturaProducto = {
  nombre: 'Camisa',
  categoria: 'Ropa',
  descripcion: '',
  costo: 100,
  precio: 250,
  existencia: 8,
  existenciaMinima: 3,
};

describe('InventarioService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('empieza vacío', () => {
    expect(TestBed.inject(InventarioService).productos()).toEqual([]);
  });

  it('agrega un producto y lo conserva al recargar', () => {
    const { id } = TestBed.inject(InventarioService).agregar(datos);
    TestBed.resetTestingModule();
    expect(TestBed.inject(InventarioService).obtener(id)?.nombre).toBe('Camisa');
  });

  it('modifica solo el producto indicado', () => {
    const servicio = TestBed.inject(InventarioService);
    const a = servicio.agregar(datos);
    const b = servicio.agregar(datos);
    servicio.modificar(a.id, { ...datos, precio: 300 });
    expect(servicio.obtener(a.id)).toMatchObject({ precio: 300, creado: a.creado });
    expect(servicio.obtener(b.id)).toEqual(b);
  });

  it('elimina solo el producto indicado', () => {
    const servicio = TestBed.inject(InventarioService);
    const otro = servicio.agregar(datos);
    const { id } = servicio.agregar({ ...datos, existencia: 0 });
    servicio.eliminar(id);
    expect(servicio.productos()).toEqual([otro]);
  });

  it('no elimina un producto con existencia', () => {
    const servicio = TestBed.inject(InventarioService);
    const { id } = servicio.agregar({ ...datos, existencia: 1 });
    expect(() => servicio.eliminar(id)).toThrow();
    expect(servicio.obtener(id)).toBeDefined();
  });

  it('agrega existencias solo con cantidades enteras positivas', () => {
    const servicio = TestBed.inject(InventarioService);
    const { id } = servicio.agregar(datos);
    servicio.agregarExistencias(id, 5);
    expect(servicio.obtener(id)).toMatchObject({ existencia: 13, precio: datos.precio });
    for (const cantidad of [0, -1, 1.5, NaN]) {
      expect(() => servicio.agregarExistencias(id, cantidad)).toThrow();
    }
    expect(servicio.obtener(id)?.existencia).toBe(13);
  });

  it('genera SKU consecutivos por categoría sin reutilizar los eliminados', () => {
    const servicio = TestBed.inject(InventarioService);
    const vacio = { ...datos, existencia: 0 };
    expect(servicio.agregar(vacio).sku).toBe('ROP-001');
    const segundo = servicio.agregar(vacio);
    expect(segundo.sku).toBe('ROP-002');
    expect(servicio.agregar({ ...vacio, categoria: 'Hogar' }).sku).toBe('HOG-001');
    servicio.eliminar(segundo.id);
    TestBed.resetTestingModule();
    expect(TestBed.inject(InventarioService).agregar(vacio).sku).toBe('ROP-003');
  });

  it('conserva el SKU aunque cambie la categoría', () => {
    const servicio = TestBed.inject(InventarioService);
    const { id } = servicio.agregar(datos);
    servicio.modificar(id, { ...datos, categoria: 'Hogar' });
    expect(servicio.obtener(id)).toMatchObject({ sku: 'ROP-001', categoria: 'Hogar' });
  });

  it('respalda los datos ilegibles', () => {
    localStorage.setItem('ilusia.inventario', '{roto');
    expect(TestBed.inject(InventarioService).productos()).toEqual([]);
    expect(localStorage.getItem('ilusia.inventario.respaldo')).toBe('{roto');
  });
});
