import { TestBed } from '@angular/core/testing';
import { ClientesService } from '../clientes/clientes.service';
import { HistorialService } from '../historial/historial.service';
import { InventarioService } from '../inventario/inventario.service';
import { CarritoService } from './carrito.service';
import { pagado, saldo, textoPago } from './venta';
import { VentasService } from './ventas.service';

const datos = {
  nombre: 'Taza',
  categoria: 'Hogar',
  descripcion: '',
  costo: 10,
  precio: 19.9,
  existencia: 5,
  existenciaMinima: 0,
};

describe('VentasService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  function preparar() {
    const inventario = TestBed.inject(InventarioService);
    const ventas = TestBed.inject(VentasService);
    const { id } = inventario.agregar(datos);
    const vender = (cantidad: number, recibido?: number) =>
      ventas.registrar({
        lineas: [{ productoId: id, cantidad }],
        formaPago: 'efectivo',
        recibido,
      });
    return { inventario, ventas, id, vender };
  }

  it('registra la venta, descuenta existencias y lo conserva al recargar', () => {
    const { inventario, id, vender } = preparar();
    const venta = vender(3, 100);
    expect(venta).toMatchObject({ folio: 'V-0001', total: 59.7, recibido: 100 });
    expect(inventario.obtener(id)?.existencia).toBe(2);
    expect(vender(1).folio).toBe('V-0002');
    TestBed.resetTestingModule();
    expect(TestBed.inject(VentasService).obtener(venta.id)?.lineas[0].nombre).toBe('Taza');
    expect(TestBed.inject(InventarioService).obtener(id)?.existencia).toBe(1);
  });

  it('no vende más de lo que hay, cantidades inválidas ni pagos incompletos', () => {
    const { inventario, ventas, id, vender } = preparar();
    for (const cantidad of [6, 0, -1, 1.5, NaN]) expect(() => vender(cantidad)).toThrow();
    expect(() => vender(1, 19)).toThrow();
    expect(() => ventas.registrar({ lineas: [], formaPago: 'tarjeta' })).toThrow();
    expect(ventas.ventas()).toEqual([]);
    expect(localStorage.getItem('ilusia.ventas')).not.toContain('Taza');
    expect(inventario.obtener(id)?.existencia).toBe(5);
  });

  it('al cancelar devuelve las existencias una sola vez', () => {
    const { inventario, ventas, id, vender } = preparar();
    const venta = vender(5);
    ventas.cancelar(venta.id);
    ventas.cancelar(venta.id);
    expect(ventas.obtener(venta.id)?.cancelada).toBeDefined();
    expect(inventario.obtener(id)?.existencia).toBe(5);
    const movimientos = TestBed.inject(HistorialService).movimientos().slice(1);
    expect(movimientos.map((m) => [m.tipo, m.venta?.folio, m.cambios])).toEqual([
      ['venta', 'V-0001', [{ campo: 'existencia', antes: 5, despues: 0 }]],
      ['cancelacion', 'V-0001', [{ campo: 'existencia', antes: 0, despues: 5 }]],
    ]);
  });

  it('se puede cancelar aunque el producto ya no exista', () => {
    const { inventario, ventas, id, vender } = preparar();
    const venta = vender(5);
    inventario.eliminar(id);
    ventas.cancelar(venta.id);
    expect(ventas.obtener(venta.id)?.cancelada).toBeDefined();
  });

  it('conserva el nombre del cliente aunque después se elimine', () => {
    const { ventas, id } = preparar();
    const clientes = TestBed.inject(ClientesService);
    const cliente = clientes.agregar({ nombre: 'Ana', telefono: '', correo: '', direccion: '' });
    const carrito = TestBed.inject(CarritoService);
    carrito.clienteId.set(cliente.id);
    expect(carrito.cliente()?.nombre).toBe('Ana');
    const captura = {
      lineas: [{ productoId: id, cantidad: 1 }],
      formaPago: 'tarjeta' as const,
      clienteId: cliente.id,
    };
    const venta = ventas.registrar(captura);
    clientes.eliminar(cliente.id);
    expect(carrito.cliente()).toBeUndefined();
    expect(ventas.obtener(venta.id)?.cliente).toEqual({ id: cliente.id, nombre: 'Ana' });
    expect(() => ventas.registrar(captura)).toThrow();
    expect(ventas.registrar({ ...captura, clienteId: undefined }).cliente).toBeUndefined();
  });

  it('cobra en partes una venta pendiente de pago', () => {
    const { ventas, id } = preparar();
    const cliente = TestBed.inject(ClientesService).agregar({
      nombre: 'Ana',
      telefono: '',
      correo: '',
      direccion: '',
    });
    const captura = {
      lineas: [{ productoId: id, cantidad: 2 }],
      formaPago: 'pendiente' as const,
    };
    expect(() => ventas.registrar(captura)).toThrow();
    const { id: ventaId, total } = ventas.registrar({ ...captura, clienteId: cliente.id });
    const actual = () => ventas.obtener(ventaId)!;
    expect([total, saldo(actual()), textoPago(actual())]).toEqual([
      39.8,
      39.8,
      'Pendiente de pago',
    ]);

    for (const importe of [0, -1, NaN, 0.004, 39.81]) {
      expect(() => ventas.registrarPago(ventaId, importe, 'efectivo')).toThrow();
    }
    ventas.registrarPago(ventaId, 10.1, 'efectivo');
    expect([pagado(actual()), saldo(actual())]).toEqual([10.1, 29.7]);
    ventas.registrarPago(ventaId, 29.7, 'tarjeta');
    expect([saldo(actual()), textoPago(actual())]).toEqual([0, 'Efectivo, Tarjeta']);
    expect(() => ventas.registrarPago(ventaId, 1, 'efectivo')).toThrow();

    ventas.quitarPago(ventaId, actual().pagos![0].id);
    TestBed.resetTestingModule();
    const recargadas = TestBed.inject(VentasService);
    expect(saldo(recargadas.obtener(ventaId)!)).toBe(10.1);
    recargadas.cancelar(ventaId);
    expect(saldo(recargadas.obtener(ventaId)!)).toBe(0);
    const pagos = TestBed.inject(HistorialService)
      .movimientos()
      .filter((m) => m.tipo.startsWith('pago'));
    expect(pagos.map((m) => [m.tipo, m.nombre])).toEqual([
      ['pago', 'Ana'],
      ['pago', 'Ana'],
      ['pagoQuitado', 'Ana'],
    ]);
  });

  it('el carrito respeta la existencia y omite productos eliminados', () => {
    const { inventario, id, vender } = preparar();
    const carrito = TestBed.inject(CarritoService);
    for (let i = 0; i < 7; i++) carrito.agregar(inventario.obtener(id)!);
    expect(carrito.cantidad(id)).toBe(5);
    expect(carrito.total()).toBe(99.5);
    expect(carrito.valido()).toBe(true);
    vender(5);
    expect(carrito.valido()).toBe(false);
    inventario.eliminar(id);
    expect(carrito.lineas()).toEqual([]);
  });
});
