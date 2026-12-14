import { labelCells } from './table-labels';

function table(html: string): HTMLTableElement {
  const t = document.createElement('table');
  t.innerHTML = html;
  return t;
}

describe('labelCells', () => {
  it('names each cell after its column, without the sort arrows', () => {
    const t = table(`
      <thead><tr>
        <th>Folio</th>
        <th><button>Precio <span aria-hidden="true">▲</span></button></th>
      </tr></thead>
      <tbody><tr><td>V-0001</td><td>$10.00</td></tr></tbody>`);
    labelCells(t);
    const cells = Array.from(t.querySelectorAll('td'));
    expect(cells.map((c) => c.dataset['label'])).toEqual(['Folio', 'Precio']);
  });

  it('gives a total over several columns the name of the last one', () => {
    const t = table(`
      <thead><tr><th>Producto</th><th>Cantidad</th><th>Precio</th><th>Importe</th></tr></thead>
      <tfoot><tr>
        <th scope="row">Total</th>
        <td>3</td>
        <td colspan="2"><strong>$30.00</strong></td>
      </tr></tfoot>`);
    labelCells(t);
    const cells = Array.from(t.querySelectorAll('td'));
    expect(cells.map((c) => c.dataset['label'])).toEqual(['Cantidad', 'Importe']);
  });

  it('marks the cells with nothing to show', () => {
    const t = table(`
      <thead><tr><th>Nombre</th><th>Detalle</th><th>Elegir</th></tr></thead>
      <tbody><tr><td>Ana</td><td> <!----> </td><td><input type="checkbox" /></td></tr></tbody>`);
    labelCells(t);
    const cells = Array.from(t.querySelectorAll('td'));
    expect(cells.map((c) => c.hasAttribute('data-empty'))).toEqual([false, true, false]);
  });

  it('leaves a table without headers alone', () => {
    const t = table('<tbody><tr><td>Ana</td></tr></tbody>');
    labelCells(t);
    expect(t.querySelector('td')?.dataset['label']).toBeUndefined();
  });
});
