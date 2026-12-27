/** Checking what was read: the page with every block marked, quick answers for the unsure ones, and small corrections. */
import { SYMBOLS, type Box, type SymbolId } from '../../../core/ship/design.ts';
import { partInfo, partOf } from '../../../core/ship/parts.ts';
import { blockSvg } from '../../../paper/index.ts';
import { h, plural } from '../../ui.ts';
import { boxAt } from './api.ts';
import type { Flow } from './flow.ts';
import type { View } from './types.ts';
import { add, answer, canPointSideways, isUnread, isUnsure, markAt, point, questions, remove, resize, squares, SYMBOL_NAMES, type Mark, type Work } from './work.ts';

/** A size each symbol is easy to recognise at. */
const SIZE: Partial<Record<SymbolId, [number, number]>> = { cannon: [1, 1], laser: [1, 1], rocket: [1, 1], missile: [1, 1], area: [1, 1], antimatter: [3, 3], rangeExtender: [2, 3] };
const rect = (b: Box, cls: string) => `<rect class="${cls}" x="${b.x + 0.06}" y="${b.y + 0.06}" width="${b.w - 0.12}" height="${b.h - 0.12}" rx="0.15"/>`;
/** The outline of a block that isn't a plain box. */
function shaped(m: Mark, cls: string): string {
  const has = squares(m);
  if (has.length === m.w * m.h) return rect(m, cls);
  const on = (x: number, y: number) => has.some(([p, q]) => p === x && q === y);
  const edge = has.map(([x, y]) => (on(x, y - 1) ? '' : `M${x} ${y}h1`) + (on(x, y + 1) ? '' : `M${x} ${y + 1}h1`) + (on(x - 1, y) ? '' : `M${x} ${y}v1`) + (on(x + 1, y) ? '' : `M${x + 1} ${y}v1`)).join('');
  return `<g class="${cls}"><path class="area" d="${has.map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('')}"/><path class="edge" d="${edge}"/></g>`;
}
const notch = (m: Mark) => {
  if (!m.side || !canPointSideways(m)) return '';
  const y = m.y + m.h / 2, x = m.side === 'left' ? m.x : m.x + m.w, d = m.side === 'left' ? -0.75 : 0.75;
  return `<path class="fires" d="M${x} ${y - 0.4}l${d} .4l${-d} .4z"/>`;
};

