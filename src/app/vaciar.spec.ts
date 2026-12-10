import { TestBed } from '@angular/core/testing';
import { CategoriasService } from './categorias/categorias.service';
import { DescuentosService } from './descuentos/descuentos.service';
import { HistorialService } from './historial/historial.service';
import { InventarioService } from './inventario/inventario.service';
import { vaciarDatosDePrueba } from './vaciar';
import { VentasService } from './ventas/ventas.service';

const datos = {
  nombre: 'Taza',
  categoria: 'Hogar',
  descripcion: '',
  costo: 10,
  precio: 20,
  existencia: 5,
  existenciaMinima: 0,
};

describe('vaciarDatosDePrueba', () => {
  beforeEach(() => localStorage.clear());

  it('elimina productos, categorías, ventas e historial una sola vez, con copia', () => {
    const { id } = TestBed.inject(InventarioService).agregar(datos);
    TestBed.inject(CategoriasService).agregar('Ropa');
    TestBed.inject(VentasService).registrar({
      lineas: [{ productoId: id, cantidad: 1 }],
      formaPago: 'tarjeta',
    });
    const inventario = localStorage.getItem('ilusia.inventario');
    const historial = localStorage.getItem('ilusia.historial');

    vaciarDatosDePrueba();
    TestBed.resetTestingModule();
    expect(TestBed.inject(InventarioService).productos()).toEqual([]);
    expect(TestBed.inject(CategoriasService).categorias()).toEqual([]);
    expect(TestBed.inject(VentasService).ventas()).toEqual([]);
    expect(TestBed.inject(HistorialService).movimientos()).toEqual([]);
    expect(TestBed.inject(DescuentosService).descuentos().length).toBe(1);
    const copia = JSON.parse(localStorage.getItem('ilusia.antes-de-vaciar')!);
    expect(copia['ilusia.inventario']).toBe(inventario);
    expect(copia['ilusia.ventas']).toContain('Taza');
    const otra = JSON.parse(localStorage.getItem('ilusia.antes-de-vaciar.historial')!);
    expect(otra['ilusia.historial']).toBe(historial);

    TestBed.inject(InventarioService).agregar(datos);
    vaciarDatosDePrueba();
    TestBed.resetTestingModule();
    expect(TestBed.inject(InventarioService).productos().length).toBe(1);
    expect(TestBed.inject(HistorialService).movimientos().length).toBe(1);
  });

  it('si lo demás ya se había eliminado, solo elimina el historial', () => {
    localStorage.setItem('ilusia.vaciado', 'sí');
    TestBed.inject(InventarioService).agregar(datos);
    vaciarDatosDePrueba();
    TestBed.resetTestingModule();
    expect(TestBed.inject(InventarioService).productos().length).toBe(1);
    expect(TestBed.inject(HistorialService).movimientos()).toEqual([]);
  });

  it('vuelve a eliminar solo las ventas, sin perder la primera copia', () => {
    localStorage.setItem('ilusia.vaciado', 'sí');
    localStorage.setItem('ilusia.vaciado.historial', 'sí');
    localStorage.setItem('ilusia.antes-de-vaciar', 'primera');
    const { id } = TestBed.inject(InventarioService).agregar(datos);
    const ventas = TestBed.inject(VentasService);
    const vender = () =>
      ventas.registrar({ lineas: [{ productoId: id, cantidad: 2 }], formaPago: 'tarjeta' });
    vender();
    vaciarDatosDePrueba();
    TestBed.resetTestingModule();
    expect(TestBed.inject(VentasService).ventas()).toEqual([]);
    expect(TestBed.inject(InventarioService).obtener(id)?.existencia).toBe(3);
    expect(TestBed.inject(HistorialService).movimientos().length).toBe(2);
    expect(localStorage.getItem('ilusia.antes-de-vaciar')).toBe('primera');
    expect(localStorage.getItem('ilusia.antes-de-vaciar.ventas')).toContain('Taza');
  });
});
