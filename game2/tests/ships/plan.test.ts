import test from 'node:test';
import assert from 'node:assert/strict';
import { classNews, culprits } from '../../src/app/screens/editor/class.ts';
import { buildWords, howToEarn, hullToGo, nearestSheet } from '../../src/app/screens/editor/advice.ts';
import { lockOf } from '../../src/core/economy/yard.ts';
import { issuesOf } from '../../src/app/screens/editor/issues.ts';
import { CHEAT_SHEETS } from '../../src/core/ship/cheatsheets.ts';
import { CLASSES, classOf, classPoints, shipClass } from '../../src/core/ship/classes.ts';
import { ENEMIES } from '../../src/core/content/index.ts';
import { parseDesign, type Block, type ShipDesign } from '../../src/core/ship/design.ts';
import { levels } from '../../src/core/ship/modifiers.ts';

const B = (symbol: Block['symbol'], x: number, y: number, w = 1, h = 1, side?: Block['side']): Block => ({ symbol, x, y, w, h, ...(side && { side }) });
const ship = (...blocks: Block[]): ShipDesign => ({ version: 2, name: 'T', hull: [[[0, 0], [10, 0], [10, 12], [0, 12]]], blocks });
const scout = shipClass('scout'), early = { found: ['metal', 'crystal'], classes: ['scout'] } as const, all = { found: ['metal', 'crystal', 'isotopes', 'plasma', 'antimatter'], classes: CLASSES.map((c) => c.id) } as const;

