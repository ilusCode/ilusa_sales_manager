import { toLines, truncate } from './text';

describe('toLines', () => {
  it('breaks between words without exceeding the maximum', () => {
    const name = 'Caja nano de almacenamiento negra tapa transparente con ruedas y asas';
    const lines = toLines(name, 40);
    expect(lines).toEqual([
      'Caja nano de almacenamiento negra tapa',
      'transparente con ruedas y asas',
    ]);
    expect(toLines('a'.repeat(40), 40).length).toBe(1);
  });

  it('breaks words that do not fit on one line', () => {
    expect(toLines(`uno ${'x'.repeat(95)} dos`, 40).map((l) => l.length)).toEqual([3, 40, 40, 19]);
  });
});

it('shortens long texts, counting the ellipsis', () => {
  expect(truncate('Taza', 50)).toBe('Taza');
  expect(truncate('a'.repeat(50), 50)).toBe('a'.repeat(50));
  expect(truncate('a'.repeat(51), 50)).toBe('a'.repeat(49) + '…');
  expect(truncate('Caja nano 🎧🎧', 11)).toBe('Caja nano…');
});
