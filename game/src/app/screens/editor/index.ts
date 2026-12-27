import './style.css';
import { sameDrawing, type ShipDesign } from '../../../core/ship/design.ts';
import { learned } from '../../../core/campaign/rules.ts';
import { partInfo, partOf } from '../../../core/ship/parts.ts';
import { problems, type Problem } from '../../../core/ship/problems.ts';
import type { ScreenOf } from '../../types.ts';
import { dialog, h } from '../../ui.ts';
import { askName } from '../shipyard/rename.ts';
import { shareShip } from '../shipyard/share.ts';
import { duplicateBlock, moveBlock, removeBlock, stepSize } from './blocks.ts';
import { compare } from './facts.ts';
import { canWrap, movePoint, removePoint, SNAP, wrapBlocks } from './outline.ts';
import { createPanel, signSvg } from './panel.ts';
import { Session } from './session.ts';
import { createStage } from './stage.ts';

const UNDO = 'M9 7L4 12L9 17M4 12H14A5 5 0 0 1 14 22H11', REDO = 'M15 7L20 12L15 17M20 12H10A5 5 0 0 0 10 22H13';
const svg = (d: string) => `<svg viewBox="0 0 24 24" stroke-width="2.4" aria-hidden="true"><path d="${d}"/></svg>`;

