/** Step 3: one unclear box after another, and small corrections to any other. */
import { SYMBOLS, type Box, type SymbolId } from '../../../core/ship/design.ts';
import { partInfo, partOf } from '../../../core/ship/parts.ts';
import { button } from '../../pieces.ts';
import { counter, h, plural, type Child } from '../../ui.ts';
import { directionOf } from '../../../core/ship/aiming.ts';
import { directionButtons } from '../../directions.ts';
import { aPart, SYMBOL_NAMES } from '../../symbol-words.ts';
import { boxAt, readBoxes } from './api.ts';
import { advice, chosen, keepList } from './chosen.ts';
import type { Flow } from './flow.ts';
import { pageOf } from './page.ts';
import { tile } from './tile.ts';
import type { Found, View } from './types.ts';
import { add, answer, askSize, blocksOf, canPoint, copyAcross, cutsOf, dismiss, emptyBlanks, gridLines, halves, inPlace, isBlank, isUnread, isUnsure, joins, lopsided, point, questions, resize, riddles, solve, swap, turnOn, wrongSize, type Cut, type Mark, type Riddle, type Work } from './work.ts';

const NAMES = SYMBOL_NAMES;

export function checkView(flow: Flow, first: Work, picture: HTMLImageElement, turn: (w: Work) => void, rescale: (w: Work, scale: 1 | 2) => void): View {
  let asked = questions(first).length;
  let work = first, picked: number | null = first.maybe || riddles(first).length ? null : questions(first)[0]?.key ?? null, /** Every symbol is on offer, not just the likely ones. */ all = false, busy: 'looking' | 'making' | null = null;
  /** The player is about to press the line where the chosen box divides, or the box it belongs with, or to draw a box with the finger. */
  let doing: 'split' | 'join' | 'draw' | null = null;
  /** The question that is dropped once the player has drawn the box. */
  let neither: Riddle | null = null;
  /** The box itself was read wrong, not its symbol. Seldom, so these buttons wait behind one. */
  let odd = false;
  /** The first drawing ever: a word about the colours. */
  const { store } = flow.app, fresh = store.recall('learned.check') !== true;
  /** The answer that was given last, so that it can be taken back. */
  let last: number | null = null;
  /** The drawing before the last box was called empty: that box is gone, so its answer can't be changed in place. */
  let before: { work: Work; key: number } | null = null;
  const now = () => work.marks.find((m) => m.key === picked) ?? null, set = (w: Work) => { work = w; flow.keep(w); };
  // What was checked is kept until another photo has been read, in case the player comes back.
  const again = () => (flow.phone ? flow.camera() : flow.start());

  const panel = h('div', { class: 'column', 'aria-live': 'polite' }), main = button('Make the ship', () => void make(), 'main'), another = button('New photo', again);
  /** Everything reads wrong when the page lies on its side. */
  const round = () => button('Turn the page', () => turn(work));
  const squareSize = () => button('Size of the squares', () => { pick(null); set(askSize(work)); show(); });
  const others = (...keys: number[]) => work.marks.filter((m) => !keys.includes(m.key)).map(({ symbol, x, y, w, h: high }) => ({ x, y, w, h: high, ...(symbol && { symbol }) }));
  const look = () => { const m = now(), r = m || work.maybe ? null : riddles(work)[0]; return { work, picked, still: busy !== null, cuts: m && doing === 'split' ? cutsOf(m) : null, joining: doing === 'join', drawing: doing === 'draw', pair: m && doing === 'join' ? joins(work, m.key).map((j) => j.with.key) : r?.now.map((n) => n.key) ?? [] }; };
  const looked = () => { busy = null; page.el.classList.remove('looking'); if (page.el.isConnected) show(); };
  /** Puts other boxes in place of these, and has the server read them again. Without it the player says what is in them. */
  async function redraw(old: number[], boxes: Box[]) {
    // The panel can still be pressed while the server reads. A second go would put the new boxes in twice.
    if (busy) return;
    busy = 'looking'; doing = null; page.el.classList.add('looking'); show();
    try {
      const found = await readBoxes(work, boxes, others(...old), { stop: flow.gone, lost: flow.lost, patience: 8000 }).catch((): Found[] => {
        if (flow.gone.aborted) throw flow.gone.reason;
        flow.lost(false);
        return boxes.map((b) => ({ ...b, symbol: null, sure: 0, guesses: [] }));
      });
      const next = swap(work, old, found);
      // New boxes, so the count of unclear ones starts again.
      asked = questions(next.work).length;
      busy = null;
      if (!page.el.isConnected) return;
      set(next.work); pick(next.keys[0]);
    } catch { /* the player left */ } finally { looked(); }
  }
  const cut = (c: Cut) => { const m = now(); if (m) void redraw([m.key], halves(m, c)); };
  const join = (key: number) => { const m = now(), j = m && joins(work, m.key).find((o) => o.with.key === key); if (j) void redraw([m.key, key], [j.box]); };
  const stopDoing = () => { doing = neither = null; page.el.classList.remove('drawing-box'); page.draw(); show(); };
  /** Works whatever was read wrong: the box the player draws takes the place of everything it touches. */
  const drawIt = (r: Riddle | null = null) => { doing = 'draw'; neither = r; page.el.classList.add('drawing-box'); page.draw(); show(); };
  const byHand = (r: Riddle | null = null) => button('Draw the box myself', () => drawIt(r), '', { 'data-k': 'by-hand' });
  const page = pageOf(picture, look, {
    turned: () => { if (picked === null) return; set(turnOn(work, picked)); page.draw(); show(); }, cut: (c) => (c ? cut(c) : stopDoing()), joined: (key) => (key === null ? stopDoing() : join(key)),
    drawn: (b) => { if (neither) set(dismiss(work, neither)); neither = null; page.el.classList.remove('drawing-box'); void redraw(inPlace(work, b), [b]); },
    pick, sized: (w, done) => { work = w; if (done) { set(w); show(); } },
    async missed(tap) {
      // Nothing was read here, so the player points at a missed box. The server looks for the lines around the finger.
      busy = 'looking'; page.el.classList.add('looking'); show();
      try {
        const found = await boxAt(work, tap, others(), { stop: flow.gone, lost: flow.lost, patience: 8000 }).catch(() => {
          // Without the server the player can still point out the square and stretch it.
          if (flow.gone.aborted) throw flow.gone.reason;
          return { x: Math.floor(tap.x), y: Math.floor(tap.y), w: 1, h: 1, symbol: null, sure: 0, guesses: [] };
        });
        const next = add(work, found, tap);
        busy = null;
        if (next && page.el.isConnected) { set(next.work); pick(next.key); }
      } catch { /* the player left */ } finally { looked(); }
    },
  });

  function pick(key: number | null) { picked = key; all = odd = false; doing = neither = null; page.el.classList.remove('drawing-box'); page.draw(); show(); const m = now(); if (m) page.show(m); }
  /** After an answer straight on to the next box that needs one. A box that was clear before leads nowhere. */
  const on = (was: boolean, key: number | null) => { last = key; if (work.marks.some((m) => m.key === key)) before = null; pick(was && !work.maybe && !riddles(work).length ? questions(work)[0]?.key ?? null : null); };
  async function make() {
    if (busy) return;
    store.remember('learned.check', true);
    busy = 'making'; picked = null; doing = null; page.draw(); show();
    await flow.finish(work);
    // Still here: the player wants to look at the drawing again.
    busy = null;
    if (page.el.isConnected) show();
  }

  function show() {
    const had = document.activeElement, inside = panel.contains(had), k = (had as HTMLElement | null)?.dataset.k, open = questions(work), m = now();
    panel.replaceChildren(...build(open, m).filter((n): n is Node => n instanceof Node));
    // The way on appears once nothing is open. While something is made or looked at, it waits.
    main.hidden = open.length > 0 || riddles(work).length > 0 || !work.marks.length; for (const b of [main, another]) b.disabled = busy !== null;
    if (inside) (k && panel.querySelector<HTMLElement>(`[data-k="${k}"]`) || panel.querySelector<HTMLElement>('.ask'))?.focus({ preventScroll: true });
  }
  const ask = (text: string) => h('h3', { class: 'ask', 'data-start': true, tabindex: -1 }, text);

  function build(open: Mark[], m: Mark | null): Child[] {
    if (busy === 'making') return [ask('Making your ship.'), h('p', { class: 'soft' }, 'Following the line you drew around it.')];
    if (doing === 'draw') return [ask('Draw the box on your page.'), h('p', null, 'Put your finger or the mouse on one corner, drag to the opposite corner, and let go.'), h('p', { class: 'soft' }, 'It takes the place of what was read there. One box at a time.'), h('div', { class: 'ways' }, button('Back', stopDoing))];
    if (m && doing) return [ask(doing === 'split' ? 'Where does this box divide?' : 'Which box belongs to it?'), h('p', null, doing === 'split' ? 'Press the line on your page. Both halves are read again.' : 'Press the other box on your page. The two become one.'), h('div', { class: 'ways' }, button('Back', stopDoing))];
    if (!m && work.maybe && work.marks.length) return sizes();
    if (!m && riddles(work).length) return riddle(riddles(work)[0]);
    if (m && odd) return [ask('What is wrong with the box?'), h('p', { class: 'soft' }, 'If it has the wrong size or place, draw it yourself. If everything looks sideways, turn the page. If the boxes don’t follow your squares, check their size.'), h('div', { class: 'asking' }, closeup(m), h('div', { class: 'answers' }, cutting(m), h('div', { class: 'ways' }, round(), squareSize()))), h('div', { class: 'ways' }, button('Back', () => { odd = false; show(); }))];
    if (m) return isUnsure(work, m) ? question(m, open) : change(m);
    if (!work.marks.length) return [ask('No box was found.'), h('p', null, 'Press the middle of a box on your page to point it out, or take a clearer photo.'), h('div', { class: 'ways' }, round()), blurry()];
    if (open.length) return [ask(`${plural(open.length, 'box', 'boxes')} still to check.`), h('p', { class: 'soft' }, 'They are orange on your page.'), h('div', { class: 'ways' }, button('Go on', () => pick(open[0].key))), blurry()];
    const done = work.marks.find((o) => o.key === last);
    return [
      ask('Everything is read.'), done?.symbol ? h('p', null, `The last box is ${aPart(done.symbol)}.`) : before ? h('p', null, 'What you called empty is plain hull now.') : h('p', null, `Your ship has ${plural(work.marks.length, 'box', 'boxes')}.`),
      h('div', { class: 'ways' }, done ? button('Change my answer', () => pick(done.key)) : before && button('Change my answer', () => { const b = before!; before = null; set(b.work); pick(b.key); }), round(), squareSize()), blurry(), lacks(), uneven(),
      h('p', { class: 'soft' }, 'Something wrong? Press that box on your page. If a box is missing, draw it.'), h('div', { class: 'ways' }, button('Draw a missing box', () => drawIt())),
    ];
  }
  /** Left and right are nearly the same: point at the rest. It may be meant like that, so nothing changes by itself. */
  let shownOdd = 0;
  const uneven = () => { const odd = lopsided(work); return odd.length > 0 && h('div', { class: 'note warning' }, h('p', null, odd.length === 1 ? 'Left and right differ in one place.' : `Left and right differ in ${odd.length} places.`), button(odd.length === 1 ? 'Show it' : 'Show the next one', () => pick(odd[shownOdd++ % odd.length].key))); };
  /** Something important isn't drawn, or a box from the player's list. */
  const lacks = () => { const a = advice(blocksOf(work), chosen(store)); return a && h('div', { class: 'note warning' }, h('p', null, a.text), a.list && button('Forget the list', () => { keepList(store, null); show(); })); };
  const across = (m: Mark) => { const next = copyAcross(work, m.key); return next && button('Same on the other side', () => { set(next); last = m.key; pick(null); }); };
  /** A photo that wasn't good enough can be helped with another one. */
  const blurry = () => (work.blurry.length > 0 || work.small) && h('div', { class: 'note warning' }, h('p', null, work.blurry.length ? 'Part of the photo is blurry.' : 'The ship is small in the photo, so boxes may be missing.'), button(work.blurry.length ? 'Take a close-up' : 'Take a closer photo', () => (work.blurry.length ? flow.closeup(work) : again())));

  function choose(m: Mark, s: SymbolId) {
    const was = isUnsure(work, m), next = answer(work, m.key, s);
    if (s === 'empty') before = { work, key: m.key };
    set(next); on(was, m.key);
  }
  /** The box up close, cut from the player's own photo. */
  function closeup(m: Box, borders: readonly Box[] = []) {
    const zoom = h('canvas', { class: 'closeup', width: 240, height: 240, role: 'img', 'aria-label': 'The box, up close' }), g = zoom.getContext('2d')!, side = Math.max(m.w, m.h) + 0.6, px = picture.naturalWidth / work.columns;
    g.fillStyle = '#fff'; g.fillRect(0, 0, 240, 240);
    g.drawImage(picture, (m.x + m.w / 2 - side / 2) * px, (m.y + m.h / 2 - side / 2) * px, side * px, side * px, 0, 0, 240, 240);
    // Only the borders that are asked about, thick enough to be the first thing seen.
    const k = 240 / side, left = m.x + m.w / 2 - side / 2, top = m.y + m.h / 2 - side / 2;
    g.lineWidth = 11; g.strokeStyle = '#e0762a';
    for (const b of borders) g.strokeRect((b.x - left) * k + 7, (b.y - top) * k + 7, b.w * k - 14, b.h * k - 14);
    return zoom;
  }
  const choice = (m: Mark, s: SymbolId) => h('button', { type: 'button', class: 'button choice', 'data-k': s, 'aria-pressed': s === m.symbol && !isUnsure(work, m), onclick: () => choose(m, s) }, tile(s), h('span', null, NAMES[s]));

  function question(m: Mark, open: Mark[]): Child[] {
    const blank = isBlank(m), likely = [...new Set([m.symbol, ...m.guesses].filter((s): s is SymbolId => !!s && s !== 'empty'))].slice(0, 3), some = !all && (blank || likely.length > 0), blanks = open.filter(isBlank).length, n = work.marks.length;
    const sub = asked > 1 ? `Unclear box ${Math.min(asked, Math.max(1, asked - open.length + 1))} of ${asked}.` : `${n - 1} of ${n} boxes were clear. This one was not.`;
    const head = [fresh && h('p', { class: 'note' }, 'Blue boxes are clear. Orange ones need your eye, one after another.'), ask(blank && !all ? 'Is the orange box empty?' : 'What is in the orange box?'), h('p', { class: 'soft' }, blank ? `${sub} No symbol was seen in it. Empty space becomes plain hull.` : sub), !blank && wrongSize(m) && h('p', { class: 'soft' }, `It looks like ${aPart(m.symbol!)}, but that ${wrongSize(m)}.`)];
    return [
      ...(some ? [...head, h('div', { class: 'asking' }, closeup(m), h('div', { class: 'answers' }, blank ? choice(m, 'empty') : [...likely, 'empty' as const].map((s) => choice(m, s)), fires(m)))]
        : [h('div', { class: 'asking' }, closeup(m), h('div', { class: 'column' }, head)), every(m), size(m)]),
      h('div', { class: 'ways' }, some ? button(blank ? 'There is a symbol' : 'Something else', () => { all = true; show(); }) : (blank || likely.length > 0) && button('Back', () => { all = false; show(); }),
        blank && blanks > 1 && button(`All ${blanks} blank boxes are empty`, () => { before = { work, key: m.key }; set(emptyBlanks(work)); on(true, null); }),
        // Doubtful boxes have an answer already, so nobody has to go through all of them.
        open.length > 1 && !open.some(isUnread) && button('Trust the likely answers', () => void make()), some ? button('The box is wrong', () => { odd = true; show(); }) : round()),
      blurry(),
    ];
  }
  /** The whole ship with the squares it would be made of. */
  function shipWith(scale: 1 | 2) {
    const c = h('canvas', { class: 'closeup', width: 320, height: 320, role: 'img', 'aria-label': scale === 1 ? 'Your ship on squares of the printed size' : 'Your ship on squares twice as large' }), g = c.getContext('2d')!, ms = work.marks, px = picture.naturalWidth / work.columns;
    const x0 = Math.min(...ms.map((b) => b.x)), y0 = Math.min(...ms.map((b) => b.y)), wide = Math.max(...ms.map((b) => b.x + b.w)) - x0, high = Math.max(...ms.map((b) => b.y + b.h)) - y0, side = Math.max(wide, high) + 1, left = x0 + wide / 2 - side / 2, top = y0 + high / 2 - side / 2, k = 320 / side;
    g.fillStyle = '#fff'; g.fillRect(0, 0, 320, 320);
    g.drawImage(picture, left * px, top * px, side * px, side * px, 0, 0, 320, 320);
    g.strokeStyle = '#e0762a'; g.lineWidth = 2; g.beginPath();
    for (const x of gridLines(work, scale, left, left + side, 'x')) { g.moveTo((x - left) * k, 0); g.lineTo((x - left) * k, 320); }
    for (const y of gridLines(work, scale, top, top + side, 'y')) { g.moveTo(0, (y - top) * k); g.lineTo(320, (y - top) * k); }
    g.stroke();
    return c;
  }
  /** A ship drawn on 2 by 2 printed squares can also be one with large boxes. Only the player knows. */
  function sizes(): Child[] {
    const now = work.scale ?? 1, way = (scale: 1 | 2, title: string) => h('button', { type: 'button', class: 'button choice', 'data-k': title, 'aria-pressed': scale === now, onclick: () => { if (scale !== now) { rescale(work, scale); return; } set(askSize(work, false)); pick(riddles(work).length ? null : questions(work)[0]?.key ?? null); } }, shipWith(scale), h('b', null, title));
    return [ask('How large is one square of your ship?'), h('p', { class: 'soft' }, 'Look at the orange lines. The smallest box you can draw is one square.'), h('div', { class: 'either' }, way(1, '1 printed square'), way(2, '2 × 2 printed squares')), h('p', { class: 'soft' }, `It was read as ${now === 1 ? '1 printed square' : '2 × 2'}.`)];
  }
  /** One box and two explain what was drawn here almost equally well. */
  function riddle(r: Riddle): Child[] {
    const one = r.now.length === 1 ? 'now' : 'or', whole = (one === 'now' ? r.now : r.or)[0], pair = one === 'now' ? r.or : r.now;
    const answered = (which: 'now' | 'or') => { set(solve(work, r, which)); asked = Math.max(asked, questions(work).length); pick(riddles(work).length ? null : questions(work)[0]?.key ?? null); };
    const way = (title: string, boxes: readonly (Found | Mark)[], which: 'now' | 'or') => h('button', { type: 'button', class: 'button choice', 'data-k': title, onclick: () => answered(which) }, closeup(whole, boxes), h('b', null, title));
    // What was read in them stays out of it: when that is wrong too, neither answer would look right.
    return [ask('Is this one box or two?'), h('p', { class: 'soft' }, 'Look only at the orange borders.'), h('div', { class: 'either' }, way('One box', [whole], one), way('Two boxes', pair, one === 'now' ? 'or' : 'now')),
      h('p', null, 'Neither of them?'), h('div', { class: 'ways' }, byHand(r), round())];
  }
  function change(m: Mark): Child[] {
    const part = m.symbol && partInfo(partOf({ symbol: m.symbol, w: m.w, h: m.h })).name, wrong = wrongSize(m);
    return [ask(NAMES[m.symbol!]), h('p', { class: wrong ? 'note warning' : 'soft' }, wrong ? `It ${wrong}, so it would do nothing. Is it another part, or another size?` : part === NAMES[m.symbol!] ? 'Read from your page.' : `At this size it is called ${part!.toLowerCase()}.`), h('div', { class: 'asking' }, closeup(m), size(m)), every(m), h('div', { class: 'ways' }, button('Done', () => pick(null)), across(m))];
  }
  /** How large the box is, whether it is one or two, and where a weapon in it fires. */
  function size(m: Mark) {
    const line = (name: string, key: 'w' | 'h') => {
      const c = counter({ name: name.toLowerCase(), change: (by) => { const n = { w: m.w, h: m.h, [key]: m[key] + by }, next = n.w && n.h ? resize(work, m.key, 'end', m.x + n.w, m.y + n.h) : work; if (next === work) return; set(next); page.draw(); show(); } });
      c.set(m[key], true);
      c.el.querySelectorAll('button').forEach((b, i) => { b.dataset.k = `${key}${i}`; });
      return h('div', { class: 'line' }, h('span', null, name), c.el);
    };
    return h('div', { class: 'size' }, line('Squares wide', 'w'), line('Squares high', 'h'), h('p', { class: 'soft' }, 'Or pull the corners on your page.'), cutting(m), fires(m));
  }
  /** One box was taken for two, or two for one. With only one way to do it, there is nothing to choose. */
  function cutting(m: Mark): Child {
    const cuts = cutsOf(m), near = joins(work, m.key), begin = (what: 'split' | 'join') => { doing = what; page.draw(); show(); };
    return h('div', { class: 'ways' }, byHand(), cuts.length > 0 && button('Split in two', () => (cuts.length === 1 ? cut(cuts[0]) : begin('split'))), near.length > 0 && button('Join with another', () => (near.length === 1 ? join(near[0].with.key) : begin('join'))));
  }
  /** Where the weapon in a box fires. The arrow on the page does the same. */
  const fires = (m: Mark): Child => canPoint(m) && h('div', { class: 'fires-to' }, h('p', { class: 'soft' }, 'Where it fires. Or press the arrow on your page.'), directionButtons(directionOf(m), (to) => { set(point(work, m.key, to)); page.draw(); show(); }));
  const every = (m: Mark) => h('div', { class: 'every' }, SYMBOLS.map((s) => choice(m, s)));

  const keys = (e: KeyboardEvent) => { if (e.key === 'Escape' && doing && !busy) stopDoing(); else if (e.key === 'Escape' && picked !== null && !busy && !document.querySelector('dialog[open]')) pick(null); };
  addEventListener('keydown', keys);
  show();
  return { step: 'Check', picture: page.el, words: [panel], acts: [another, main], busy: true, leave: () => { page.stop(); removeEventListener('keydown', keys); } };
}
