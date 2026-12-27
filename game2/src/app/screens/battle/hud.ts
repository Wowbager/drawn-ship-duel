/** The names and bars of both sides, in the upper corners of a fight. */
import type { BattleState, ShipState, TeamId } from '../../../core/battle/types.ts';
import { h } from '../../ui.ts';

const KINDS = [['shield', 'Shield'], ['armour', 'Armour'], ['energy', 'Energy']] as const;
type Kind = (typeof KINDS)[number][0];
/** Below this share a bar blinks. Shields come and go, so they never do. */
const LOW: Record<Kind, number> = { shield: 0, armour: 0.25, energy: 0.08 };

/** Only touches the page when something changed. */
const writer = (set: (text: string) => void) => { let last = ''; return (text: string) => { if (text !== last) set(last = text); }; };

class Side {
  readonly el: HTMLElement;
  private parts = {} as Record<Kind, { row: HTMLElement; share: (t: string) => void; number: (t: string) => void }>;
  private name; private note;
  private fleet = h('span', { class: 'fleet', 'aria-hidden': true });
  private lit = '';

  /** The other side doesn't show its energy: watching its guns tells enough. */
  constructor(label: string, kinds: readonly Kind[]) {
    const name = h('b'), note = h('span', { class: 'state' });
    this.name = writer((t) => { name.textContent = t; }); this.note = writer((t) => { note.textContent = t; });
    const rows = KINDS.filter(([kind]) => kinds.includes(kind)).map(([kind, title]) => {
      const number = h('span'), fill = h('i'), row = h('div', { class: `gauge ${kind}` }, h('span', null, title), h('span', { class: 'seg', 'aria-hidden': true }, fill), number);
      this.parts[kind] = { row, share: writer((t) => fill.style.setProperty('--share', t)), number: writer((t) => { number.textContent = t; }) };
      return row;
    });
    this.el = h('section', { class: 'side', 'aria-label': label }, h('header', null, name, this.fleet), rows, note);
  }

  /** `one` is the ship to follow; without it the bars add up the whole side. */
  show(side: ShipState[], one: ShipState | null, name: string) {
    const ships = one ? [one] : side, alive = ships.filter((s) => s.alive), sum = (of: ShipState[], f: (s: ShipState) => number) => of.reduce((n, s) => n + f(s), 0);
    const set = (kind: Kind, now: number, full: number) => {
      const p = this.parts[kind], share = full ? now / full : 0;
      if (!p) return;
      p.row.hidden = !full;
      p.share(share.toFixed(3)); p.number(String(now > 0 ? Math.max(1, Math.round(now)) : 0));
      p.row.toggleAttribute('data-low', share < LOW[kind]);
    };
    const energy = sum(alive, (s) => s.energy), most = sum(ships, (s) => s.stats.energy);
    set('shield', sum(alive, (s) => s.shield), sum(ships, (s) => s.stats.shield));
    set('armour', sum(alive, (s) => s.armour), sum(ships, (s) => s.stats.armour));
    set('energy', energy, most);
    this.name(name);
    const left = side.filter((s) => s.alive).length, lead = one && alive.length ? one : null;
    this.note(!left ? 'Destroyed' : !lead ? (side.length > 1 ? `${left} of ${side.length} left` : '') : energy >= most - 0.5 ? '' : energy < most * 0.08 ? 'Out of energy' : lead.sideRest && lead.stats.mounts.some((m) => m.side) ? 'Side guns waiting' : lead.pause > 0 ? 'Not refilling' : 'Refilling');
    const lit = side.length > 1 ? side.map((s) => (s.alive ? (s === one ? 'M' : 'L') : 'x')).join('') : '';
    if (lit !== this.lit) { this.lit = lit; this.fleet.replaceChildren(...[...lit].map((c) => h('i', { class: c === 'x' ? 'lost' : c === 'M' ? 'mine' : '' }))); }
  }
}

export class Hud {
  readonly el: HTMLElement;
  private sides: [Side, Side];
  private names: [string, string];
  constructor(names: [string, string]) {
    this.names = names;
    this.sides = [new Side('Your side', ['shield', 'armour', 'energy']), new Side('Other side', ['shield', 'armour'])];
    this.el = h('div', { class: 'hud' }, this.sides[0].el, this.sides[1].el);
  }
  show(state: BattleState, mine: number | null) {
    this.sides.forEach((side, t) => {
      const ships = state.ships.filter((s) => s.team === (t as TeamId)), one = t === 0 && mine !== null ? state.ships[mine] : null;
      side.show(ships, one, one && ships.length > 1 ? one.entrant.design.name : this.names[t]);
    });
  }
  /** How far the bars reach down, in pixels from the top of `box`. */
  reach(box: DOMRect) { return Math.max(...this.sides.map((s) => s.el.getBoundingClientRect().bottom)) - box.top; }
}
