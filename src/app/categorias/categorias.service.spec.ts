import { TestBed } from '@angular/core/testing';
import { InventarioService } from '../inventario/inventario.service';
import { CategoriasService } from './categorias.service';

describe('CategoriasService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('agrega una categoría y la conserva al recargar', () => {
    TestBed.inject(CategoriasService).agregar('Ropa');
    TestBed.resetTestingModule();
    expect(TestBed.inject(CategoriasService).nombres()).toEqual(['Ropa']);
  });

  it('asigna un icono según el nombre y respeta el elegido', () => {
    const servicio = TestBed.inject(CategoriasService);
    servicio.agregar('Ropa de niños');
    servicio.agregar('Varios', 'regalos');
    expect(servicio.icono('Ropa de niños')).toBe('ropa');
    expect(servicio.icono('General')).toBe('etiqueta');
    TestBed.resetTestingModule();
    expect(TestBed.inject(CategoriasService).icono('Varios')).toBe('regalos');
  });

  it('conserva las categorías guardadas antes de que hubiera iconos', () => {
    localStorage.setItem('ilusia.categorias', JSON.stringify(['Electrónica', 'General']));
    expect(TestBed.inject(CategoriasService).categorias()).toEqual([
      { nombre: 'Electrónica', icono: 'electronica' },
      { nombre: 'General', icono: 'etiqueta' },
    ]);
  });

  it('detecta repetidas sin distinguir mayúsculas ni acentos', () => {
    const servicio = TestBed.inject(CategoriasService);
    servicio.agregar('Electrónica');
    expect(servicio.existe(' electronica ')).toBe(true);
    expect(servicio.existe('Hogar')).toBe(false);
  });

  it('conserva una categoría aunque su último producto cambie a otra', () => {
    const inventario = TestBed.inject(InventarioService);
    const servicio = TestBed.inject(CategoriasService);
    const producto = inventario.agregar({
      nombre: 'Taza',
      categoria: 'General',
      descripcion: '',
      costo: 10,
      precio: 20,
      existencia: 5,
      existenciaMinima: 0,
    });
    servicio.agregar('Ropa');
    inventario.modificar(producto.id, { ...producto, categoria: 'Ropa' });
    expect(servicio.nombres()).toEqual(['General', 'Ropa']);
  });
});
