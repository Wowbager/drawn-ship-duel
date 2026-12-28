/** The player's own page while it is checked: their photo with every box over it. Boxes can be pressed, pulled at two corners, and walked through with the arrow keys. */
import type { Box } from '../../../core/ship/design.ts';
import { h, isCalm, usesTouch } from '../../ui.ts';
import { arrow, rect } from './marks.ts';
import { arrowAt, boxBetween, isUnsure, markAt, resize, type Cut, type Mark, type Work } from './work.ts';

export type PageDo = {
  /** Null lets go. */
  pick: (key: number | null) => void;
  /** Pressed where nothing was read. */
  missed: (at: { x: number; y: number }) => void;
  /** A corner was pulled; `done` when it was let go. */
  sized: (w: Work, done: boolean) => void;
  /** The arrow of the chosen box was pressed. */
  turned: () => void;
  /** The line where a box divides was pressed, or null for anywhere else. */
  cut: (c: Cut | null) => void;
  /** A box to join with was pressed, or null for anywhere else. */
  joined: (key: number | null) => void;
  /** The player drew a box with the finger. */
  drawn: (b: Box) => void;
};

export type Look = { work: Work; picked: number | null; still: boolean; /** Lines to choose from while a box is split. */ cuts?: Cut[] | null; /** Boxes to choose from while two are joined, or that are asked about together. */ pair?: number[]; joining?: boolean; /** The next drag across the page is a new box. */ drawing?: boolean };

