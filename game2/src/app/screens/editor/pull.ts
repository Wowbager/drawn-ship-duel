/** Pulling something out of a list and onto the ship. */
import type { Carry } from './stage.ts';

/** How long a finger rests on a part before it comes loose. A swipe before that scrolls the list. */
const HOLD = 230;
/** Lets a part be pulled out of the list: with the mouse at once, with a finger sideways or after resting on it. */
export function pullable(row: HTMLElement, lift: () => Carry | null) {
  row.addEventListener('pointerdown', (e) => {
    if (e.button || !e.isPrimary) return;
    const touch = e.pointerType === 'touch', from = { x: e.clientX, y: e.clientY };
    let carry: Carry | null = null, last = e;
    delete row.dataset.pulled;
    const loose = () => { clearTimeout(timer); carry = lift(); if (!carry) { end(); return; } row.dataset.pulled = ''; carry.move(last); };
    const timer = touch ? window.setTimeout(loose, HOLD) : 0;
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      last = m;
      if (carry) { carry.move(m); return; }
      const dx = Math.abs(m.clientX - from.x), dy = Math.abs(m.clientY - from.y);
      if (touch ? dx > 9 && dx > dy : Math.hypot(dx, dy) > 5) loose();
      else if (touch && dy > 9) end();
    };
    const up = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      const c = carry; end();
      // A slow press that went nowhere is still a press.
      if (c && Math.hypot(m.clientX - from.x, m.clientY - from.y) < 12) { c.cancel(); delete row.dataset.pulled; return; }
      if (m.type === 'pointerup') c?.drop(); else c?.cancel();
    };
    // Once a part is loose, the same finger must not scroll the list any more.
    const still = (t: TouchEvent) => { if (carry && t.cancelable) t.preventDefault(); };
    const end = () => { clearTimeout(timer); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); row.removeEventListener('touchmove', still); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); row.addEventListener('touchmove', still, { passive: false });
  });
  row.addEventListener('contextmenu', (e) => e.preventDefault());
}
/** True once after a pull: the click that ends it is no press. */
export function wasPulled(row: HTMLElement): boolean { const was = 'pulled' in row.dataset; delete row.dataset.pulled; return was; }
