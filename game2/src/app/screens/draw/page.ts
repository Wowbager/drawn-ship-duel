/** The player's own page while it is checked: their photo with every box over it. Boxes can be pressed, pulled at every side, dragged, and walked through with the arrow keys. What a press or a drag may mean is listed in docs/scan-corrections.md. */
import type { Box } from '../../../core/ship/design.ts';
import { h, isCalm, usesTouch } from '../../ui.ts';
import { arrow, rect } from './marks.ts';
import { arrowAt, boxBetween, isUnsure, markAt, move, resize, type Cut, type Mark, type Sides, type Work } from './work.ts';

export type PageDo = {
  /** Null lets go. */
  pick: (key: number | null) => void;
  /** Taken hold of without letting go: chosen, but the page must not move under the finger. */
  grab: (key: number) => void;
  /** Pressed with Ctrl or Shift while another one is chosen: the two belong together. */
  together: (key: number) => void;
  /** Pressed where nothing was read. `aside` when a box was chosen: then it may only have been meant to let go of that one. */
  missed: (at: { x: number; y: number }, aside: boolean) => void;
  /** A side was pulled or a box dragged; `done` when it was let go. */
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

/** How far a finger or the mouse may shake, in pixels, before a press is a drag. */
const SHAKE = { touch: 9, mouse: 4 };
/** How far beside a box its sides can still be taken hold of, in pixels, and how far inside. Small boxes keep a middle to drag them by. */
const BESIDE = { touch: 24, mouse: 14 }, INSIDE = 13, MOST = 4;
type At = { x: number; y: number };

export function pageOf(picture: HTMLImageElement, look: () => Look, act: PageDo) {
  const { columns, rows } = look().work, svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'overlay'); svg.setAttribute('viewBox', `0 0 ${columns} ${rows}`); svg.setAttribute('aria-hidden', 'true');
  picture.className = 'picture'; picture.alt = 'Your drawing, straightened'; picture.draggable = false;
  const page = h('div', { class: 'page' }, picture), el = h('div', { class: 'squares desk', tabindex: 0, role: 'group', 'aria-label': 'Your drawing. The arrow keys go from box to box, Delete removes one.' }, page);
  page.append(svg);
  let square = 24, /** The size at which the whole ship is in view. */ whole = 24, width = 0, tall = 0;

  const lay = () => { page.style.width = `${square * columns}px`; page.style.height = `${square * rows}px`; };
  /** The page around the ship, large enough that a box of one square can still be pressed. */
  function fit() {
    const ms = look().work.marks, x0 = Math.min(...ms.map((b) => b.x), columns), x1 = Math.max(...ms.map((b) => b.x + b.w), 1), y0 = Math.min(...ms.map((b) => b.y), rows), y1 = Math.max(...ms.map((b) => b.y + b.h), 1);
    const [w, high] = ms.length ? [x1 - x0 + 3, y1 - y0 + 3] : [columns, rows];
    square = whole = Math.max(usesTouch() ? 22 : 16, Math.min(64, el.clientWidth / w, el.clientHeight / high));
    lay();
    el.scrollTo(((x0 + x1) / 2) * square - el.clientWidth / 2, ((y0 + y1) / 2) * square - el.clientHeight / 2);
  }
  /** Larger or smaller, while the place at `x`, `y` in the window stays where it is. */
  function zoomTo(size: number, x: number, y: number) {
    const was = page.getBoundingClientRect(), fx = (x - was.left) / was.width, fy = (y - was.top) / was.height;
    square = Math.max(whole, Math.min(whole * MOST, size)); lay();
    const now = page.getBoundingClientRect();
    el.scrollBy(now.left + fx * now.width - x, now.top + fy * now.height - y);
  }
  const zoom = (by: number) => { const r = el.getBoundingClientRect(); zoomTo(square * by, r.left + r.width / 2, r.top + r.height / 2); draw(); };
  function draw() {
    const { work, picked, cuts, pair = [] } = look(), size = 1 / square, m = work.marks.find((o) => o.key === picked), grip = (x: number, y: number) => `<rect class="grip" x="${x - 7 * size}" y="${y - 7 * size}" width="${14 * size}" height="${14 * size}"/>`;
    const one = (b: Mark) => rect(b, `mark ${b.key === picked || pair.includes(b.key) ? 'picked' : isUnsure(work, b) ? 'open' : ''}`) + (b.key === picked ? '' : arrow(b, Math.max(9 * size, 0.3))), out = 7 * size;
    const grips = (b: Mark) => [b.x - out, b.x + b.w + out].flatMap((x) => [b.y - out, b.y + b.h + out].map((y) => grip(x, y))).join('');
    svg.innerHTML = work.marks.filter((b) => b !== m).map(one).join('') + work.marks.flatMap((b) => (b.drawn ? [rect(b.drawn, 'drawn-at')] : [])).join('') + work.blurry.map((b) => rect(b, 'blurry')).join('') + (m && cuts ? one(m) + cuts.map((c) => `<path class="cut" d="M${c.x} ${c.y}l${c.w} ${c.h}"/>`).join('') : m ? one(m) + grips(m) + arrow(m, 24 * size, 25 * size) : '') + (press?.does === 'draw' ? rect(boxBetween(work, press.from, press.now), 'mark picked') : '');
  }
  const show = (m: Mark) => el.scrollTo({ left: (m.x + m.w / 2) * square - el.clientWidth / 2, top: (m.y + m.h / 2) * square - el.clientHeight / 2, behavior: isCalm() ? 'auto' : 'smooth' });

  const at = (e: { clientX: number; clientY: number }): At => { const r = svg.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * columns, y: ((e.clientY - r.top) / r.height) * rows }; };
  const chosen = () => { const { work, picked } = look(); return work.marks.find((o) => o.key === picked); };
  /** The sides of the chosen box a point has hold of, or null in its middle and away from it. */
  function sidesAt(p: At, touch: boolean): Sides | null {
    const m = chosen();
    if (!m) return null;
    const out = BESIDE[touch ? 'touch' : 'mouse'] / square, side = (v: number, from: number, size: number): -1 | 0 | 1 | null => {
      const inside = Math.min(INSIDE / square, size * 0.28);
      return v < from - out || v > from + size + out ? null : v < from + inside ? -1 : v > from + size - inside ? 1 : 0;
    };
    const x = side(p.x, m.x, m.w), y = side(p.y, m.y, m.h);
    return x === null || y === null || (!x && !y) ? null : { x, y };
  }

  /** A finger or mouse button that is down. It is a press until it has moved. */
  let press: { id: number; touch: boolean; from: At; now: At; px: At; /** The work before anything moved: neighbours that gave way come back when the finger does. */ start: Work; sides: Sides | null; key: number | null; turn: boolean; more: boolean; does: 'press' | 'pull' | 'move' | 'draw' | 'nothing' } | null = null;
  function pressed(p: At, turn: boolean, more: boolean) {
    const { work, picked, cuts, pair, joining } = look(), hit = markAt(work, p.x, p.y) ?? arrowAt(work, p.x, p.y);
    if (cuts) {
      // The line that is closest to the finger, if it is on the box at all.
      const far = (c: Cut) => Math.hypot(Math.max(c.x - p.x, 0, p.x - c.x - c.w), Math.max(c.y - p.y, 0, p.y - c.y - c.h)), best = cuts.reduce((a, b) => (far(b) < far(a) ? b : a));
      act.cut(far(best) < 0.6 ? best : null);
      return;
    }
    if (joining) { act.joined(hit && pair?.includes(hit.key) ? hit.key : null); return; }
    if (turn) { act.turned(); return; }
    if (hit) {
      // The chosen box stays chosen: the game may have picked it by itself, and the player presses it to take hold of it.
      if (hit.key === picked) return;
      if (more && picked !== null) act.together(hit.key); else act.pick(hit.key);
      return;
    }
    if (picked !== null) act.pick(null);
    if (p.x >= 0 && p.y >= 0 && p.x < columns && p.y < rows) act.missed(p, picked !== null);
  }
  /** Ends a drag as if it had never begun. */
  function drop() { const was = press; press = null; if (was?.does === 'pull' || was?.does === 'move') act.sized(was.start, true); if (was?.does === 'draw') draw(); }

  // Two fingers make the page larger. `touch-action` does nothing inside an SVG, so what the browser may do with a finger is decided here as well.
  let pinch: { gap: number; square: number } | null = null;
  const gap = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1;
  el.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) { drop(); pinch = { gap: gap(e.touches), square }; if (e.cancelable) e.preventDefault(); return; }
    if (!e.cancelable || look().still || !svg.contains(e.target as Node)) return;
    // Otherwise the browser scrolls the page and takes the finger away from the box.
    const p = at(e.touches[0]), m = chosen(), { cuts, joining } = look();
    if (look().drawing || (m && !cuts && !joining && (sidesAt(p, true) || markAt(look().work, p.x, p.y) === m))) e.preventDefault();
  }, { passive: false });
  el.addEventListener('touchmove', (e) => {
    if (!pinch || e.touches.length !== 2) return;
    if (e.cancelable) e.preventDefault();
    zoomTo((pinch.square * gap(e.touches)) / pinch.gap, (e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2);
  }, { passive: false });
  for (const end of ['touchend', 'touchcancel'] as const) el.addEventListener(end, () => { if (pinch) { pinch = null; draw(); } });
  // A trackpad pinch arrives as a wheel with Ctrl.
  el.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); if (press) return; zoomTo(square * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 180), e.clientX, e.clientY); draw(); }, { passive: false });
  // A finger that rests on the photo would open the browser's menu for pictures.
  el.addEventListener('contextmenu', (e) => e.preventDefault());

  svg.addEventListener('pointerdown', (e) => {
    const { work, still, drawing, cuts, joining } = look(), touch = e.pointerType !== 'mouse';
    if (press) { drop(); return; }
    if (still || pinch || e.button !== 0) return;
    if (!touch) e.preventDefault();
    const p = at(e), choosing = !!cuts || !!joining;
    // Not drawn before the finger moves: that would take away the shape it rests on, and with it the touchstart above, so the page would scroll instead.
    press = { id: e.pointerId, touch, from: p, now: p, px: { x: e.clientX, y: e.clientY }, start: work, sides: choosing ? null : sidesAt(p, touch), key: choosing ? null : markAt(work, p.x, p.y)?.key ?? null, turn: !choosing && (e.target as Element).hasAttribute('data-turn'), more: e.ctrlKey || e.metaKey || e.shiftKey, does: drawing ? 'draw' : 'press' };
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', (e) => {
    if (!press) { if (e.pointerType === 'mouse') svg.style.cursor = cursorAt(at(e)); return; }
    if (e.pointerId !== press.id) return;
    const { work, picked, cuts, joining } = look(), p = (press.now = at(e));
    if (press.does === 'press' && Math.hypot(e.clientX - press.px.x, e.clientY - press.px.y) > SHAKE[press.touch ? 'touch' : 'mouse']) {
      // A finger scrolls the page unless it is on the chosen box. A mouse has a wheel for that, so it can do more.
      press.does = cuts || joining ? 'nothing' : press.sides ? 'pull' : press.key !== null && (press.key === picked || !press.touch) ? 'move' : press.touch || press.key !== null ? 'nothing' : 'draw';
      if (press.does === 'move' && press.key !== picked) act.grab(press.key!);
      if (press.does === 'pull') press.key = picked;
    }
    if (press.does === 'draw') { draw(); return; }
    if (press.does !== 'pull' && press.does !== 'move') return;
    const { start, key, from, sides } = press, m = start.marks.find((o) => o.key === key)!, dx = p.x - from.x, dy = p.y - from.y;
    const next = press.does === 'move' ? move(start, m.key, dx, dy) : resize(start, m.key, sides!, m.x + (sides!.x > 0 ? m.w : 0) + dx, m.y + (sides!.y > 0 ? m.h : 0) + dy);
    if (next !== work) { act.sized(next, false); draw(); }
  });
  /** Says what a drag would do here. */
  function cursorAt(p: At): string {
    const { work, still, drawing, cuts, joining } = look();
    if (still || drawing || cuts || joining) return '';
    const s = sidesAt(p, false);
    return s ? (!s.x ? 'ns-resize' : !s.y ? 'ew-resize' : s.x === s.y ? 'nwse-resize' : 'nesw-resize') : markAt(work, p.x, p.y) ? 'move' : 'crosshair';
  }
  svg.addEventListener('pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const { does, from, turn, more } = press, p = at(e), { work, drawing } = look();
    press = null;
    if (does === 'pull' || does === 'move') act.sized(work, true);
    else if (does === 'press') pressed(from, turn, more);
    else if (does === 'draw') {
      draw();
      // A short slip of the mouse is no box.
      if (drawing || Math.max(Math.abs(p.x - from.x), Math.abs(p.y - from.y)) > 0.5) act.drawn(boxBetween(work, from, p)); else pressed(from, turn, more);
    }
  });
  svg.addEventListener('pointercancel', (e) => { if (e.pointerId === press?.id) drop(); });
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
  return { el, draw, show, zoom, /** Something is being dragged. */ held: () => press !== null && press.does !== 'press', stop: () => watcher.disconnect() };
}
