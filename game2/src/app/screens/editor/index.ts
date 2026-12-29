/** The shipyard: one ship on the workbench. Its fields lie over the finished hull, and parts are dragged onto them. */
import './style.css';
import './windows.css';
import { classesOf } from '../../../core/campaign/progress.ts';
import { classOf, classPoints } from '../../../core/ship/classes.ts';
import type { CheatSheet } from '../../../core/ship/cheatsheets.ts';
import { sameDrawing, isEmpty, type ShipDesign, type SymbolId } from '../../../core/ship/design.ts';
import type { Mods } from '../../../core/ship/modifiers.ts';
import { partInfo, partOf, sizeProblem } from '../../../core/ship/parts.ts';
import { feet, placeFrame, taskFrame } from '../../game-frame.ts';
import { button } from '../../pieces.ts';
import type { ScreenOf } from '../../types.ts';
import { h, plural, usesTouch } from '../../ui.ts';
import { SYMBOL_NAMES } from '../../symbol-words.ts';
import { classNews } from './class.ts';
import { createCoach, isNew } from './coach.ts';
import { blockFacts } from './facts.ts';
import { createDeal } from './deal.ts';
import type { Desk, Tab } from './desk.ts';
import { issuesOf, type Issue } from './issues.ts';
import { listenToKeys, removal } from './keys.ts';
import { createLine } from './line.ts';
import { createModifiers } from './modifiers.ts';
import { moreRows, testShip } from './more.ts';
import { canWrap, wrapBlocks } from './outline.ts';
import { createParts } from './parts.ts';
import { popUp } from './pop.ts';
import { sameMods, Session, type Steps } from './session.ts';
import { createShape } from './shape.ts';
import { createShip } from './ship.ts';
import { signSvg, type Sign } from '../../signs.ts';
import { createStage } from './stage.ts';

const TABS: readonly (readonly [Tab, string])[] = [['parts', 'Parts'], ['shape', 'Shape'], ['mods', 'Modifiers'], ['ship', 'Ship']];
/** Without room for three windows side by side, the one about the ship becomes a tab. */
const SMALL = '(max-width: 900px), (max-height: 480px)';

/** What to do with empty fields, and how much still fits in the class. */
function emptyWords(d: ShipDesign, n: number, campaign: boolean): string {
  const c = classOf(d), left = c ? c.points - classPoints(d) : 0, how = 'Press one to fill it.';
  return `${plural(n, 'empty field')}${campaign && c ? `, ${plural(left, 'point')} left` : ''}. ${how}`;
}
/** The steps of the last visit. */
let left: { id: string; steps: Steps } | null = null;

