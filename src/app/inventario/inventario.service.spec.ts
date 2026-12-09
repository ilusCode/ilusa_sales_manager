import { TestBed } from '@angular/core/testing';
import { InventarioService } from './inventario.service';
import { DatosProducto } from './producto';

const datos: DatosProducto = {
  sku: 'CAM-01',
  nombre: 'Camisa',
  categoria: 'Ropa',
  descripcion: '',
  costo: 100,
  precio: 250,
  existencia: 8,
  existenciaMinima: 3,
};

describe('InventarioService', () => {
  beforeEach(() => localStorage.clear());

  it('agrega un producto y lo conserva al recargar', () => {
    const { id } = TestBed.inject(InventarioService).agregar(datos);
    TestBed.resetTestingModule();
    expect(TestBed.inject(InventarioService).obtener(id)?.nombre).toBe('Camisa');
  });

  it('modifica solo el producto indicado', () => {
    const servicio = TestBed.inject(InventarioService);
    const a = servicio.agregar(datos);
    const b = servicio.agregar({ ...datos, sku: 'CAM-02' });
    servicio.modificar(a.id, { ...datos, precio: 300 });
    expect(servicio.obtener(a.id)).toMatchObject({ precio: 300, creado: a.creado });
    expect(servicio.obtener(b.id)).toEqual(b);
  });

  it('detecta SKU repetidos sin contar el propio producto', () => {
    const servicio = TestBed.inject(InventarioService);
    const { id } = servicio.agregar(datos);
    expect(servicio.existeSku(' cam-01 ')).toBe(true);
    expect(servicio.existeSku('CAM-01', id)).toBe(false);
  });

  it('respalda los datos ilegibles', () => {
    localStorage.setItem('ilusia.inventario', '{roto');
    expect(TestBed.inject(InventarioService).productos()).toEqual([]);
    expect(localStorage.getItem('ilusia.inventario.respaldo')).toBe('{roto');
  });
});
