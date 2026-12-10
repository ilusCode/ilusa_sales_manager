import { crearPdf } from '../../descargas/pdf';
import { Venta } from '../venta';
import { crearTicket } from './ticket';

const venta: Venta = {
  id: '1',
  folio: 'V-0007',
  fecha: '2026-12-09T18:00:00.000Z',
  formaPago: 'efectivo',
  total: 119.8,
  recibido: 200,
  lineas: [
    {
      productoId: 'a',
      sku: 'HOG-001',
      nombre: 'Lámpara (grande) con un nombre muy largo que no cabe en un solo renglón',
      precio: 59.9,
      costo: 10,
      cantidad: 2,
    },
  ],
};

describe('comprobante', () => {
  it('incluye los datos de la venta sin pasarse del ancho', () => {
    const { renglones, columnas } = crearTicket(venta, 'en-US');
    const textos = renglones.map((r) => r.texto);
    expect(Math.max(...textos.map((t) => t.length))).toBeLessThanOrEqual(columnas);
    const tiene = (inicio: string, fin: string) =>
      expect(textos.some((t) => t.trim().startsWith(inicio) && t.endsWith(fin))).toBe(true);
    tiene('Folio', 'V-0007');
    tiene('2 x $59.90', '$119.80');
    tiene('TOTAL', '$119.80');
    tiene('Cambio', '$80.20');
    expect(textos.join()).not.toContain('CANCELADA');
  });

  it('incluye al cliente aunque su nombre sea largo', () => {
    const con = (nombre: string) =>
      crearTicket({ ...venta, cliente: { id: 'c', nombre } }, 'en-US').renglones.map(
        (r) => r.texto,
      );
    expect(con('Ana López')).toContain('Cliente' + 'Ana López'.padStart(29));
    const textos = con('Distribuidora Comercial de Papelería y Regalos del Norte');
    expect(Math.max(...textos.map((t) => t.length))).toBeLessThanOrEqual(36);
    expect(textos.join(' ')).toContain('Cliente: Distribuidora Comercial de Papelería y Regalos');
    expect(crearTicket(venta, 'en-US').renglones.some((r) => r.texto.includes('Cliente'))).toBe(
      false,
    );
  });

  it('muestra lo que falta de una venta pendiente', () => {
    const { renglones } = crearTicket(
      {
        ...venta,
        formaPago: 'pendiente',
        recibido: undefined,
        pagos: [{ id: 'p', fecha: venta.fecha, importe: 20, formaPago: 'efectivo' }],
      },
      'en-US',
    );
    const textos = renglones.map((r) => r.texto.replace(/\s+/g, ' '));
    expect(textos).toContain('Forma de pago Pendiente de pago');
    expect(textos).toContain('Pagado $20.00');
    expect(textos).toContain('Saldo pendiente $99.80');
  });

  it('avisa si la venta se canceló', () => {
    const { renglones } = crearTicket({ ...venta, cancelada: venta.fecha }, 'en-US');
    expect(renglones.some((r) => r.texto.includes('VENTA CANCELADA'))).toBe(true);
  });

  it('el PDF escapa los paréntesis y su índice apunta a cada objeto', () => {
    const bytes = crearPdf({ ...crearTicket(venta, 'en-US'), titulo: 'Café 🎧' });
    const pdf = String.fromCharCode(...bytes);
    expect(pdf).toContain('L\xE1mpara \\(grande\\)');
    expect(pdf).toContain('(Caf\xE9 ?)');
    const posiciones = [...pdf.matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    expect(posiciones.length).toBe(7);
    posiciones.forEach((p, i) => expect(pdf.slice(p).startsWith(`${i + 1} 0 obj`)).toBe(true));
  });
});