export function checkView(flow: Flow, first: Work, picture: HTMLImageElement, turn: (w: Work) => void): View {
  let work = first, picked: number | null = null, all = false, looking = false, building = false, square = 24;
  /** How many questions there were, to show how far along the player is. */
  let asked = questions(work).length;
  const now = () => work.marks.find((m) => m.key === picked) ?? null;
  const set = (w: Work) => { work = w; flow.keep(w); };

  const overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  overlay.setAttribute('class', 'overlay'); overlay.setAttribute('viewBox', `0 0 ${work.columns} ${work.rows}`); overlay.setAttribute('aria-hidden', 'true');
  picture.className = 'picture'; picture.alt = 'Your straightened drawing';
  const page = h('div', { class: 'page' }, picture), desk = h('div', { class: 'desk' }, page), panel = h('section', { class: 'panel', 'aria-live': 'polite' }), count = h('strong');
  page.append(overlay);
  const el = h('div', { class: 'check' },
    h('header', null, h('h1', { class: 'sr-only' }, 'Check your ship'), count, h('button', { type: 'button', class: 'button', onclick: () => { if (!building) turn(work); } }, 'Turn page'), h('button', { type: 'button', class: 'button', onclick: () => again() }, 'New photo')), desk, panel);
  // What was checked is kept until another photo has been read, in case the player comes back.
  const again = () => (flow.phone ? flow.camera() : flow.start());

  async function build() {
    building = true;
    el.classList.add('building'); panel.inert = desk.inert = true;
    show();
    await flow.finish(work);
    // Still here: the player wants to look at the drawing again.
    building = false;
    el.classList.remove('building'); panel.inert = desk.inert = false;
    if (el.isConnected) show();
  }

  /** The page around the ship, large enough that a block of one square can still be tapped. */
  function fit() {
    const ms = work.marks, x0 = Math.min(...ms.map((b) => b.x), work.columns), x1 = Math.max(...ms.map((b) => b.x + b.w), 1), y0 = Math.min(...ms.map((b) => b.y), work.rows), y1 = Math.max(...ms.map((b) => b.y + b.h), 1);
    const wide = desk.clientWidth / (x1 - x0 + 2), high = desk.clientHeight / (y1 - y0 + 2);
    square = Math.max(flow.phone ? 19 : 15, Math.min(46, wide, Math.max(high, wide * 0.6)));
    page.style.width = `${square * work.columns}px`; page.style.height = `${square * work.rows}px`;
    desk.scrollTo(((x0 + x1) / 2) * square - desk.clientWidth / 2, Math.min((y0 - 1) * square, ((y0 + y1) / 2) * square - desk.clientHeight / 2 + Math.max(0, ((y1 - y0 + 2) * square - desk.clientHeight) / 2)));
  }

  function draw() {
    const size = 1 / square, m = now(), grip = (id: string, x: number, y: number) => `<circle class="grip" cx="${x}" cy="${y}" r="${9 * size}"/><circle class="hold" data-grip="${id}" cx="${x}" cy="${y}" r="${24 * size}"/>`;
    overlay.innerHTML = work.marks.map((b) => shaped(b, `mark ${b.key === picked ? 'picked' : isUnread(b) ? 'unread' : isUnsure(work, b) ? 'unsure' : b.fixed ? 'fixed' : ''}`) + notch(b)).join('') + work.blurry.map((b) => rect(b, 'blurry')).join('')
      + (m ? grip('start', m.x - 7 * size, m.y - 7 * size) + grip('end', m.x + m.w + 7 * size, m.y + m.h + 7 * size) : '');
    count.textContent = plural(work.marks.length, 'block');
  }

  function pick(key: number | null) { picked = key; all = false; draw(); show(); const m = now(); if (m) look(m); }
  function look(m: Mark) { desk.scrollTo({ left: (m.x + m.w / 2) * square - desk.clientWidth / 2, top: (m.y + m.h / 2) * square - desk.clientHeight / 2, behavior: 'smooth' }); }
  /** After an answer, straight on to the next one that needs one. */
  const on = (wasAsked: boolean) => pick(wasAsked ? questions(work)[0]?.key ?? null : null);

  const button = (text: string, look: string, onclick: () => void) => h('button', { type: 'button', class: `button ${look}`, onclick }, text);
  const show = () => panel.replaceChildren(...(now() ? one(now()!) : overview()));

  function overview(): Node[] {
    if (building) return [h('h2', { role: 'status' }, 'Building your ship…'), h('p', { class: 'soft' }, 'Following the outline you drew.')];
    const open = questions(work), unread = open.filter(isUnread).length, blurry = work.blurry.length > 0;
    return [
      ...(blurry || work.small ? [h('p', { class: 'note warning' }, blurry ? 'Part of the photo is blurry. ' : 'The ship is small in the photo, so blocks may be missing. ', button(blurry ? 'Take a close-up' : 'Take a closer photo', '', () => (blurry ? flow.closeup(work) : again())))] : []),
      h('h2', null, unread ? `${plural(unread, 'block')} can’t be read` : open.length ? `${plural(open.length, 'block')} to check` : 'All blocks are read'),
      open.length ? button(open.length === 1 ? 'Check it' : 'Check them', 'main', () => { asked = open.length; pick(open[0].key); }) : button('Build my ship', 'main', () => void build()),
      ...(open.length && !unread ? [button('Fix the rest later', 'quiet', () => void build())] : []),
      h('p', { class: 'missing' }, 'Is a block missing? ', h('b', null, 'Tap it on the drawing.'), ' Something wrong? Tap that too.'),
    ];
  }

  function choose(m: Mark, s: SymbolId) {
    const was = isUnsure(work, m), next = answer(work, m.key, s);
    if (!next) { flow.app.toast(`${SYMBOL_NAMES[s]} doesn’t fit here. Resize the box or its neighbours first.`); return; }
    set(next); on(was);
  }

  /** The panel for one block. */
  function one(m: Mark): Node[] {
    const unsure = isUnsure(work, m), open = questions(work), zoom = h('canvas', { width: 176, height: 176, 'aria-hidden': true });
    const g = zoom.getContext('2d')!, side = Math.max(m.w, m.h) + 0.8, px = picture.naturalWidth / work.columns;
    g.fillStyle = '#fff'; g.fillRect(0, 0, 176, 176);
    g.drawImage(picture, (m.x + m.w / 2 - side / 2) * px, (m.y + m.h / 2 - side / 2) * px, side * px, side * px, 0, 0, 176, 176);
    const type = (s: SymbolId) => { const [w, high] = SIZE[s] ?? [2, 2]; return h('button', { type: 'button', class: 'type', 'aria-pressed': s === m.symbol, onclick: () => choose(m, s) }, h('span', { class: 'icon', html: blockSvg({ symbol: s, w, h: high }) }), SYMBOL_NAMES[s]); };
    // The most likely answers first; the rest only when they are wanted.
    const likely = [...new Set([m.symbol, ...m.guesses].filter((s): s is SymbolId => !!s))].slice(0, 3), quick = unsure && !all && likely.length > 1;
    const fires = (s: 'left' | 'right' | undefined, text: string) => h('button', { type: 'button', 'aria-pressed': m.side === s, onclick: () => { set(point(work, m.key, s)); draw(); show(); } }, text);
    const part = m.symbol && partInfo(partOf({ symbol: m.symbol, w: m.w, h: m.h, side: m.side })).name;
    const parts: (Node | false)[] = [
      h('div', { class: 'who' }, zoom, h('div', null,
        unsure && asked > 1 && h('p', { class: 'soft' }, `${Math.max(1, asked - open.length + 1)} of ${asked}`),
        h('h2', null, unsure ? 'What is this?' : SYMBOL_NAMES[m.symbol!]), h('p', null, `${m.w} by ${m.h} squares${part && !unsure ? `: ${part.toLowerCase()}` : ''}`),
        h('p', { class: 'soft' }, 'Drag the red dots to resize.'))),
      h('div', { class: quick ? 'types quick' : 'types' }, (quick ? likely : [...new Set([...likely, ...SYMBOLS])]).map(type)),
      canPointSideways(m) && !quick && h('div', { class: 'fires-to', role: 'group', 'aria-label': 'Where it fires' }, fires('left', '◀ Left'), fires(undefined, '▲ Forward'), fires('right', 'Right ▶')),
      h('p', { class: 'row' }, quick && button('Something else', '', () => { all = true; show(); }), button('Not a block', 'danger', () => { const was = unsure; set(remove(work, m.key)); on(was); }),
        (!unsure || !quick) && button(unsure ? 'Back' : 'Done', unsure ? '' : 'main', () => (unsure && all ? (all = false, show()) : pick(null)))),
    ];
    return parts.filter((n) => n !== false);
  }

  const at = (e: MouseEvent) => { const r = overlay.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * work.columns, y: ((e.clientY - r.top) / r.height) * work.rows }; };
  let drag: { id: number; corner: 'start' | 'end' } | null = null, dragged = false;
  overlay.addEventListener('click', async (e) => {
    if (looking || dragged || building) return;
    const tap = at(e), hit = markAt(work, tap.x, tap.y);
    if (hit || picked !== null) { pick(!hit || hit.key === picked ? null : hit.key); return; }
    if (tap.x < 0 || tap.y < 0 || tap.x >= work.columns || tap.y >= work.rows) return;
    // Nothing was read here, so the player points at a missed block. The server looks for the box around the finger.
    looking = true;
    el.classList.add('looking');
    try {
      const found = await boxAt(work, tap, work.marks.map(({ symbol, x, y, w, h: high }) => ({ x, y, w, h: high, ...(symbol && { symbol }) })), { stop: flow.gone, lost: flow.lost, patience: 8000 }).catch(() => {
        // Without the server the player can still point out the square and stretch it.
        if (flow.gone.aborted) throw flow.gone.reason;
        return { x: Math.floor(tap.x), y: Math.floor(tap.y), w: 1, h: 1, symbol: null, sure: 0, guesses: [] };
      });
      const next = add(work, found, tap);
      if (next && el.isConnected && !building) { set(next.work); pick(next.key); }
    } catch { /* the player left */ } finally { looking = false; el.classList.remove('looking'); }
  });
  overlay.addEventListener('pointerdown', (e) => {
    dragged = false;
    const corner = (e.target as Element).getAttribute('data-grip') as 'start' | 'end' | null;
    if (!corner || picked === null) return;
    e.preventDefault();
    drag = { id: e.pointerId, corner };
    overlay.setPointerCapture(e.pointerId);
  });
  overlay.addEventListener('pointermove', (e) => {
    if (!drag || picked === null || e.pointerId !== drag.id) return;
    dragged = true;
    const p = at(e), next = resize(work, picked, drag.corner, p.x, p.y);
    if (next !== work) { work = next; draw(); }
  });
  for (const end of ['pointerup', 'pointercancel'] as const) overlay.addEventListener(end, () => { if (!drag) return; drag = null; set(work); show(); });
  const keys = (e: KeyboardEvent) => { if (e.key === 'Escape' && picked !== null && !building) pick(null); };
  addEventListener('keydown', keys);
  let width = 0;
  const resized = new ResizeObserver(() => { if (desk.clientWidth === width) return; width = desk.clientWidth; fit(); draw(); });
  resized.observe(desk);
  draw(); show();
  return { el, full: true, leave: () => { resized.disconnect(); removeEventListener('keydown', keys); } };
}
