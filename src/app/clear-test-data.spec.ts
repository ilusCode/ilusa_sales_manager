import { clearTestData } from './clear-test-data';

describe('clearTestData', () => {
  beforeEach(() => localStorage.clear());

  it('clears products, categories, sales and history only once, with a backup', () => {
    const cleared = ['inventario', 'categorias', 'ventas', 'historial'].map((c) => `ilusia.${c}`);
    cleared.forEach((key) => localStorage.setItem(key, `[${key}]`));
    localStorage.setItem('ilusia.clientes', 'clientes');

    clearTestData();
    for (const key of cleared) expect(localStorage.getItem(key)).toBeNull();
    expect(localStorage.getItem('ilusia.clientes')).toBe('clientes');
    const backup = JSON.parse(localStorage.getItem('ilusia.antes-de-vaciar')!);
    expect(backup['ilusia.ventas']).toBe('[ilusia.ventas]');

    localStorage.setItem('ilusia.ventas', 'new');
    clearTestData();
    expect(localStorage.getItem('ilusia.ventas')).toBe('new');
  });

  it('clears only the sales again, without losing the first backup', () => {
    localStorage.setItem('ilusia.vaciado', 'yes');
    localStorage.setItem('ilusia.vaciado.historial', 'yes');
    localStorage.setItem('ilusia.antes-de-vaciar', 'first');
    localStorage.setItem('ilusia.inventario', 'productos');
    localStorage.setItem('ilusia.ventas', 'ventas');
    clearTestData();
    expect(localStorage.getItem('ilusia.ventas')).toBeNull();
    expect(localStorage.getItem('ilusia.inventario')).toBe('productos');
    expect(localStorage.getItem('ilusia.antes-de-vaciar')).toBe('first');
    expect(localStorage.getItem('ilusia.antes-de-vaciar.ventas')).toContain('ventas');
  });
});
