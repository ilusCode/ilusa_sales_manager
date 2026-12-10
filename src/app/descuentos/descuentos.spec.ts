import { TestBed } from '@angular/core/testing';
import { HistorialService } from '../historial/historial.service';
import { InventarioService } from '../inventario/inventario.service';
import { CarritoService } from '../ventas/carrito.service';
import { VentasService } from '../ventas/ventas.service';
import { calcular, DatosDescuento, estado } from './descuento';
import { DescuentosService } from './descuentos.service';

const base: DatosDescuento = {
  nombre: 'Promo',
  tipo: 'porcentaje',
  valor: 10,
  alcance: 'venta',
  categoria: '',
  productos: [],
  compraMinima: 0,
  desde: '',
  hasta: '',
  activo: true,
};

const lineas = [
  { productoId: 'a', categoria: 'Hogar', precio: 19.99, costo: 12.5, cantidad: 3 },
  { productoId: 'b', categoria: 'Ropa', precio: 100, costo: 60, cantidad: 2 },
];

describe('calcular', () => {
  it.each([
    ['porcentaje a la venta', {}, 26],
    ['porcentaje a una categoría', { alcance: 'categoria', categoria: 'Hogar' }, 6],
    ['porcentaje a productos', { alcance: 'productos', productos: ['b'] }, 20],
    ['pesos a la venta', { tipo: 'monto', valor: 50.5 }, 50.5],
    ['pesos que pasan del total', { tipo: 'monto', valor: 1000 }, 259.97],
    ['pesos por pieza', { tipo: 'monto', valor: 5, alcance: 'categoria', categoria: 'Hogar' }, 15],
    [
      'pesos por pieza que pasan del precio',
      { tipo: 'monto', valor: 30, alcance: 'productos', productos: ['a'] },
      59.97,
    ],
    ['precio de compra', { tipo: 'costo' }, 102.47],
    [
      'precio de compra en una categoría',
      { tipo: 'costo', alcance: 'categoria', categoria: 'Ropa' },
      80,
    ],
    ['compra mínima cumplida', { compraMinima: 259.97 }, 26],
    ['compra mínima sin cumplir', { compraMinima: 259.98 }, 0],
    ['nada que coincida', { alcance: 'categoria', categoria: 'Otra' }, 0],
  ] as [string, Partial<DatosDescuento>, number][])('%s', (_, cambios, esperado) => {
    expect(calcular({ ...base, ...cambios }, lineas)).toBe(esperado);
  });
});

it('a precio de compra no sube precios ni regala lo que no tiene costo', () => {
  const linea = { productoId: 'a', categoria: 'Hogar', precio: 50, cantidad: 1 };
  const costo = { ...base, tipo: 'costo' as const };
  expect(calcular(costo, [{ ...linea, costo: 80 }])).toBe(0);
  expect(calcular(costo, [{ ...linea, costo: 0 }])).toBe(0);
});

it('el descuento a precio de compra ya existe y no reaparece al eliminarlo', () => {
  localStorage.clear();
  const [inicial, ...otros] = TestBed.inject(DescuentosService).descuentos();
  expect([inicial.nombre, otros.length]).toEqual(['Precio de compra', 0]);
  TestBed.inject(DescuentosService).eliminar(inicial.id);
  TestBed.resetTestingModule();
  expect(TestBed.inject(DescuentosService).descuentos()).toEqual([]);
});

it('estado incluye el primer y el último día', () => {
  const d = { ...base, desde: '2026-12-10', hasta: '2026-12-12' };
  expect(
    ['2026-12-09', '2026-12-10', '2026-12-12', '2026-12-13'].map((dia) => estado(d, dia)),
  ).toEqual(['programado', 'vigente', 'vigente', 'vencido']);
  expect(estado({ ...d, activo: false }, '2026-12-10')).toBe('inactivo');
});

describe('descuentos en una venta', () => {
  beforeEach(() => localStorage.clear());

  function preparar() {
    const descuentos = TestBed.inject(DescuentosService);
    const carrito = TestBed.inject(CarritoService);
    const producto = TestBed.inject(InventarioService).agregar({
      nombre: 'Taza',
      categoria: 'General',
      descripcion: '',
      costo: 100,
      precio: 150,
      existencia: 10,
      existenciaMinima: 3,
    });
    const { id } = descuentos.agregar(base);
    carrito.agregar(producto);
    carrito.descuentoId.set(id);
    return { descuentos, carrito, producto, id };
  }

  it('se resta del total y se conserva aunque después se elimine', () => {
    const { descuentos, carrito, producto, id } = preparar();
    expect([carrito.subtotal(), carrito.total()]).toEqual([150, 135]);
    const ventas = TestBed.inject(VentasService);
    const venta = ventas.registrar({
      lineas: [{ productoId: producto.id, cantidad: 1 }],
      formaPago: 'efectivo',
      descuentoId: id,
      recibido: 135,
    });
    descuentos.eliminar(id);
    expect(ventas.obtener(venta.id)).toMatchObject({
      total: 135,
      descuento: { nombre: 'Promo', importe: 15 },
    });
    expect(carrito.total()).toBe(150);
    const tipos = TestBed.inject(HistorialService)
      .movimientos()
      .map((m) => m.tipo);
    expect(tipos).toEqual(['agregar', 'descuentoAgregado', 'venta', 'descuentoEliminado']);
  });

  it('no se puede usar si está inactivo', () => {
    const { descuentos, carrito, producto, id } = preparar();
    descuentos.activar(id, false);
    expect(carrito.total()).toBe(150);
    expect(() =>
      TestBed.inject(VentasService).registrar({
        lineas: [{ productoId: producto.id, cantidad: 1 }],
        formaPago: 'efectivo',
        descuentoId: id,
      }),
    ).toThrow();
    expect(TestBed.inject(VentasService).ventas()).toEqual([]);
  });

  it('se conserva al recargar y no permite nombres repetidos', () => {
    const { descuentos, id } = preparar();
    descuentos.modificar(id, { ...base, valor: 20 });
    TestBed.resetTestingModule();
    const otro = TestBed.inject(DescuentosService);
    expect(otro.obtener(id)?.valor).toBe(20);
    expect(otro.nombreRepetido(' PROMO ')).toBe(true);
    expect(otro.nombreRepetido('Promo', id)).toBe(false);
  });
});
