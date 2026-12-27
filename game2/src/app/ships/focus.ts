/** Redraws part of a page without losing the keyboard's place. Buttons that come back after a redraw share a `data-k`. */
export function keepingFocus(root: HTMLElement, draw: () => void, /** Where to go when the button is gone, as a `data-k`. */ otherwise?: string): void {
  const had = root.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.k : undefined;
  draw();
  if (had === undefined) return;
  const find = (k?: string) => (k ? root.querySelector<HTMLElement>(`[data-k="${CSS.escape(k)}"]:not(:disabled)`) : null);
  (find(had) ?? find(otherwise))?.focus({ preventScroll: true });
}
