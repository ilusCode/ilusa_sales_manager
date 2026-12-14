/**
 * On the phone each row of a table is shown as a card, with the column
 * headers hidden. So that every value still says what it is, each cell
 * carries the name of its column in `data-label`, which the styles show
 * beside it.
 */

/** The visible text of a header, without arrows and other marks. */
function headerText(th: HTMLTableCellElement): string {
  const copy = th.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((e) => e.remove());
  return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** Names each cell of the body and footer of a table after its column, and marks the empty ones. */
export function labelCells(table: HTMLTableElement): void {
  const headers = table.tHead?.rows[0]?.cells;
  if (!headers) return;
  const names: string[] = [];
  for (const th of Array.from(headers)) {
    const name = headerText(th);
    for (let i = 0; i < th.colSpan; i++) names.push(name);
  }
  const rows = [...Array.from(table.tBodies), ...(table.tFoot ? [table.tFoot] : [])].flatMap(
    (section) => Array.from(section.rows),
  );
  for (const row of rows) {
    let column = 0;
    for (const cell of Array.from(row.cells)) {
      column += cell.colSpan;
      if (cell.tagName !== 'TD') continue;
      // A cell over several columns, like a total, belongs to the last one.
      const name = names[column - 1] ?? '';
      if (cell.dataset['label'] !== name) cell.dataset['label'] = name;
      // A cell with nothing to show is left out of the card.
      const empty = !cell.textContent?.trim() && !cell.querySelector('img, svg, input, select');
      if (cell.hasAttribute('data-empty') !== empty) cell.toggleAttribute('data-empty', empty);
    }
  }
}

/** Keeps the tables inside `root` labeled while the pages change. Returns how to stop. */
export function watchTables(root: HTMLElement): () => void {
  let pending = false;
  const label = () => root.querySelectorAll('table').forEach(labelCells);
  const observer = new MutationObserver(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      label();
    });
  });
  // Only the structure and the text are watched, so the labels set here do not trigger it again.
  observer.observe(root, { childList: true, subtree: true, characterData: true });
  label();
  return () => observer.disconnect();
}
