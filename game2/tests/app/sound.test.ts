import test from 'node:test';
import assert from 'node:assert/strict';
import { Pilot } from '../../src/core/battle/pilot.ts';
import { STEP, type BattleEvent, type BattleState } from '../../src/core/battle/types.ts';
import { createBattle } from '../../src/core/battle/world.ts';
import { ENEMIES, READY_SHIPS } from '../../src/core/content/index.ts';
import { heard, hums } from '../../src/sound/heard.ts';
import { RECIPES } from '../../src/sound/recipes.ts';

const entrant = (design: (typeof READY_SHIPS)[number]['design']) => ({ design, metal: 'plain' as const });
test('every weapon in the game can be heard, and a whole fight has sane loudness', () => {
  const mute = new Set<string>();
  for (const { design } of [...READY_SHIPS, ...Object.values(ENEMIES)]) {
    const s = createBattle({ teams: [[entrant(design)], [entrant(READY_SHIPS[0].design)]], goal: { kind: 'lastStanding' }, seed: 3 });
    s.ships[0].stats.mounts.forEach((m, mount) => {
      const at = { x: 1, y: 1 }, e: BattleEvent = m.spec.kind === 'beam' ? { kind: 'beam', ship: 0, mount, from: at, to: at, target: null, hit: false } : { kind: 'fired', ship: 0, mount, ...at, heading: 0 };
      s.ships[0].bubble[mount] = m.spec.kind === 'field' ? 1 : 0;
      const fake = { ...s, time: 1, page: s.page, ships: s.ships, events: m.spec.kind === 'field' ? [] : [e] } as BattleState;
      if (!heard(fake, 0).length && !Object.values(hums(fake, 0, new Map())).some((x) => x.loud > 0)) mute.add(`${design.name} ${m.spec.kind}`);
    });
  }
  assert.deepEqual([...mute], []);
});
test('a fight ends with an explosion, and the own ship is louder than others', () => {
  const s = createBattle({ teams: [[entrant(READY_SHIPS[0].design)], [entrant(ENEMIES.nib.design)]], goal: { kind: 'lastStanding' }, seed: 5 }), pilots = s.ships.map((x) => new Pilot(s, x.index)), ids = new Set<string>(), lately = new Map();
  while (s.winner === null && s.time < 120) {
    for (const x of s.ships) if (x.alive) x.controls = pilots[x.index].think(STEP);
    s.step(STEP);
    for (const n of heard(s, 0)) { ids.add(n.id); assert.ok(n.loud > 0 && n.loud <= 1 && Math.abs(n.pan) <= 1 && n.size > 0, JSON.stringify(n)); assert.ok(RECIPES[n.id].parts(n.size).every((p) => p.from > 0 && p.seconds > 0 && p.seconds < 3)); }
    for (const v of Object.values(hums(s, 0, lately))) assert.ok(v.loud >= 0 && v.loud <= 1);
  }
  assert.ok(ids.has('destroyed') && ids.has('cannon') && ids.has('hit'), [...ids].join());
  const shot = (ship: number) => heard({ ...s, page: s.page, ships: s.ships, events: [{ kind: 'fired', ship, mount: 0, x: 1, y: 1, heading: 0 }] } as BattleState, 0)[0].loud;
  assert.ok(shot(0) > shot(1));
});