export const create: ScreenOf<'editor'> = (app, route) => {
  const { store } = app, first = store.ship(route.ship);
  if (!first) return {
    title: 'Ship not found',
    el: taskFrame(app, 'editor', { title: 'Shipyard', class: 'missing' }, h('section', { class: 'window' }, h('h2', null, 'This ship is not here'), h('p', null, 'It may have been deleted, or it is saved in another browser.'), feet(button('Hangar for quick battles', () => app.go({ screen: 'hangar' })), button('Hangar', () => app.go({ screen: 'shipyard' }), 'main')))),
  };
  const id = first.id, campaign = first.place === 'campaign', MEMO = `aim:${id}`, small = matchMedia(SMALL);
  let kept = first, saving = false, tab: Tab = route.tab ?? 'parts', held: SymbolId | null = null, listed: Issue[] = [], checked = '', settled = first.design, message = '', quiet = 0;
  // The offer to undo a way back ends with the next change, and with this visit.
  let restored: ShipDesign | null = null, dropToast = () => {};

  /** Every finished change is saved at once. If another tab deleted the ship meanwhile, the plan comes back rather than being lost, but not what was built: that was scrapped. */
  const save = (design: ShipDesign, mods: Mods) => {
    saving = true;
    if (!store.ship(id)) store.restoreShip({ ...kept, design, mods, build: null, changed: Date.now() });
    else { if (kept.design !== design) store.updateShip(id, design); if (!sameMods(store.ship(id)!.mods, mods)) store.setMods(id, mods); }
    kept = store.ship(id) ?? kept; saving = false;
  };
  // Coming back from a test flight, every step can still be undone.
  const s = new Session(first.design, save, () => refresh(), first.mods);
  if (left?.id === id) s.resume(left.steps);
  const say = (text: string) => { message = text; clearTimeout(quiet); if (text) quiet = window.setTimeout(() => { message = ''; tell(); }, 2600 + text.length * 50); tell(); };
  const coach = createCoach(app, s, { id, campaign, changed: () => refresh() });
  const desk: Desk = {
    s, say, coach, tab: () => tab, held: () => held,
    unlocked: () => { if (!campaign) return null; const p = store.progress(); return { found: p.found, classes: classesOf(p) }; },
    hold(p) { if (p === held) return; held = p; if (p) { message = ''; if (s.picked) s.pick(null); } refresh(); },
    run(r) { message = ''; const why = s.apply(r); if (why) say(why); return !why; },
  };

  const stage = createStage(desk, () => line.el.offsetHeight), parts = createParts(desk, () => stage), shape = createShape(desk, () => stage), mods = createModifiers(desk);
  const ship = createShip(desk, store.recall<{ sheet?: CheatSheet['id'] }>(MEMO)?.sheet ?? null, (sheet) => store.remember(MEMO, { sheet }));
  const pages: Record<Tab, { el: HTMLElement; update(): void }> = { parts, shape, mods, ship };
  let turn = 0;
  /** Goes through the fields a problem is about, one press at a time. */
  function show(p: Issue) {
    if (p.tab) { turnTo(p.tab); return; }
    if (tab === 'mods' || tab === 'ship') turnTo('parts');
    held = null; message = '';
    s.pick({ block: s.design.blocks.indexOf(p.blocks[turn++ % p.blocks.length]) });
  }
  const line = createLine({ show, fix(p) {
    const alone = p.level === 'error' ? p.blocks.map((b) => s.design.blocks.indexOf(b)).filter((i) => i >= 0 && canWrap(s.design, i)) : [];
    return alone.length ? { label: 'Make it a separate part', run: () => desk.run(wrapBlocks(s.design, alone)) } : null;
  } });

  // The windows
  const name = h('h2'), title = h('p', { class: 'sr-only', 'data-start': true, tabindex: -1 }), body = h('div', { class: 'body' });
  const heads = h('div', { class: 'heads', role: 'group', 'aria-label': 'Shipyard' }, TABS.map(([t, label]) => h('button', { type: 'button', class: t === 'ship' ? 'for-small' : '', 'data-page': t, onclick: () => turnTo(t) }, label)));
  const work = h('section', { class: 'window work' }, heads, body), about = h('section', { class: 'window info' }, name), bench = h('div', { class: 'bench' }, coach.el, stage.el, line.el);
  const teach = () => { turnTo('parts'); coach.start(); };
  function turnTo(t: Tab) { if (t === tab) return; tab = t; held = null; message = ''; if (s.picked) s.pick(null); lay(); stage.refresh(); refresh(); }

  // The tools stand above the ship they change, and what comes of it in the window about it.
  const act = (sign: Sign, label: string, onclick: () => void, tip?: string) => h('button', { type: 'button', class: 'button tool', title: tip, 'aria-label': label, onclick }, h('span', { class: 'sign', html: signSvg(sign) }), h('span', { class: 'word' }, label));
  const undo = act('undo', 'Undo', () => s.undo(), 'Ctrl+Z'), redo = act('redo', 'Redo', () => s.redo(), 'Ctrl+Shift+Z');
  const both = act('both', 'Both sides: on', () => { s.setMirror(s.fold === null); say(s.fold === null ? 'Now you change one side only.' : 'Both sides change together.'); }, 'Change both sides together, or one side only'), more = act('more', 'More', () => {});
  const tools = h('div', { class: 'tools', role: 'group', 'aria-label': 'Tools' }, undo, redo, both, more);
  /** The first thing that keeps the ship on the ground, said and shown. */
  const refused = (why: string) => { const p = listed.find((v) => v.level === 'error' || v.level === 'locked'); if (p?.blocks.length) { show(p); return; } say(p?.text ?? why); };
  const deal = campaign ? createDeal(app, id, refused, () => testShip({ app, s, ship: store.ship(id) ?? kept }), (text) => { say(text); }, () => { save(s.settled, s.mods); say('It is in your hangar again.'); refresh(); }) : null;
  const fly = button('Use in a battle', () => { const bad = listed.find((p) => p.level === 'error'); if (bad) refused(bad.text); else app.go({ screen: 'quick', ship: id }); }, 'main');
  const foot = feet(deal?.el ?? fly);
  const back = (design: ShipDesign, m: Mods, text: string) => {
    const why = s.replace({ ...design, name: s.settled.name }, m);
    if (why) { say(why); return; }
    restored = s.settled; dropToast(); dropToast = app.toast(text, { label: 'Undo', run: () => { if (s.canUndo) s.undo(); } });
  };
  const el = placeFrame(app, 'editor', first.place, { title: first.design.name, lesson: () => ({ label: 'Show me how it works', run: teach }) }, title, work, bench, about);
  el.append(stage.ghost, h('p', { class: 'sr-only', id: 'yard-keys' }, 'Arrow keys go to the next one. Enter chooses it. Under Shape, arrow keys then move it, and with Shift they change its size. Delete removes it.'));
  const heading = el.querySelector('.top h1')!;
  const shutMore = popUp(() => el, more, 'More', () => moreRows({ app, s, ship: store.ship(id) ?? kept, before: first.mods, say, back, ready: () => !!deal?.ready(), shut: () => shutMore() }));

  /** Puts everything where this window size has room for it. */
  function lay() {
    if (tab === 'ship' && !small.matches) tab = 'parts';
    for (const b of heads.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.page === tab));
    if (body.firstChild !== pages[tab].el) body.replaceChildren(pages[tab].el);
    if (!small.matches && ship.el.parentNode !== about) name.after(ship.el);
    const window = small.matches ? work : about;
    if (foot.parentNode !== window) window.append(foot);
  }

  /** The line under the ship. */
  function tell() {
    const d = s.design, i = s.block, b = i === null ? null : d.blocks[i], n = d.blocks.filter(isEmpty).length, gone = removal(desk);
    const chosen = (title: string, text: string) => line.say(`${title} ${text} ${gone?.label}`, h('div', { class: 'chosen' }, h('p', null, h('b', null, title), h('span', null, text)), gone && button(gone.label, () => removal(desk)?.run())));
    const hint = (text: string) => line.say(text, h('p', { class: 'hot' }, text));
    if (message) hint(message);
    else if (held) hint(`${SYMBOL_NAMES[held]}: press a field, or draw one on free hull.`);
    else if (b) chosen(`${partInfo(partOf(b)).name}, ${b.w} by ${b.h}`, isEmpty(b) ? 'Pull its edges, or say what stands on it.' : sizeProblem(b) ? `It ${sizeProblem(b)}, so it does nothing.` : blockFacts(b).slice(0, 3).join(', '));
    else if (s.spot) chosen('Hull point', usesTouch() ? 'Pull it to where you want it.' : 'Pull it, or move it with the arrow keys.');
    else if (tab !== 'mods' && deal?.ready()) hint(n ? `Built and ready to fly. ${plural(n, 'empty field')} left.` : 'Built and ready to fly.');
    else hint(tab === 'mods' ? 'The hull shows what you pick.' : tab === 'shape' ? 'Pull the points. Press the line to add one.' : tab === 'ship' || coach.step() ? '' : `${n ? emptyWords(d, n, campaign) : 'Every field is in use. Drag across free hull to draw another.'}${usesTouch() && stage.tiny() ? ' Pinch to zoom in.' : ''}`);
  }
  function refresh() {
    const d = s.design, unlocked = desk.unlocked();
    if (restored && s.settled !== restored) { restored = null; dropToast(); }
    // Undo may choose a point again. It is shown, because keys must never change something unseen.
    if (s.spot && tab !== 'shape') { tab = 'shape'; lay(); stage.refresh(); }
    if (s.block !== null && (tab === 'mods' || tab === 'ship')) { s.pick(null); return; }
    const key = JSON.stringify([d.blocks, d.hull, s.mods, unlocked, store.lasting, tab === 'mods']);
    if (checked !== key) {
      checked = key; listed = issuesOf(d, { unlocked, mods: s.mods });
      line.issues([...(store.lasting ? [] : [{ level: 'warning' as const, text: 'This browser can’t save anything. The ship is gone when you close the page.', blocks: [] }]), ...listed.filter((i) => i.tab !== tab)]);
    }
    name.textContent = 'About this ship'; heading.textContent = d.name; title.textContent = `Shipyard: ${d.name}`;
    undo.disabled = !s.canUndo; redo.disabled = !s.canRedo;
    const word = `Both sides: ${s.fold === null ? 'off' : 'on'}`;
    both.querySelector('.word')!.textContent = word; both.setAttribute('aria-label', word); both.querySelector('.sign')!.innerHTML = signSvg(s.fold === null ? 'one' : 'both');
    coach.update(); pages[tab].update(); if (tab !== 'ship') ship.update();
    deal?.update(s.settled, s.mods); fly.classList.toggle('off', listed.some((p) => p.level === 'error'));
    if (!s.dragging && s.settled !== settled) { const news = classNews(settled, s.settled); settled = s.settled; if (news) say(news); }
    bench.classList.toggle('coached', coach.step() !== null);
    tell(); stage.update(listed, coach.glow());
  }

  bench.append(tools);
  const stopKeys = listenToKeys(desk, stage, line.shut);
  const stop = store.onChange(() => {
    if (saving) return;
    const now = store.ship(id);
    if (!now) say('This ship was deleted in another window. Change it or keep it, and it is back.');
    if (now && now.changed > kept.changed && !(sameDrawing(now.design, s.settled) && now.design.name === s.settled.name && sameMods(now.mods, s.mods))) { kept = now; s.replace(now.design, now.mods); say('This ship was changed in another window. Undo brings back your version.'); }
    refresh();
  });
  small.addEventListener('change', lay);
  lay();
  s.setMirror(true);
  if (campaign && !route.tab && isNew(store)) coach.start();
  return { el, title: `${first.design.name} in the shipyard`, report: () => { const { picture } = store.ship(id) ?? kept; return { state: { page: tab, design: s.design, mods: s.mods, picked: s.picked, holding: held, problems: listed.map((p) => p.text) }, ...(picture && { scan: picture }) }; }, leave() { stage.cancel(); s.cancel(); left = { id, steps: s.steps() }; shutMore(); dropToast(); clearTimeout(quiet); small.removeEventListener('change', lay); stopKeys(); stop(); stage.leave(); } };
};
