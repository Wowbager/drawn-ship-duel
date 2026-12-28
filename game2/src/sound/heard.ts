/** What can be heard in the last step of a fight. Only works it out, so it can be tested without a loudspeaker. */
import type { BattleState, ShipState } from '../core/battle/types.ts';
import type { WeaponSpec } from '../core/ship/weapons.ts';
import type { SoundId } from './recipes.ts';

export type Heard = { id: SoundId; /** 0 to 1. */ loud: number; /** -1 left to 1 right. */ pan: number; size: number };
export type HumId = 'engine' | 'beam' | 'crackle' | 'bubble';
/** The player's own ship stands out from the rest. */
const OTHERS = 0.5, CLOSE = 0.9;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

const panOf = (s: BattleState, x: number) => clamp((x / s.page.w) * 2 - 1, -1, 1) * 0.7;
const from = (s: BattleState, ship: number | null, mine: number | null) => (mine === null ? 0.7 : ship === mine ? 1 : OTHERS) * (s.ships.length > 6 ? 0.8 : 1);

/** The sound of one shot. Null for weapons that hum instead. */
export function shotOf(spec: WeaponSpec): { id: SoundId; size: number } | null {
  switch (spec.kind) {
    case 'shell': return { id: spec.cloud ? 'web' : spec.pellets > 3 ? 'shotgun' : 'cannon', size: Math.sqrt(spec.damage / 3) };
    case 'rocket': return { id: Number.isFinite(spec.accel) ? 'rocket' : 'torpedo', size: Math.sqrt(spec.damage / 10) };
    case 'beam': return spec.steady || spec.jagged ? null : { id: 'laser', size: Math.sqrt(spec.damage / 2) };
    case 'field': return null;
  }
}

export function heard(s: BattleState, mine: number | null): Heard[] {
  const out: Heard[] = [];
  const add = (id: SoundId, x: number, loud: number, size = 1) => out.push({ id, loud, pan: panOf(s, x), size: clamp(size, 0.6, 2.2) });
  for (const e of s.events) switch (e.kind) {
    case 'fired': case 'beam': { const shot = shotOf(s.ships[e.ship].stats.mounts[e.mount].spec); if (shot) add(shot.id, e.kind === 'beam' ? e.from.x : e.x, from(s, e.ship, mine), shot.size); break; }
    case 'blast': add(e.body === 'energy' ? 'shockwave' : 'blast', e.x, 0.8, e.radius / 3); break;
    case 'opened': add('opened', e.x, 0.8); break;
    case 'impact': add('hit', e.x, e.ship === mine && mine !== null ? CLOSE : OTHERS); break;
    case 'shieldHit': add('shield', e.x, e.ship === mine && mine !== null ? CLOSE : OTHERS); break;
    // Grazing each other is no crash.
    case 'crash': if (e.speed > 2) add('crash', e.x, clamp(e.speed / 12, 0.25, 1), clamp(e.speed / 8, 0.7, 1.6)); break;
    case 'destroyed': { const d = s.ships[e.ship]; add('destroyed', d.x, 1, Math.sqrt(d.stats.armour / 60)); break; }
  }
  return out;
}

/** Sounds that go on: how loud each is now, and where. `lately` remembers when a beam was last seen, because they come in slices. */
export function hums(s: BattleState, mine: number | null, lately: Map<HumId, { until: number; loud: number; x: number }>): Record<HumId, { loud: number; pan: number }> {
  for (const e of s.events) {
    if (e.kind !== 'beam') continue;
    const spec = s.ships[e.ship].stats.mounts[e.mount].spec, id = spec.kind !== 'beam' ? null : spec.jagged ? 'crackle' : spec.steady ? 'beam' : null, loud = from(s, e.ship, mine), was = id && lately.get(id);
    if (id && (!was || was.until < s.time || loud >= was.loud)) lately.set(id, { until: s.time + 0.24, loud, x: e.from.x });
  }
  const now = (id: HumId) => { const l = lately.get(id); return l && l.until >= s.time ? { loud: l.loud, pan: panOf(s, l.x) } : { loud: 0, pan: 0 }; };
  const me: ShipState | null = mine === null ? null : s.ships[mine];
  let bubble = { loud: 0, pan: 0 };
  for (const ship of s.ships) if (ship.alive) { const loud = Math.max(0, ...ship.bubble) * from(s, ship.index, mine); if (loud > bubble.loud) bubble = { loud, pan: panOf(s, ship.x) }; }
  return { engine: me?.alive ? { loud: me.controls.thrust, pan: panOf(s, me.x) * 0.5 } : { loud: 0, pan: 0 }, beam: now('beam'), crackle: now('crackle'), bubble };
}