export const create: ScreenOf<'editor'> = (app, route) => {
  const first = app.store.ship(route.ship);
  if (!first) return {
    title: 'Ship not found',
    el: h('main', null, h('div', { class: 'sheet' }, h('h1', null, 'This ship is not here'), h('p', null, 'It may have been deleted, or it is saved in another browser.'), h('p', null, h('button', { type: 'button', class: 'button main', onclick: () => app.go({ screen: 'shipyard' }, { replace: true }) }, 'To the shipyard')))),
  };
  const id = first.id, original = first.original;
  let kept = first, listed: Problem[] = [], checked: ShipDesign | null = null, spoken = '';
  // The offer to undo "Back to the original" ends with the next change, and with this visit.
  let restored: ShipDesign | null = null, dropToast = () => {};

  /** Every finished change is saved at once. If another tab deleted the ship meanwhile, it comes back rather than being lost. */
  const save = (design: ShipDesign) => {
    if (app.store.ship(id)) app.store.updateShip(id, design); else app.store.restoreShip({ ...kept, design, changed: Date.now() });
    kept = app.store.ship(id) ?? kept;
  };
  const s = new Session(first.design, save, () => refresh());
  const stage = createStage(s, first), say = stage.say, panel = createPanel(s, () => stage, say, learned(app.store.won()));

  // The bar at the top
  const name = h('span', null), status = h('small', { role: 'status' });
  const undo = h('button', { type: 'button', class: 'icon-button', 'aria-label': 'Undo', title: 'Undo (Ctrl+Z)', onclick: () => s.undo(), html: svg(UNDO) }), redo = h('button', { type: 'button', class: 'icon-button', 'aria-label': 'Redo', title: 'Redo (Ctrl+Shift+Z)', onclick: () => s.redo(), html: svg(REDO) });
  const fly = h('button', { type: 'button', class: 'button main', onclick: () => {
    const bad = listed.find((p) => p.level === 'error');
    if (bad) { say(`${bad.text} Fix this before it can fly.`); show(bad); } else app.go({ screen: 'quick', ship: id });
  } }, 'Fly');
  const rename = async () => { const v = await askName(s.design.name); if (v !== null) { const why = s.rename(v); if (why) say(why); } };
  const more = async () => {
    const what = await dialog({ title: s.design.name, choices: [
      { value: 'rename', label: 'Rename' }, { value: 'share', label: 'Share' },
      ...(sameDrawing(original, s.settled) ? [] : [{ value: 'original' as const, label: 'Back to the original' }]), { value: 'close', label: 'Close', look: 'quiet' },
    ] });
    if (what === 'rename') await rename();
    else if (what === 'share') await shareShip(app, s.settled);
    else if (what === 'original') { const why = s.replace({ ...original, name: s.design.name }); if (why) say(why); else { stage.fit(); restored = s.settled; dropToast = app.toast('Back to how it first was.', { label: 'Undo', run: () => { if (s.canUndo) s.undo(); } }); } }
  };
  const top = h('header', { class: 'bar' },
    h('button', { type: 'button', class: 'icon-button', 'aria-label': 'Back to the shipyard', onclick: () => app.back({ screen: 'shipyard' }), html: signSvg('left') }),
    h('div', { class: 'title' }, h('h1', { 'data-start': true, tabindex: -1 }, h('button', { type: 'button', 'aria-label': 'Rename', onclick: rename }, name)), status), undo, redo,
    h('button', { type: 'button', class: 'icon-button', 'aria-label': 'More', onclick: more, html: '<svg viewBox="0 0 24 24" stroke-width="4" aria-hidden="true"><path d="M5 12h.01M12 12h.01M19 12h.01"/></svg>' }), fly);

  // What lies over the drawing
  let finished = false, photo = false;
  const press = (label: string, on: () => boolean, act: () => void) => { const b = h('button', { type: 'button', onclick: () => { act(); redrawPresses(); } }, label); presses.push(() => b.setAttribute('aria-pressed', String(on()))); return b; };
  const presses: (() => void)[] = [], redrawPresses = () => { for (const f of presses) f(); };
  const views = h('div', { class: 'views' },
    h('div', { class: 'pair', role: 'group', 'aria-label': 'Show as' }, press('Drawing', () => !finished, () => { finished = false; stage.setFinished(false); }), press('Finished', () => finished, () => { finished = true; stage.setFinished(true); })),
    first.picture && first.pictureAt && h('div', { class: 'pair' }, press('Paper', () => photo && !finished, () => { photo = finished || !photo; finished = false; stage.setFinished(false); stage.setPhoto(photo); })));
  const zoom = h('div', { class: 'zoom', role: 'group', 'aria-label': 'Zoom' }, h('button', { type: 'button', class: 'icon-button', 'aria-label': 'Closer', onclick: () => stage.zoom(1.4) }, '+'), h('button', { type: 'button', class: 'icon-button', 'aria-label': 'Further away', onclick: () => stage.zoom(1 / 1.4) }, '−'));
  const all = h('button', { type: 'button', class: 'icon-button whole', 'aria-label': 'Whole ship', onclick: () => stage.fit(), html: svg('M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15') });

  // Tools
  const tool = (label: string, t: 'blocks' | 'outline') => press(label, () => s.tool === t, () => s.setTool(t));
  const mirror = h('button', { type: 'button', class: 'mirror', 'aria-pressed': false, onclick: () => { s.setMirror(s.fold === null); say(s.fold === null ? 'Both sides change by themselves.' : 'Both sides change together.'); }, html: svg('M12 3V21M9 7L4 17H9ZM15 7L20 17H15Z') + '<span>Mirror</span>' });
  const tools = h('div', { class: 'tools' }, h('div', { class: 'pair', role: 'group', 'aria-label': 'Change' }, tool('Blocks', 'blocks'), tool('Outline', 'outline')), mirror);
  const issues = h('div', { class: 'issues', role: 'group', 'aria-label': 'Problems' }), stats = h('dl', { class: 'numbers', 'aria-label': 'What the ship can do' }), voice = h('p', { class: 'sr-only', 'aria-live': 'polite' });

  let turn = 0;
  /** Goes through the blocks a problem is about, one press at a time. */
  function show(p: Problem) {
    if (!p.blocks.length) return;
    if (s.tool !== 'blocks') s.setTool('blocks');
    s.pick({ block: s.design.blocks.indexOf(p.blocks[turn++ % p.blocks.length]) }); stage.reveal();
  }
  function showIssues() {
    issues.replaceChildren(...listed.map((p) => {
      const alone = p.level === 'error' ? p.blocks.map((b) => s.design.blocks.indexOf(b)).filter((i) => canWrap(s.design, i)) : [];
      return h('div', { class: `note ${p.level}` }, h('span', null, p.text),
        p.blocks.length > 0 && h('button', { type: 'button', onclick: () => show(p) }, 'Show'),
        alone.length > 0 && h('button', { type: 'button', onclick: () => { const why = s.apply(wrapBlocks(s.design, alone)); if (why) say(why); } }, 'Build hull around'));
    }));
    issues.hidden = !listed.length;
  }
  function refresh() {
    const d = s.design;
    if (restored && s.settled !== restored) { restored = null; dropToast(); }
    if (checked !== d) {
      checked = d; listed = [...problems(d)].sort((a, b) => Number(a.level === 'warning') - Number(b.level === 'warning'));
      showIssues();
      stats.replaceChildren(...compare(s.start, d).map((r) => h('div', null, h('dt', null, r.name), h('dd', null, r.now, r.change && h('span', { class: r.good ? 'better' : 'worse' }, ` ${r.change}`)))));
    }
    name.textContent = d.name; undo.disabled = !s.canUndo; redo.disabled = !s.canRedo;
    const bad = listed.some((p) => p.level === 'error');
    fly.classList.toggle('waiting', bad);
    status.textContent = !app.store.lasting ? 'Can’t be saved here' : bad ? 'Saved, unfinished' : s.canUndo || s.canRedo ? 'Saved' : 'Saves by itself';
    mirror.setAttribute('aria-pressed', String(s.fold !== null));
    redrawPresses(); panel.update(); stage.update(listed);
    if (!s.dragging) {
      const b = s.block === null ? null : d.blocks[s.block], text = b ? `${partInfo(partOf(b)).name}, ${b.w} by ${b.h}, column ${b.x + 1}, row ${b.y + 1}${b.side ? `, fires ${b.side}` : ''}. Block ${s.block! + 1} of ${d.blocks.length}.` : s.spot ? 'Outline point chosen.' : '';
      if (text !== spoken) voice.textContent = spoken = text;
    }
  }

  const act = (r: Parameters<Session['apply']>[0]) => { const why = s.apply(r); if (why) say(why); else stage.reveal(); };
  const keys = (e: KeyboardEvent) => {
    const on = e.target as HTMLElement, ctrl = e.ctrlKey || e.metaKey;
    if (e.defaultPrevented || e.altKey || document.querySelector('dialog[open]') || on.closest('input, textarea, select')) return;
    const k = e.key.toLowerCase(), i = s.block, spot = s.spot, inStage = on === stage.el || on === document.body;
    const arrow = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] } as Record<string, [number, number]>)[k];
    if (ctrl && k === 'z') { if (e.shiftKey) s.redo(); else s.undo(); }
    else if (ctrl && k === 'y') s.redo();
    else if (ctrl && k === 'd' && i !== null) act(duplicateBlock(s.design, i, s.fold));
    else if (ctrl) return;
    else if (arrow && i !== null) act(e.shiftKey ? stepSize(s.design, i, arrow[0], arrow[1], s.fold) : moveBlock(s.design, i, arrow[0], arrow[1], s.fold));
    else if (arrow && spot) { const [x, y] = s.design.hull[spot.outline][spot.point]; act(movePoint(s.design, spot, x + arrow[0] * SNAP, y + arrow[1] * SNAP, s.fold)); }
    else if ((k === 'delete' || k === 'backspace') && (i !== null || spot)) act(i !== null ? removeBlock(s.design, i, s.fold) : removePoint(s.design, spot!, s.fold));
    else if (k === 'escape') { if (s.dragging) s.cancel(); else if (panel.swapping) panel.stopSwapping(); else s.pick(null); }
    else if (inStage && (k === '+' || k === '=')) stage.zoom(1.25);
    else if (inStage && k === '-') stage.zoom(0.8);
    else if (inStage && k === '0') stage.fit();
    else if (inStage && (k === 'pagedown' || k === 'pageup' || (on === stage.el && (k === 'enter' || k === ' ')))) {
      const by = k === 'pageup' ? -1 : 1;
      if (s.tool === 'blocks') { const n = s.design.blocks.length; s.pick({ block: i === null ? (by > 0 ? 0 : n - 1) : (i + by + n) % n }); }
      else { const all = s.design.hull.flatMap((o, outline) => o.map((_, point) => ({ outline, point }))), at = spot ? all.findIndex((v) => v.outline === spot.outline && v.point === spot.point) : by > 0 ? -1 : 0; s.pick({ spot: all[(at + by + all.length) % all.length] }); }
      stage.reveal();
    } else return;
    e.preventDefault();
  };
  document.addEventListener('keydown', keys);

  const stop = app.store.onChange(() => {
    const now = app.store.ship(id);
    if (now && !(sameDrawing(now.design, s.settled) && now.design.name === s.settled.name) && now.changed > kept.changed) { kept = now; s.replace(now.design); say('This ship was changed in another window. Undo brings back your version.'); }
    refresh();
  });
  const el = h('main', null, top, h('div', { class: 'stage-room' }, stage.el, views, zoom, all), tools, panel.el, issues, stats, voice,
    h('p', { class: 'sr-only', id: 'editor-keys' }, 'Enter or Page down goes to the next block. Arrow keys move it, with Shift they change its size. Delete removes it. Plus and minus zoom.'));
  refresh();
  return { el, title: `Edit ${first.design.name}`, leave() { s.cancel(); dropToast(); document.removeEventListener('keydown', keys); stop(); stage.destroy(); } };
};
