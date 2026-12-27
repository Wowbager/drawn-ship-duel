/** A quick battle: two sides of any ships, already facing each other behind the windows. */
import './quick.css';
import { readChoice, SKILLS, teamsOf, type Choice } from '../../quick/choice.ts';
import { quickFight } from '../../quick/fight.ts';
import { add, balance, lead, MOST, strength, surprise, without } from '../../quick/fleet.ts';
import { allShips } from '../../quick/ships.ts';
import { facing, flightDeck } from '../../flight.ts';
import { button, dock, tabs } from '../../pieces.ts';
import { keepingFocus } from '../../ships/focus.ts';
import { album } from '../../ships/ship-card.ts';
import type { ScreenOf } from '../../types.ts';
import { h } from '../../ui.ts';
import { picker, type Side } from './picker.ts';

export const create: ScreenOf<'quick'> = (app, route) => {
  const { store } = app, picture = album();
  let ships = allShips(store), pick: Choice = readChoice(store.recall('quick'), ships, route.ship);
  if (route.ship && pick.mine[0] !== route.ship) app.toast(ships.some((s) => s.key === route.ship) ? 'That ship can’t fly yet. Finish it first.' : 'That ship is no longer here.');
  else if (route.ship) store.remember('quick', pick);
  let teams = teamsOf(pick, ships);

  const space = h('div', { class: 'space' }), word = h('p', { class: 'balance', role: 'status' });
  const sides: Record<Side, HTMLElement> = { mine: h('section', { class: 'window mine' }), foes: h('section', { class: 'window foes' }) };
  const deck = flightDeck((t) => {
    const a = deck.el.getBoundingClientRect(), b = space.getBoundingClientRect(), of = (n: 0 | 1) => teams[n].map((e) => ({ design: e.design, coat: { mods: e.mods, metal: e.metal } }));
    // Narrower than the space between the windows, so that no flame ends up behind one.
    return facing(of(0), of(1), { x: b.left - a.left + b.width * 0.08, y: b.top - a.top, w: b.width * 0.84, h: b.height }, t);
  });
  const more = picker({ add: (side, key) => change({ [side]: add(pick[side], ships, key) }), closed: (side) => { mark(null); sides[side].querySelector<HTMLElement>('[data-k=add]')?.focus(); } });
  function mark(open: Side | null) {
    room.dataset.adding = open ?? '';
    for (const s of ['mine', 'foes'] as const) sides[s].querySelector('[data-k=add]')?.setAttribute('aria-expanded', String(open === s));
  }

  // A ship may have been deleted in another window, so everything is read again.
  function change(c: Partial<Choice>) { pick = readChoice({ ...pick, ...c }, ships); store.remember('quick', pick); show(); }

  /** One ship of a side. The same ship can come more than once, each on a line of its own. */
  function member(side: Side, key: string, i: number) {
    const s = ships.find((x) => x.key === key)!, name = s.design.name, look = picture(`${side} ${i}`, s.design, { mods: s.mods, ...(side === 'foes' && { metal: s.metal, side: 1 as const }) });
    const what = side === 'foes' ? h('div', { class: 'row' }, look, h('span', null, name))
      : h('button', { type: 'button', class: 'row', 'data-k': `fly ${i}`, 'aria-pressed': i === 0, onclick: () => change({ mine: lead(pick.mine, i) }) }, look, h('span', null, name, h('small', null, i ? 'Fly this one' : 'You fly this')));
    return h('li', null, what, h('button', { type: 'button', class: 'out', 'data-k': `out ${i}`, 'aria-label': `Remove ${name}`, onclick: () => change({ [side]: without(pick[side], i) }) }, 'Remove'));
  }
  function draw(side: Side) {
    const f = pick[side], full = f.length >= MOST, at = sides[side].querySelector('ul')?.scrollTop ?? 0, list = h('ul', { class: 'scroll' }, f.map((k, i) => member(side, k, i)));
    const lucky = () => change({ foes: surprise(strength(pick.mine, ships), ships, Math.random) });
    keepingFocus(sides[side], () => sides[side].replaceChildren(h('h2', null, side === 'mine' ? 'Your side' : 'The other side'), list,
      h('div', { class: 'adding' },
        h('button', { type: 'button', class: 'row hot', 'data-k': 'add', disabled: full, 'aria-expanded': more.side === side, onclick: () => { if (more.side === side) more.close(); else { mark(side); more.open(side, ships, pick[side]); } } }, full ? `Full, ${MOST} ships` : 'Add a ship'),
        side === 'foes' && h('button', { type: 'button', class: 'row', 'data-k': 'lucky', onclick: lucky }, 'Surprise me')),
      ...(side === 'foes' ? [h('div', { class: 'skill' }, h('span', { class: 'soft' }, 'They fly'), tabs('How well the other side flies', SKILLS.map((s) => [s.id, s.name] as const), pick.skill, (skill) => { change({ skill }); sides.foes.querySelector<HTMLElement>(`[data-tab=${skill}]`)?.focus(); }))] : [])), f.length ? `out ${f.length - 1}` : 'add');
    list.scrollTop = at;
  }
  function show() {
    teams = teamsOf(pick, ships);
    draw('mine'); draw('foes');
    word.classList.toggle('hot', !pick.mine.length || !pick.foes.length);
    word.textContent = balance(pick.mine, pick.foes, ships);
    for (const b of [fight, watch]) b.disabled = !pick.mine.length || !pick.foes.length;
    if (more.side) more.sync(ships, pick[more.side]);
    deck.refresh();
  }
  const go = (watching: boolean) => { store.remember('quick', pick); app.go({ screen: 'battle', battle: quickFight(pick, ships, watching) }); };
  const fight = button('Fight', () => go(false), 'main'), watch = button('Watch', () => go(true), '', { title: 'The computer flies both sides' });
  const room = h('div', { class: 'room' }, deck.el, h('h1', { class: 'sr-only' }, 'Quick battle'), sides.mine, h('div', { class: 'middle' }, space, word), sides.foes, more.el);
  room.dataset.adding = '';

  show();
  const stop = store.onChange(() => {
    const next = allShips(store);
    if (next.length === ships.length && next.every((s, i) => s.design === ships[i].design && s.mods === ships[i].mods)) return;
    ships = next; pick = readChoice(pick, ships); show();
  });
  return {
    title: 'Quick battle', leave() { stop(); deck.stop(); more.close(false); },
    el: h('main', { class: 'deck' }, room, dock(h('nav', { 'aria-label': 'Quick battle' }, button('Menu', () => app.go({ screen: 'home' })), button('My ships', () => app.go({ screen: 'hangar' }))), watch, fight)),
  };
};
