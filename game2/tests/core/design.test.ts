import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { cellsOf, DesignError, LIMITS, parseDesign, SYMBOLS } from '../../src/core/ship/design.ts';
import { blockStats, partInfo, partOf, PARTS, type Part } from '../../src/core/ship/parts.ts';
import { shipStats } from '../../src/core/ship/stats.ts';
import { CLASSIC_SHIPS, READY_SHIPS } from '../../src/core/content/index.ts';
import { B, craft } from './helpers.ts';

const read = (path: string | URL) => JSON.parse(readFileSync(path, 'utf8'));
const good = () => structuredClone(craft(B('cannon', 0, 0, 1, 2))) as unknown as Record<string, any>;

test('a good design comes through unchanged, and twice changes nothing', () => {
  assert.deepEqual(parseDesign(good()), good());
  for (const s of [...READY_SHIPS, ...CLASSIC_SHIPS]) assert.deepEqual(parseDesign(JSON.parse(JSON.stringify(s.design))), s.design);
});

const BAD: Record<string, (d: Record<string, any>) => unknown> = {
  nothing: () => null, undefined: () => undefined, 'a list': () => [], text: () => 'ship', 'an empty object': () => ({}),
  'a newer version': (d) => ({ ...d, version: 99 }), 'an odd version': (d) => ({ ...d, version: '1' }),
  'no blocks': (d) => ({ ...d, blocks: [] }), 'blocks that are no list': (d) => ({ ...d, blocks: { length: 1 } }), 'an empty block': (d) => ({ ...d, blocks: [null] }),
  'an unknown symbol': (d) => ({ ...d, blocks: [{ ...d.blocks[0], symbol: 'deathStar' }] }), 'a symbol from the prototype': (d) => ({ ...d, blocks: [{ ...d.blocks[0], symbol: 'constructor' }] }),
  'half squares': (d) => ({ ...d, blocks: [{ ...d.blocks[0], x: 0.5 }] }), 'an endless place': (d) => ({ ...d, blocks: [{ ...d.blocks[0], x: 1e400 }] }), 'a negative size': (d) => ({ ...d, blocks: [{ ...d.blocks[0], w: -1 }] }),
  'a huge block': (d) => ({ ...d, blocks: [{ ...d.blocks[0], w: LIMITS.block + 1 }] }), 'a size in words': (d) => ({ ...d, blocks: [{ ...d.blocks[0], w: '2' }] }),
  'overlapping blocks': (d) => ({ ...d, blocks: [d.blocks[0], d.blocks[0]] }), 'too many blocks': (d) => ({ ...d, blocks: Array(LIMITS.blocks + 1).fill(d.blocks[0]) }),
  'no hull': (d) => ({ ...d, hull: [] }), 'a line for a hull': (d) => ({ ...d, hull: [[[0, 0], [4, 4]]] }), 'a hull with holes in its data': (d) => ({ ...d, hull: [[[0, 0], [4, null], [4, 4]]] }),
  'a point far away': (d) => ({ ...d, hull: [[[0, 0], [1e9, 0], [4, 4]]] }), 'too many points': (d) => ({ ...d, hull: [Array(LIMITS.points + 1).fill([0, 0])] }), 'a speck': (d) => ({ ...d, hull: [[[0, 0], [0.1, 0], [0, 0.1]]] }),
};
for (const [name, spoil] of Object.entries(BAD)) test(`${name} is refused in words`, () => { assert.throws(() => parseDesign(spoil(good())), (e) => e instanceof DesignError && /^[A-Z].*\.$/.test(e.message)); });

test('extra and odd fields don’t get in', () => {
  const d = good(); d.evil = 1; d.blocks[0].evil = '<b>'; d.blocks[0].side = 'up'; d.name = `  a\n\n${'b'.repeat(100)}`;
  const p = parseDesign(d) as unknown as Record<string, any>;
  assert.ok(!('evil' in p) && !('evil' in p.blocks[0]) && !('side' in p.blocks[0])); assert.ok(p.name.length <= LIMITS.name && !p.name.includes('\n'));
  assert.equal(parseDesign({ ...good(), name: { toString: 'x' } }).name, 'My ship');
});

test('ships of the first demo still load', () => {
  const dir = new URL('./fixtures/', import.meta.url);
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) { const raw = read(new URL(f, dir)), d = parseDesign(raw); assert.equal(d.blocks.reduce((n, b) => n + b.w * b.h, 0), raw.blocks.reduce((n: number, b: any) => n + (b.type === 'antimatter' ? 5 : b.w * b.h), 0), f); assert.ok(shipStats(d).mass > 0); }
  // One was drawn half a square off the grid.
  assert.deepEqual(shipStats(parseDesign(read(new URL('demo-half-square.json', dir)))).mounts.length, shipStats(CLASSIC_SHIPS.find((s) => s.id === 'charger')!.design).mounts.length);
});
test('every ship of the old folder loads', (t) => {
  const dirs = ['../../../scanner/scans/', '../../../src/ships/'].map((p) => new URL(p, import.meta.url)).filter((d) => existsSync(d));
  if (!dirs.length) return t.skip('the old folder is not here');
  for (const dir of dirs) for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) assert.ok(shipStats(parseDesign(read(new URL(f, dir)))).armour > 0, f);
});

test('every symbol in every size and with every notch is a part that works', () => {
  for (const symbol of SYMBOLS) for (let w = 1; w <= 12; w++) for (let h = 1; h <= 12; h++) for (const side of [undefined, 'left', 'right'] as const) for (const weak of [undefined, true] as const) {
    const b = B(symbol, 0, 0, w, h, { ...(side && { side }), ...(weak && { weak }) }), part = partInfo(partOf(b)), s = blockStats(b);
    assert.ok(part, `${symbol} ${w}x${h}`); assert.ok(Object.values(s).every((v) => Number.isFinite(v) && v >= 0) && (symbol === 'empty' ? s.mass === 0 : s.mass > 0));
    assert.ok(cellsOf(b).length <= w * h);
  }
});
test('the sizes a part offers really are that part', () => {
  for (const [id, part] of Object.entries(PARTS as Record<string, Part>)) for (const [w, h] of part.sizes) assert.equal(partOf({ symbol: part.symbol, w, h, ...(part.weapon?.fan && { side: 'left' as const }), ...(part.enemyOnly && { weak: true as const }) }), id, `${id} ${w}x${h}`);
});
