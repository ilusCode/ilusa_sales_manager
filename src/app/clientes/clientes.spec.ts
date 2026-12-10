import { TestBed } from '@angular/core/testing';
import { HistorialService } from '../historial/historial.service';
import { esCorreo, leerTelefono, textoTelefono } from './cliente';
import { ClientesService } from './clientes.service';

const datos = {
  nombre: 'Ana López',
  telefono: '5512345678',
  correo: 'ana@ejemplo.com',
  direccion: 'Calle 1',
};

it('lee teléfonos escritos de distintas formas', () => {
  for (const t of ['5512345678', '55 1234 5678', '(55) 1234-5678', '+52 55 1234 5678']) {
    expect(leerTelefono(t)).toBe('5512345678');
  }
  for (const t of ['', '123', '55123456789', 'abc5512345678']) {
    expect(leerTelefono(t)).toBeUndefined();
  }
  expect(textoTelefono('5512345678')).toBe('55 1234 5678');
  expect(textoTelefono('2221234567')).toBe('222 123 4567');
});

it('reconoce correos', () => {
  expect(['a@b.mx', 'a@b', 'a b@c.mx', '@c.mx', 'a@@b.mx'].map(esCorreo)).toEqual([
    true,
    false,
    false,
    false,
    false,
  ]);
});

describe('ClientesService', () => {
  beforeEach(() => localStorage.clear());

  it('agrega, modifica y elimina, y lo conserva al recargar', () => {
    const { id } = TestBed.inject(ClientesService).agregar(datos);
    TestBed.resetTestingModule();
    const servicio = TestBed.inject(ClientesService);
    expect(servicio.obtener(id)).toMatchObject(datos);
    const otro = servicio.agregar({ ...datos, nombre: 'Luis' });
    servicio.modificar(id, { ...datos, telefono: '', correo: 'a@b.mx' });
    expect(servicio.obtener(id)).toMatchObject({ telefono: '', correo: 'a@b.mx' });
    expect(servicio.obtener(otro.id)).toEqual(otro);
    servicio.eliminar(id);
    TestBed.resetTestingModule();
    expect(TestBed.inject(ClientesService).clientes()).toEqual([otro]);
  });

  it('anota los cambios en el historial sin los datos personales', () => {
    const servicio = TestBed.inject(ClientesService);
    const { id } = servicio.agregar(datos);
    servicio.modificar(id, datos);
    servicio.modificar(id, { ...datos, telefono: '5587654321', direccion: '' });
    servicio.eliminar(id);
    const movimientos = TestBed.inject(HistorialService).movimientos();
    expect(movimientos.map((m) => [m.tipo, m.detalle])).toEqual([
      ['clienteAgregado', undefined],
      ['clienteModificado', 'Cambió: Teléfono, Dirección'],
      ['clienteEliminado', undefined],
    ]);
    expect(localStorage.getItem('ilusia.historial')).not.toMatch(/ana@|55\d{8}|Calle/);
  });

  it('detecta clientes repetidos por nombre y teléfono', () => {
    const servicio = TestBed.inject(ClientesService);
    const { id } = servicio.agregar(datos);
    expect(servicio.repetido({ ...datos, nombre: ' ana lopez ' })).toBe(true);
    expect(servicio.repetido(datos, id)).toBe(false);
    expect(servicio.repetido({ ...datos, telefono: '' })).toBe(false);
  });
});
