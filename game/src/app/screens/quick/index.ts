import './quick.css';
import type { Entrant } from '../../../core/battle/types.ts';
import { frameFor, shipSvg } from '../../../paper/index.ts';
import { add, count, MOST, remove, surprise, tidy, whyNot, type Fleet } from '../../fleet.ts';
import { enemyPicks, hangar, type Pick } from '../../hangar.ts';
import { facts, verdict } from '../../outcome.ts';
import { faceOff, topBar } from '../../pieces.ts';
import type { BattleRequest, ScreenOf } from '../../types.ts';
import { counter, h, plural } from '../../ui.ts';

type Choice = { ship: string; allies: Fleet; foes: Fleet };

export const create: ScreenOf<'quick'> = (app, route) => {
  const { store } = app;
  let mine: Pick[] = [], all: Pick[] = [], pick: Choice = { ship: '', allies: [], foes: [] };
  const picture = faceOff(), flyers = h('div', { class: 'flyers', role: 'radiogroup', 'aria-label': 'Your ship' }), foes = h('div', { class: 'list' }), allies = h('div', { class: 'list' });
  const summary = h('p', { role: 'status' }), alliesNote = h('span', { class: 'soft' });
  const byKey = (k: string) => all.find((s) => s.key === k)!;

  function read(wish?: string) {
    mine = hangar(store); all = [...mine, ...enemyPicks()];
    const old = store.recall<Partial<Choice>>('quick'), able = (k: unknown): k is string => mine.some((s) => s.key === k && !s.grounded);
    const ship = [wish, pick.ship, old?.ship, 'raider'].find(able)!;
    pick = { ship, allies: tidy(old?.allies, all, Infinity, MOST - 1), foes: tidy(old?.foes, all) };
    if (!pick.foes.length) pick.foes = [ship === 'fortress' ? 'raider' : 'fortress'];
    if (wish && !able(wish)) app.toast(mine.some((s) => s.key === wish) ? 'That ship can’t fly yet. Fix it in the shipyard first.' : 'That ship is no longer here.');
  }
  function change(c: Partial<Choice>) { pick = { ...pick, ...c }; store.remember('quick', pick); show(); }

  let shown: (() => void)[] = [];
  function build() {
    const frame = frameFor(mine.map((s) => s.design));
    shown = [];
    flyers.replaceChildren(...mine.map((s) => {
      const radio = h('input', { type: 'radio', name: 'ship', value: s.key, class: 'sr-only', disabled: !!s.grounded, onchange: () => change({ ship: s.key }) });
      shown.push(() => { radio.checked = pick.ship === s.key; });
      return h('label', { class: `card flyer${s.grounded ? ' off' : ''}` }, radio, h('span', { class: 'drawing', html: shipSvg(s.design, { frame }) }), h('span', { class: 'name' }, s.design.name), h('span', { class: s.grounded ? 'grounded' : 'soft' }, s.grounded ?? s.role));
    }));
    const list = (side: 'foes' | 'allies') => {
      const most = side === 'foes' ? MOST : MOST - 1, group = (title: string, ships: Pick[]) => ships.length ? [h('h3', null, title), ...ships.map((s) => {
        const c = counter({ name: s.design.name, change: (by) => change({ [side]: by > 0 ? add(pick[side], all, s.key, Infinity, most) : remove(pick[side], s.key) }) });
        const row = h('div', { class: 'row' }, h('span', { class: `drawing ${s.metal ?? ''}`, html: shipSvg(s.design) }), h('span', { class: 'who' }, s.design.name, s.grounded && h('small', { class: 'grounded' }, s.grounded)), !s.grounded && c.el);
        shown.push(() => { const n = count(pick[side], s.key); c.set(n, !whyNot(pick[side], all, s.key, Infinity, most)); row.classList.toggle('chosen', n > 0); });
        return row;
      })] : [];
      return [...group('Your ships', mine.filter((s) => s.kind === 'own')), ...group('Ready-made', mine.filter((s) => s.kind === 'ready')), ...group('From the campaign', all.filter((s) => s.kind === 'enemy'))];
    };
    foes.replaceChildren(...list('foes')); allies.replaceChildren(...list('allies'));
    show();
  }
  function entrants(): [Entrant[], Entrant[]] {
    const e = (k: string, metal: Entrant['metal']): Entrant => { const s = byKey(k); return { design: s.design, metal: s.metal ?? metal }; };
    // Allies always fly blue, whatever they are made of elsewhere, so that the sides can be told apart.
    return [[pick.ship, ...pick.allies].map((k) => ({ ...e(k, 'blue'), metal: 'blue' as const })), pick.foes.map((k) => e(k, 'rust'))];
  }
  const crowd = (f: Fleet) => (f.length === 1 ? byKey(f[0]).design.name : plural(f.length, 'ship'));
  function show() {
    for (const f of shown) f();
    picture.show(...entrants());
    alliesNote.textContent = pick.allies.length ? `${plural(pick.allies.length, 'ship')} with you` : 'Optional';
    summary.textContent = pick.foes.length ? `${byKey(pick.ship).design.name}${pick.allies.length ? ` and ${crowd(pick.allies)}` : ''} against ${crowd(pick.foes)}` : 'Add someone to fight against.';
    for (const b of [fight, watch]) b.disabled = !pick.foes.length;
  }

  function go(watching: boolean) {
    if (!pick.foes.length) return;
    store.remember('quick', pick);
    const teams = entrants(), side = (n: number, name: string) => (n > 1 ? plural(n, 'ship') : name);
    const names: [string, string] = [side(teams[0].length, teams[0][0].design.name + (watching ? '' : ' (you)')), side(teams[1].length, teams[1][0].design.name)];
    const battle: BattleRequest = {
      mode: 'quick', names, watch: watching, back: { screen: 'quick' }, tip: watching ? 'The computer flies both sides.' : byKey(pick.ship).tip || undefined,
      setup: () => ({ teams, goal: { kind: 'lastStanding' }, seed: (Math.random() * 2 ** 31) | 0 }),
      ended: (state) => ({ title: verdict(state, watching ? names : ['', ''], watching), body: facts(state) }),
    };
    app.go({ screen: 'battle', battle });
  }
  function lucky() {
    const able = mine.filter((s) => !s.grounded), ship = able[Math.floor(Math.random() * able.length)];
    change({ ship: ship.key, allies: [], foes: surprise(ship.cost, all, Math.random) });
    flyers.querySelector('input:checked')?.closest('.card')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  const fight = h('button', { type: 'button', class: 'button main', onclick: () => go(false) }, 'Fight'), watch = h('button', { type: 'button', class: 'button', onclick: () => go(true) }, 'Watch');

  read(route.ship);
  if (route.ship) store.remember('quick', pick);
  build();
  const stop = store.onChange(() => { if (hangar(store).map((s) => s.design).some((d, i) => d !== mine[i]?.design) || hangar(store).length !== mine.length) { read(); build(); } });

  return {
    title: 'Quick battle', leave: () => { stop(); picture.stop(); },
    el: h('main', null, h('div', { class: 'sheet' },
      topBar('Quick battle', h('button', { type: 'button', class: 'button', onclick: lucky }, 'Surprise me')),
      h('p', { class: 'lead' }, 'Any ship against any others. Unlike in the campaign, every block works here.'),
      picture.el,
      h('div', { class: 'columns' },
        h('section', null, h('h2', null, 'You fly'), flyers, h('details', { open: pick.allies.length > 0 }, h('summary', null, 'Bring allies ', alliesNote), h('p', { class: 'soft' }, 'The computer flies them. If your ship is lost, you take over the next.'), allies)),
        h('section', null, h('h2', null, 'Against'), h('p', { class: 'soft' }, `Up to ${MOST} ships, all flown by the computer.`), foes)),
      h('div', { class: 'bar' }, summary, watch, fight))),
  };
};