export function pageOf(picture: HTMLImageElement, look: () => Look, act: PageDo) {
  const { columns, rows } = look().work, svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'overlay'); svg.setAttribute('viewBox', `0 0 ${columns} ${rows}`); svg.setAttribute('aria-hidden', 'true');
  picture.className = 'picture'; picture.alt = 'Your drawing, straightened'; picture.draggable = false;
  const page = h('div', { class: 'page' }, picture), el = h('div', { class: 'squares desk', tabindex: 0, role: 'group', 'aria-label': 'Your drawing. The arrow keys go from box to box.' }, page);
  page.append(svg);
  let square = 24, width = 0, tall = 0;

  /** The page around the ship, large enough that a box of one square can still be pressed. */
  function fit() {
    const ms = look().work.marks, x0 = Math.min(...ms.map((b) => b.x), columns), x1 = Math.max(...ms.map((b) => b.x + b.w), 1), y0 = Math.min(...ms.map((b) => b.y), rows), y1 = Math.max(...ms.map((b) => b.y + b.h), 1);
    const [w, high] = ms.length ? [x1 - x0 + 3, y1 - y0 + 3] : [columns, rows];
    square = Math.max(usesTouch() ? 22 : 16, Math.min(64, el.clientWidth / w, el.clientHeight / high));
    page.style.width = `${square * columns}px`; page.style.height = `${square * rows}px`;
    el.scrollTo(((x0 + x1) / 2) * square - el.clientWidth / 2, ((y0 + y1) / 2) * square - el.clientHeight / 2);
  }
  function draw() {
    const { work, picked, cuts, pair = [] } = look(), size = 1 / square, m = work.marks.find((o) => o.key === picked), grip = (id: string, x: number, y: number) => `<rect class="grip" x="${x - 7 * size}" y="${y - 7 * size}" width="${14 * size}" height="${14 * size}"/><circle class="hold" data-grip="${id}" cx="${x}" cy="${y}" r="${23 * size}"/>`;
    const one = (b: Mark) => rect(b, `mark ${b.key === picked || pair.includes(b.key) ? 'picked' : isUnsure(work, b) ? 'open' : ''}`) + (b.key === picked ? '' : arrow(b, Math.max(9 * size, 0.3)));
    svg.innerHTML = work.marks.filter((b) => b !== m).map(one).join('') + work.blurry.map((b) => rect(b, 'blurry')).join('') + (fresh ? rect(boxBetween(work, fresh.from, fresh.to), 'mark picked') : '') + (m && cuts ? one(m) + cuts.map((c) => `<path class="cut" d="M${c.x} ${c.y}l${c.w} ${c.h}"/>`).join('') : m ? one(m) + grip('start', m.x - 7 * size, m.y - 7 * size) + grip('end', m.x + m.w + 7 * size, m.y + m.h + 7 * size) + arrow(m, 24 * size, 25 * size) : '');
  }
  const show = (m: Mark) => el.scrollTo({ left: (m.x + m.w / 2) * square - el.clientWidth / 2, top: (m.y + m.h / 2) * square - el.clientHeight / 2, behavior: isCalm() ? 'auto' : 'smooth' });

  const at = (e: MouseEvent) => { const r = svg.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * columns, y: ((e.clientY - r.top) / r.height) * rows }; };
  let drag: { id: number; corner: 'start' | 'end'; /** From the finger to the corner, which it holds a little beside. */ dx: number; dy: number } | null = null, dragged = false;
  /** A box that is being drawn: where the finger went down, and where it is. */
  let fresh: { id: number; from: { x: number; y: number }; to: { x: number; y: number } } | null = null;
  svg.addEventListener('click', (e) => {
    const { work, picked, still, cuts, pair, joining } = look();
    if (dragged || still || look().drawing) return;
    const p = at(e), hit = markAt(work, p.x, p.y) ?? arrowAt(work, p.x, p.y);
    if (cuts) {
      // The line that is closest to the finger, if it is on the box at all.
      const far = (c: Cut) => Math.hypot(Math.max(c.x - p.x, 0, p.x - c.x - c.w), Math.max(c.y - p.y, 0, p.y - c.y - c.h)), best = cuts.reduce((a, b) => (far(b) < far(a) ? b : a));
      act.cut(far(best) < 0.6 ? best : null);
      return;
    }
    if (joining) { act.joined(hit && pair?.includes(hit.key) ? hit.key : null); return; }
    if ((e.target as Element).hasAttribute('data-turn')) { act.turned(); return; }
    if (hit) act.pick(hit.key === picked ? null : hit.key);
    else if (picked !== null) act.pick(null);
    else if (p.x >= 0 && p.y >= 0 && p.x < columns && p.y < rows) act.missed(p);
  });
  // `touch-action` does nothing inside an SVG, so without this the browser scrolls the page and takes the finger away from the corner.
  svg.addEventListener('touchstart', (e) => { if (e.cancelable && (look().drawing || (look().picked !== null && (e.target as Element).hasAttribute('data-grip')))) e.preventDefault(); }, { passive: false });
  // A finger that rests on the photo would open the browser's menu for pictures.
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  svg.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (look().drawing) {
      if (look().still || fresh) return;
      e.preventDefault();
      const p = at(e);
      fresh = { id: e.pointerId, from: p, to: p };
      // Not drawn before the finger moves: that would take away the shape it rests on, and with it the touchstart below, so the page would scroll instead.
      svg.setPointerCapture(e.pointerId);
      return;
    }
    const corner = (e.target as Element).getAttribute('data-grip') as 'start' | 'end' | null;
    const { work, picked } = look(), m = work.marks.find((o) => o.key === picked);
    if (!corner || !m) return;
    e.preventDefault();
    const p = at(e), end = corner === 'end';
    drag = { id: e.pointerId, corner, dx: m.x + (end ? m.w : 0) - p.x, dy: m.y + (end ? m.h : 0) - p.y };
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', (e) => {
    if (fresh) { if (e.pointerId === fresh.id) { fresh.to = at(e); draw(); } return; }
    const { work, picked } = look();
    if (!drag || picked === null || e.pointerId !== drag.id) return;
    dragged = true;
    const p = at(e), next = resize(work, picked, drag.corner, p.x + drag.dx, p.y + drag.dy);
    if (next !== work) { act.sized(next, false); draw(); }
  });
  for (const end of ['pointerup', 'pointercancel'] as const) svg.addEventListener(end, (e) => {
    if (fresh) {
      if (e.pointerId !== fresh.id) return;
      const b = boxBetween(look().work, fresh.from, at(e));
      // The click that follows belongs to this drag.
      fresh = null; dragged = true; draw();
      if (end === 'pointerup') act.drawn(b);
      return;
    }
    if (!drag) return; drag = null; act.sized(look().work, true); });
  el.addEventListener('keydown', (e) => {
    const by = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0, { work, picked, still } = look();
    if (!by || still || !work.marks.length) return;
    e.preventDefault();
    const all = [...work.marks].sort((a, b) => a.y - b.y || a.x - b.x), now = all.findIndex((m) => m.key === picked);
    act.pick(all[now < 0 ? (by > 0 ? 0 : all.length - 1) : (now + by + all.length) % all.length].key);
    el.focus();
  });
  const watcher = new ResizeObserver(() => { if (el.clientWidth === width && el.clientHeight === tall) return; width = el.clientWidth; tall = el.clientHeight; fit(); draw(); const { work, picked } = look(), m = work.marks.find((o) => o.key === picked); if (m) show(m); });
  watcher.observe(el);
  return { el, draw, show, stop: () => watcher.disconnect() };
}
