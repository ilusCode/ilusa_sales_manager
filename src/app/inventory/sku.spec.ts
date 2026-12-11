import { nextSku } from './sku';

describe('nextSku', () => {
  it('starts at 001 with the first letters of the category', () => {
    expect(nextSku('Papelería', [])).toBe('PAP-001');
    expect(nextSku('Ñandú y más', [])).toBe('NAN-001');
    expect(nextSku('TV', [])).toBe('TV-001');
    expect(nextSku('***', [])).toBe('GEN-001');
  });

  it('continues after the highest of its category', () => {
    expect(nextSku('Ropa', ['ROP-001', 'rop-009', 'HOG-050', 'ROP-X', 'XROP-99'])).toBe('ROP-010');
    expect(nextSku('Ropa', ['ROP-999'])).toBe('ROP-1000');
  });
});
