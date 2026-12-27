import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSIC_SHIPS, ENEMIES, READY_SHIPS, type EnemyId } from '../../src/core/content/index.ts';
import { LEVELS, MOD_IDS, modOf } from '../../src/core/ship/modifiers.ts';
import { MISSIONS, START } from '../../src/core/campaign/missions.ts';
import { buildPrice, covers, MATERIALS, stock } from '../../src/core/economy/materials.ts';
import { emptyFields, whyNotBuild } from '../../src/core/economy/yard.ts';
import { CLASSES, classFit, classOf, classPoints } from '../../src/core/ship/classes.ts';
import { isEmpty, type ShipDesign } from '../../src/core/ship/design.ts';
import { partInfo, partOf } from '../../src/core/ship/parts.ts';
import { problems } from '../../src/core/ship/problems.ts';
import { shipStats } from '../../src/core/ship/stats.ts';
import { emptyGroups, FILLS, finished } from '../../tools/fills.ts';
import { battle, fight } from './helpers.ts';

const enemies = Object.entries(ENEMIES).map(([id, e]) => ({ id, design: e.design }));
for (const { id, design: d } of [...READY_SHIPS, ...CLASSIC_SHIPS, ...enemies]) test(`${id} is a proper ship`, () => {
  assert.deepEqual(problems(d).map((p) => p.text), []);
  const s = shipStats(d); assert.ok(s.recharge > 0 && s.topSpeed > 2 && s.fireCost > 0 && s.fireSeconds > 1.2);
  // The same on both sides of the middle, blocks and outline alike.
  const xs = d.hull.flat().map((p) => p[0]), sum = Math.min(...xs) + Math.max(...xs), flip = { left: 'right', right: 'left' } as const;
  const key = (b: ShipDesign['blocks'][number], mirror: boolean) => [b.symbol, mirror ? sum - b.x - b.w : b.x, b.y, b.w, b.h, b.side && (mirror ? flip[b.side] : b.side)].join(), mine = new Set(d.blocks.map((b) => key(b, false)));
  for (const b of d.blocks) assert.ok(mine.has(key(b, true)), `${key(b, false)} has no twin`);
});

const CLASS_OF: Record<EnemyId, string> = { dot: 'scout', spark: 'scout', speck: 'scout', nib: 'scout', pencil: 'scout', compass: 'frigate', divider: 'frigate', setSquare: 'frigate', stencil: 'frigate', bracket: 'frigate', protractor: 'cruiser', trammel: 'cruiser', longRuler: 'cruiser', tSquare: 'cruiser', paperPlane: 'scout', easel: 'scout', stapler: 'frigate', pantograph: 'frigate', fountainPen: 'cruiser', inkblot: 'cruiser' };
test('there is an enemy for every modifier, with a shape that earns all its levels', () => {
  const seen = new Set<string>();
  for (const [id, { design, mods }] of Object.entries(ENEMIES)) if (mods) { assert.equal(modOf(design, mods)?.level, LEVELS.most, id); seen.add(mods.id!); }
  assert.deepEqual([...seen].sort(), [...MOD_IDS].sort());
  for (const m of MISSIONS) for (const id of m.enemies) seen.delete(ENEMIES[id].mods?.id ?? '');
  assert.equal(seen.size, 0, 'each waits in a mission');
});
const originalSizes = (d: ShipDesign, name: string) => { for (const b of d.blocks) { const p = partInfo(partOf(b)); if (p.weapon) assert.ok(p.sizes.some(([w, h]) => w === b.w && h === b.h), `${name}: ${p.name} ${b.w}x${b.h}`); } };
test('enemies fit their class and use the weapons of their faction', () => {
  const guard = new Set(['cannon', 'shotgun', 'rocket', 'missile', 'torpedo']), order = new Set(['area', 'laser', 'missile']);
  for (const [id, { design, faction }] of Object.entries(ENEMIES)) {
    assert.equal(classOf(design)?.id, CLASS_OF[id as EnemyId], id); originalSizes(design, id);
    const hull = design.hull[0], drawn = new Set(design.blocks.filter((b) => partInfo(partOf(b)).weapon).map((b) => b.symbol));
    for (const s of drawn) assert.ok((faction === 'guard' ? guard : order).has(s), `${id} has a ${s}`);
    assert.ok(hull.length <= 50, `${id} has ${hull.length} points`);
    if (faction === 'guard') assert.ok(!design.blocks.some((b) => b.symbol === 'energyShield')); else assert.ok(!design.blocks.some((b) => b.symbol === 'armour'));
  }
});
test('no two ships look alike', () => {
  const seen = new Map<string, string>();
  for (const { id, design } of [...READY_SHIPS, ...enemies]) { const k = JSON.stringify(design.hull); assert.ok(!seen.has(k), `${id} and ${seen.get(k)}`); seen.set(k, id); }
});

test('there are three ready-made plans for every class, with words that fit', () => {
  for (const c of CLASSES) assert.equal(READY_SHIPS.filter((s) => classOf(s.design)?.id === c.id).length, 3, c.id);
  for (const s of READY_SHIPS) {
    assert.equal(s.design.name.toLowerCase(), s.id); assert.ok(s.role && s.role.split(' ').length <= 6 && s.tip.endsWith('.'));
    assert.doesNotMatch(s.role + s.tip, /[!—–]| - /); originalSizes(s.design, s.id);
  }
});
test('every plan has a few empty fields, and points left to fill them', () => {
  for (const { id, design: d } of READY_SHIPS) {
    const c = classOf(d)!, left = c.points - classPoints(d);
    assert.ok(emptyGroups(d).length >= 1 && d.blocks.filter(isEmpty).length <= 3, `${id} has ${d.blocks.filter(isEmpty).length} empty fields`);
    // One point a field is the least they cost.
    assert.ok(left >= emptyFields(d), `${id}: ${left} points for ${emptyFields(d)} squares`);
    assert.ok(FILLS[id].length >= 2);
    for (const f of finished(id)) { assert.ok(classFit(f, c).fits, `${id} finished: ${classPoints(f)} points`); assert.ok(!f.blocks.some(isEmpty)); assert.deepEqual(problems(f), [], id); }
  }
});
test('a finished plan is better than the plan', () => {
  for (const { id, design } of READY_SHIPS) { let won = 0; for (let seed = 1; seed <= 10; seed++) if (fight(battle([finished(id)[0]], [design], seed)).winner === 0) won++; assert.ok(won >= 6, `${id}: ${won} of 10`); }
});
test('the start is enough for two scouts of plain metal, and larger plans need nothing rare', () => {
  const bank = stock(START.bank), scouts = READY_SHIPS.filter((s) => classOf(s.design)?.id === 'scout'), plain = scouts.filter((s) => MATERIALS.every((m) => m === 'metal' || !buildPrice(s.design)[m]));
  assert.ok(plain.length >= 2);
  for (const s of plain) { assert.equal(whyNotBuild(s.design, { found: ['metal'], classes: ['scout'] }), null); assert.ok(covers(bank, buildPrice(s.design))); }
  assert.ok(plain.some((s) => buildPrice(s.design).metal * 2 <= bank.metal));
  const rare = READY_SHIPS.filter((s) => { const p = buildPrice(s.design); return p.plasma || p.antimatter; });
  assert.ok(rare.length <= 1, rare.map((s) => s.id).join());
});
