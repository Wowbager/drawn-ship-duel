/** A small window above the button in the dock that called for it. Closes with Escape or a press beside it. */
import { panel } from '../../pieces.ts';
import type { Child } from '../../ui.ts';

export function popUp(host: () => HTMLElement, button: HTMLElement, title: string, fill: () => Child[]) {
  let open: HTMLElement | null = null;
  const shut = () => {
    if (!open) return;
    // Leaving a text field counts as being done with it.
    if (open.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    open.remove(); open = null; button.setAttribute('aria-expanded', 'false'); removeEventListener('pointerdown', away, true); removeEventListener('keydown', escape, true); removeEventListener('resize', turned);
  };
  // Its place no longer fits after the phone was turned. A keyboard that opens for the name must not close it.
  let wide = innerWidth;
  const turned = () => { if (innerWidth !== wide) shut(); };
  const away = (e: Event) => { if (!button.contains(e.target as Node) && !open?.contains(e.target as Node)) shut(); };
  const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); shut(); button.focus(); } };
  button.setAttribute('aria-expanded', 'false');
  button.addEventListener('click', () => {
    if (open) { shut(); return; }
    open = panel(title, { class: 'solid pop' }, ...fill());
    wide = innerWidth; host().append(open); button.setAttribute('aria-expanded', 'true');
    const at = button.getBoundingClientRect().left - host().getBoundingClientRect().left;
    open.style.left = `${Math.max(12, Math.min(at, innerWidth - open.offsetWidth - 12))}px`;
    addEventListener('pointerdown', away, true); addEventListener('keydown', escape, true); addEventListener('resize', turned);
  });
  return shut;
}
