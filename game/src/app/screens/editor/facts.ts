/** What parts do, in a few words and numbers for the player. The guide uses these too. */
import { firepower } from '../../../core/campaign/price.ts';
import { cost } from '../../../core/campaign/rules.ts';
import type { Block, ShipDesign } from '../../../core/ship/design.ts';
import { blockStats, FAMILIES, partInfo, partOf, type Group, type PartId } from '../../../core/ship/parts.ts';
import { shipStats, type ShipStats } from '../../../core/ship/stats.ts';
import { TUNING } from '../../../core/tuning.ts';

export const GROUPS: { id: string; name: string; about: string; has: Group[] }[] = [
  { id: 'weapons', name: 'Weapons', about: 'They fire forward, or to the side if you give them a notch.', has: ['weapons'] },
  { id: 'power', name: 'Energy', about: 'Everything runs on energy. Reactors make it, tanks keep it.', has: ['power', 'storage'] },
  { id: 'engines', name: 'Engines', about: 'Tall ones push, wide ones turn, big square ones do both.', has: ['engines'] },
  { id: 'protection', name: 'Protection', about: 'Armour takes hits. Shields take them first, and generators repair them.', has: ['armour', 'shield'] },
  { id: 'boosters', name: 'Boosters', about: 'They make every weapon on the ship better.', has: ['boosters'] },
];

const num = (v: number) => (Math.abs(v) >= 20 ? String(Math.round(v)) : String(Math.round(v * 10) / 10));
/** What this one block brings, such as "36 energy". */
export function blockFacts(b: Block): string[] {
  const s = blockStats(b), p = partInfo(partOf(b)), out: string[] = [], say = (v: number, f: (n: string) => string) => { if (v) out.push(f(num(v))); };
  const w = p.weapon?.spec;
  if (w) {
    if (w.kind === 'field') out.push(`${num(w.damage)} damage a second`, `Reaches ${num(w.radius)}`, `${num(w.cost)} energy a second`);
    else {
      const each = (w.kind === 'shell' && w.pellets) || (w.kind === 'rocket' && w.volley) || 1, hits = w.damage || (w.kind !== 'beam' && w.cloud?.damage) || 0;
      if (w.kind !== 'beam' && w.cloud) out.push(`${num(w.cloud.damage)} damage a second in the cloud`); else out.push(each > 1 ? `${each} × ${num(hits)} damage` : `${num(hits)} damage`);
      out.push(w.kind === 'beam' && w.steady ? 'Steady beam' : w.rate < 1 ? `A shot every ${num(1 / w.rate)} s` : `${num(w.rate)} ${w.rate === 1 ? 'shot' : 'shots'} a second`, `Reaches ${num(w.range)}`);
      out.push(w.kind === 'beam' && w.steady ? `${num(w.cost * w.rate)} energy a second` : `${num(w.cost * (w.kind === 'rocket' ? each : 1))} energy a shot`);
    }
    return out;
  }
  say(s.recharge, (n) => `Makes ${n} energy a second`);
  say(s.energy, (n) => `Stores ${n} energy`);
  say(s.armour * TUNING.armour, (n) => `${n} armour`);
  say(s.shield, (n) => `${n} shield`);
  say(s.shieldGrowth, (n) => `Repairs ${n} shield a second`);
  say(s.power, (n) => `${n} push`);
  say(s.turn, (n) => `${n} turning`);
  say(s.rateBoost * 100, (n) => `${n}% faster fire`);
  say(s.damageBoost * 100, (n) => `${n}% more damage`);
  say(s.rangeBoost * 100, (n) => `${n}% more reach`);
  say(s.costBoost * 100, (n) => `Shots cost ${n}% more`);
  say(s.drain, (n) => `Uses ${n} energy a second`);
  return out;
}

export const familyNote = (id: PartId, known: ReadonlySet<string>): string | null => { const f = partInfo(id).family; return f && !known.has(f) ? `${FAMILIES[f].name} only work in the campaign once you have learned them. They work in quick battles right away.` : null; };

export type Row = { name: string; now: string; /** Compared with before; empty when nothing changed. */ change: string; good?: boolean };
const secs = (v: number) => (Number.isFinite(v) ? `${v < 10 ? v.toFixed(1) : Math.round(v)} s` : 'never');
/** The numbers worth watching while building. */
export function compare(was: ShipDesign, is: ShipDesign): Row[] {
  const a = shipStats(was), b = shipStats(is);
  const row = (name: string, f: (s: ShipStats) => number, show: (v: number) => string, lessIsBetter = false): Row => {
    const p = f(a), n = f(b), same = show(p) === show(n), up = n > p, by = Number.isFinite(p) && Number.isFinite(n) ? show(Math.abs(n - p)) : show(p);
    return { name, now: show(n), change: same ? '' : Number.isFinite(p) && Number.isFinite(n) ? `${up ? '+' : '−'}${by}` : `was ${by}`, ...(!same && { good: up !== lessIsBetter }) };
  };
  const whole = (v: number) => String(Math.round(v)), one = (v: number) => v.toFixed(1), was2 = cost(was), is2 = cost(is);
  const p = Math.round(firepower(was)), n = Math.round(firepower(is)), fire: Row = { name: 'Firepower', now: String(n), change: p === n ? '' : `${n > p ? '+' : '−'}${Math.abs(n - p)}`, ...(p !== n && { good: n > p }) };
  return [
    { name: 'Fleet cost', now: String(is2), change: was2 === is2 ? '' : `${is2 > was2 ? '+' : '−'}${Math.abs(is2 - was2)}`, ...(was2 !== is2 && { good: is2 < was2 }) },
    // Together with armour and shields this makes the price.
    fire,
    row('Armour', (s) => s.armour, whole),
    ...(a.shield || b.shield ? [row('Shield', (s) => s.shield, whole)] : []),
    row('Speed', (s) => s.topSpeed, one),
    row('Turning', (s) => (s.topTurn * 180) / Math.PI, (v) => `${Math.round(v)}°`),
    row('Energy', (s) => s.energy, whole),
    row('Fires for', (s) => s.fireSeconds, secs),
    row('Refills in', (s) => s.refillSeconds, secs, true),
  ];
}