test('the parts that keep a ship out of a class are found: too large ones first, else the last ones added', () => {
  const many = ship(...Array.from({ length: 10 }, (_, i) => B('armour', i, 0)));
  assert.equal(classPoints(many), 30); assert.deepEqual(culprits(many, scout), [many.blocks[9]]);
  const large = ship(B('armour', 0, 0, 2, 2), ...many.blocks.slice(2)); assert.deepEqual(culprits(large, scout), [large.blocks[0]]);
});
test('a class the player can’t build yet is said, with the way there; in quick battles nothing is locked', () => {
  const d = ship(B('cannon', 5, 5, 1, 2), B('armour', 0, 0, 2, 2)), [first] = issuesOf(d, { unlocked: early, mods: {} }).filter((i) => i.level === 'locked');
  assert.match(first.text, /^This is a frigate\. Win .* to build frigates\.$/); assert.deepEqual(first.blocks, [d.blocks[1]]);
  assert.ok(!issuesOf(d, { unlocked: all, mods: {} }).some((i) => i.level === 'locked')); assert.ok(!issuesOf(d, { unlocked: null, mods: {} }).some((i) => i.level === 'locked'));
  const giant = ship(B('armour', 0, 0, 10, 10)); assert.equal(classOf(giant), null);
  assert.ok(issuesOf(giant, { unlocked: all, mods: {} }).some((i) => /too big for every class/.test(i.text))); assert.ok(!issuesOf(giant, { unlocked: null, mods: {} }).some((i) => i.level === 'locked'));
});
test('missing materials and open modifiers are told, errors come first', () => {
  const d = ship(B('area', 0, 0, 2, 2), B('tank', 20, 20)), list = issuesOf(d, { unlocked: { ...all, found: early.found }, mods: {} });
  assert.equal(list[0].level, 'error'); assert.match(list.find((i) => i.level === 'locked')!.text, /plasma, which you haven’t found yet/);
  assert.equal(list.at(-1)!.tab, 'mods'); assert.ok(!issuesOf(d, { unlocked: null, mods: { id: 'engine' } }).some((i) => i.tab));
});
test('a part in the list says what it is waiting for', () => {
  assert.equal(lockOf(B('area', 0, 0, 2, 2), { ...all, found: early.found }), 'Find plasma first');
  assert.equal(lockOf(B('engine', 0, 0, 2, 2), early), 'Needs a frigate'); assert.equal(lockOf(B('engine', 0, 0, 4, 4), all), 'Too big for any class');
  assert.equal(lockOf(B('engine', 0, 0), early), null); assert.equal(lockOf(B('engine', 0, 0, 3, 3), null), null);
});
test('the button says what building costs or brings back', () => {
  assert.equal(buildWords('3 metal, 1 crystal', '', 1), 'Build for 3 metal, 1 crystal'); assert.equal(buildWords('', '', 1), 'Build, costs nothing');
  assert.equal(buildWords('', '4 metal', 1), 'Build, 4 metal back'); assert.equal(buildWords('6 metal', '', 2), 'Rebuild all 2 for 6 metal');
});
test('a change of class is said once, in both directions', () => {
  const small = ship(B('tank', 0, 0)), big = ship(B('tank', 0, 0, 2, 2)), giant = ship(B('armour', 0, 0, 10, 10));
  assert.equal(classNews(small, small), null); assert.equal(classNews(small, big), 'It is a frigate now. It takes 3 places in a fleet.');
  assert.equal(classNews(big, small), 'It is a scout now. It takes 1 place in a fleet.'); assert.match(classNews(big, giant)!, /too big for every class/);
});
test('the missing squares of unused hull are enough for the next level', () => {
  const d = ship(B('tank', 0, 0, 10, 10)), go = hullToGo(d)!, wider: ShipDesign = { ...d, hull: [[[0, 0], [10, 0], [10, 12 + go / 10], [0, 12 + go / 10]]] };
  assert.equal(levels(d).space, 0); assert.equal(levels(wider).space, 1); assert.match(howToEarn(d, 'space'), new RegExp(`${go} more squares for level 1`));
  assert.equal(hullToGo(ship(B('tank', 0, 0))), null); assert.match(howToEarn(ship(B('tank', 0, 0)), 'space'), /as far as it goes/);
  assert.match(howToEarn(ship(B('tank', 0, 0)), 'mixed'), /Scouts/); assert.doesNotMatch(howToEarn(d, 'mixed'), /Scouts/);
});
test('the way to earn a modifier says what is missing, and doing it earns the level', () => {
  const four = (gap: number) => ship(B('cannon', 0, 0, 1, 2), B('cannon', 1 + gap, 0, 1, 2), B('engine', 0, 2 + gap), B('engine', 1 + gap, 2 + gap));
  assert.match(howToEarn(four(0), 'apart'), /1 free square between them for level 1/); assert.match(howToEarn(four(1), 'apart'), /2 free squares between them for level 2/); assert.equal(levels(four(1)).apart, 1); assert.match(howToEarn(four(3), 'apart'), /as far as it goes/);
  assert.match(howToEarn(ship(B('cannon', 0, 0, 1, 2), B('engine', 0, 9)), 'apart'), /4 of them or more/);
  // Two tanks that move outwards on a bar, with reactors in the middle.
  const bar = (n: number): ShipDesign => parseDesign({ version: 2, name: 'Bar', hull: [[[-n - 2, 0], [n + 2, 0], [n + 2, 2], [-n - 2, 2]]], blocks: [B('reactor', -1, 0, 2, 2), B('tank', n, 0, 2, 2), B('tank', -n - 2, 0, 2, 2)] }), from = Number(/from (\d+) squares away, along the hull\. The next ones are at/.exec(howToEarn(bar(2), 'arms'))![1]);
  assert.equal(levels(bar(from - 2)).arms, 0); assert.equal(levels(bar(from)).arms, 1); assert.match(howToEarn(bar(from), 'arms'), /2 arms so far, 3 for level 2/);
  assert.match(howToEarn(ship(B('tank', 0, 0)), 'arms'), /at least one reactor/); assert.match(howToEarn(ENEMIES.fountainPen.design, 'arms'), /as far as it goes/);
});
test('the first cheat sheet on show is the one the ship comes closest to', () => {
  for (const c of CLASSES) for (const s of CHEAT_SHEETS[c.id]) {
    const at = (symbol: Block['symbol'], n: number, y: number) => Array.from({ length: n }, (_, i) => B(symbol, i % 40, y + Math.floor(i / 40)));
    const d = ship(...at('laser', s.fields.weapon, 0), ...at('engine', s.fields.engine, 5), ...at('tank', s.fields.energy, 10), ...at('armour', s.fields.defence, 15));
    assert.equal(nearestSheet(d, c.id).id, s.id);
  }
});
