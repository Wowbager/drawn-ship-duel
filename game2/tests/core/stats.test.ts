import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDesign } from '../../src/core/ship/design.ts';
import { shipStats, type ShipStats } from '../../src/core/ship/stats.ts';
import { CLASSIC_SHIPS } from '../../src/core/content/index.ts';
import { problems } from '../../src/core/ship/problems.ts';

const load = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
/** Differs on purpose: the demo had no base recharge, and its titan and small engines were slightly off the original game (docs/differences.md). */
const FIXED = new Set(['recharge', 'refillSeconds']), OTHER_ENGINES = new Set(['raider', 'charger', 'protractor', 'setSquare', 'longRuler']);
const ENGINE = new Set(['mass', 'inertia', 'radius', 'drain', 'accel', 'topSpeed', 'turnAccel', 'topTurn']);
/** Worked out by the first demo, whose balance was tuned over thousands of fights. Change them only on purpose. */
const demo = load('./demo-stats.json') as Record<string, { stats: Record<string, number>; mounts: number[][] }>;
/** The demo's enemies were redrawn for the campaign, so their old drawings are kept beside the tests. */
const CLASSIC = new Set(CLASSIC_SHIPS.map((s) => s.id));
const design = (id: string) => parseDesign(load(CLASSIC.has(id) ? `../../src/core/content/classic/${id}.json` : `./fixtures/demo/${id}.json`));

/** In the demo weapons turned to the side for nothing. Now that takes an aiming unit, so these ships had to change. */
const TURNED = new Set(['bulldog', 'charger', 'tSquare', 'longRuler']);
/** Strips such as 1x2 used to get part of the bonus for large blocks. Now the shorter side counts. */
const STRIPS: Record<string, Set<string>> = { compass: new Set(['armour']), pencil: new Set(['energy', 'fireSeconds', 'refillSeconds']) };
for (const id of Object.keys(demo).filter((k) => !TURNED.has(k))) {
  test(`${id} flies and fights exactly as in the demo`, () => {
    const s = shipStats(design(id)), near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-5 * Math.max(1, Math.abs(b)), `${what}: ${a}, not ${b}`);
    for (const [k, v] of Object.entries(demo[id].stats)) if (v !== null && !FIXED.has(k) && !STRIPS[id]?.has(k) && !(OTHER_ENGINES.has(id) && ENGINE.has(k))) near(s[k as keyof ShipStats] as number, v, k);
    const mine = s.mounts.map((m) => [m.block.x, m.block.y, m.x, m.y, m.angle, m.spec.damage, m.spec.cost, 'range' in m.spec ? m.spec.range : 0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    assert.equal(mine.length, demo[id].mounts.length);
    demo[id].mounts.forEach((m, i) => m.forEach((v, k) => OTHER_ENGINES.has(id) && (k === 2 || k === 3) ? undefined : near(mine[i][k], k < 2 ? Math.floor(v) : v,  `mount ${i}, number ${k}`)));
  });
  test(`${id} has nothing wrong with it`, () => assert.deepEqual(problems(design(id)).map((p) => p.text), []));
}
