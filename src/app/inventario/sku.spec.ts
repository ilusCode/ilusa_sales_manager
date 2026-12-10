import { siguienteSku } from './sku';

describe('siguienteSku', () => {
  it('empieza en 001 con las primeras letras de la categoría', () => {
    expect(siguienteSku('Papelería', [])).toBe('PAP-001');
    expect(siguienteSku('Ñandú y más', [])).toBe('NAN-001');
    expect(siguienteSku('TV', [])).toBe('TV-001');
    expect(siguienteSku('***', [])).toBe('GEN-001');
  });

  it('continúa después del mayor de su categoría', () => {
    expect(siguienteSku('Ropa', ['ROP-001', 'rop-009', 'HOG-050', 'ROP-X', 'XROP-99'])).toBe(
      'ROP-010',
    );
    expect(siguienteSku('Ropa', ['ROP-999'])).toBe('ROP-1000');
  });
});
