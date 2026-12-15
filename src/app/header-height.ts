/**
 * The menu bar stays at the top of the screen while the page scrolls. Its height changes with the
 * width of the screen (on narrower ones the menu takes a second row), so it is kept in
 * `--header-height` on the page, for what also sticks to the top, like the cart of a sale, to stay
 * just below it.
 */
export function watchHeaderHeight(
  header: HTMLElement,
  root: HTMLElement = document.documentElement,
): () => void {
  const update = () =>
    root.style.setProperty('--header-height', `${header.getBoundingClientRect().height}px`);
  update();
  // Every browser has it; the test runner does not.
  const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(update);
  observer?.observe(header);
  return () => {
    observer?.disconnect();
    root.style.removeProperty('--header-height');
  };
}
