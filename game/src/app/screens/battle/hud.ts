/** The bars on both sides of a fight. */
import type { BattleState, ShipState, TeamId } from '../../../core/battle/types.ts';
import type { SymbolId } from '../../../core/ship/design.ts';
import { blockSvg } from '../../../paper/index.ts';
import { h } from '../../ui.ts';

const KINDS = [['shield', 'Shield', 'energyShield'], ['armour', 'Armour', 'armour'], ['energy', 'Energy', 'tank']] as const satisfies readonly (readonly [string, string, SymbolId])[];
type Kind = (typeof KINDS)[number][0];

/** Only touches the page when something changed. */
const writer = (el: HTMLElement) => { let last = ''; return (text: string) => { if (text !== last) el.textContent = last = text; }; };

class Side {
  readonly el: HTMLElement;
  /** The upright bars, which take room beside the fight. */
  readonly tubes: HTMLElement;
  private parts = {} as Record<Kind, { row: HTMLElement; tube: HTMLElement; fill: HTMLElement; number: (t: string) => void }>;
  private name; private note;
  private fleet = h('span', { class: 'fleet', 'aria-hidden': true });
  private lit = '';

  constructor(label: string) {
    const name = h('strong'), note = h('span', { class: 'state' });
    this.name = writer(name); this.note = writer(note);
    this.tubes = h('div', { class: 'tubes', 'aria-hidden': true });
    const rows = KINDS.map(([kind, title, symbol]) => {
      const number = h('b'), fill = h('u'), tube = h('i', { class: kind }, fill), row = h('div', { class: `bar ${kind}` }, h('span', { class: 'sign', html: blockSvg({ symbol, w: 1, h: 1 }, title) }), number);
      this.tubes.append(tube);
      this.parts[kind] = { row, tube, fill, number: writer(number) };
      return row;
    });
    this.el = h('section', { class: 'side', 'aria-label': label }, h('header', null, name, this.fleet, note), h('div', { class: 'numbers' }, rows), this.tubes);
  }

  /** `one` is the ship to follow; without it the bars add up the whole side. */
  show(side: ShipState[], one: ShipState | null, name: string) {
    const ships = one ? [one] : side, alive = ships.filter((s) => s.alive), sum = (of: ShipState[], f: (s: ShipState) => number) => of.reduce((n, s) => n + f(s), 0);
    const set = (kind: Kind, now: number, full: number) => {
      const p = this.parts[kind], share = full ? now / full : 0;
      p.row.hidden = p.tube.hidden = !full;
      p.fill.style.scale = `1 ${share.toFixed(3)}`;
      p.number(String(now > 0 ? Math.max(1, Math.round(now)) : 0));
      p.tube.toggleAttribute('data-low', share < (kind === 'energy' ? 0.08 : 0.25) && kind !== 'shield');
    };
    const energy = sum(alive, (s) => s.energy), most = sum(ships, (s) => s.stats.energy);
    set('shield', sum(alive, (s) => s.shield), sum(ships, (s) => s.stats.shield));
    set('armour', sum(alive, (s) => s.armour), sum(ships, (s) => s.stats.armour));
    set('energy', energy, most);
    this.name(name);
    const left = side.filter((s) => s.alive).length, lead = alive.length === 1 ? alive[0] : null;
    this.note(!left ? 'Destroyed' : !lead ? `${left} of ${side.length} left` : energy >= most - 0.5 ? 'Tanks full' : energy < most * 0.08 ? 'Out of energy' : lead.sideRest && lead.stats.mounts.some((m) => m.side) ? 'Side guns waiting' : lead.pause > 0 ? 'Not refilling' : 'Refilling');
    const lit = side.length > 1 ? side.map((s) => (s.alive ? (s === one ? 'M' : 'L') : 'x')).join('') : '';
    if (lit !== this.lit) { this.lit = lit; this.fleet.replaceChildren(...[...lit].map((c) => h('i', { class: c === 'x' ? 'lost' : c === 'M' ? 'mine' : '' }))); }
  }
}

export class Hud {
  readonly el: HTMLElement;
  private sides: [Side, Side];
  private names: [string, string];
  constructor(names: [string, string], pause: HTMLElement) {
    this.names = names;
    this.sides = [new Side('Your side'), new Side('Other side')];
    this.el = h('div', { class: 'hud' }, this.sides[0].el, pause, this.sides[1].el);
  }
  show(state: BattleState, mine: number | null) {
    this.sides.forEach((side, t) => {
      const ships = state.ships.filter((s) => s.team === (t as TeamId)), one = t === 0 && mine !== null ? state.ships[mine] : null;
      side.show(ships, one, one && ships.length > 1 ? one.entrant.design.name : this.names[t]);
    });
  }
  /** Where the bars leave off, in pixels from the left and right edge of `box`. */
  room(box: DOMRect) { const [a, b] = this.sides.map((s) => s.tubes.getBoundingClientRect()); return { left: Math.max(0, a.right - box.left), right: Math.max(0, box.right - b.left) }; }
}
