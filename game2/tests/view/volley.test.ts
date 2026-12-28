import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, READY_SHIPS } from '../../src/core/content/index.ts';
import { shipStats } from '../../src/core/ship/stats.ts';
import { Volley } from '../../src/view/hull/volley.ts';

test('every weapon of every ship fires at its own rate while held, and stops after', () => {
  for (const { design } of [...READY_SHIPS, ...Object.values(ENEMIES)]) {
    const stats = shipStats(design), v = new Volley(), ships = new Map([['a', { stats, x: 0, y: 0, angle: 0, zoom: 20 }]]), count = stats.mounts.map(() => 0);
    for (let i = 0; i < 240; i++) for (const f of v.step(1 / 60, ships, new Set(['a']))) count[f.mount]++;
    stats.mounts.forEach((m, i) => (m.spec.kind === 'field' ? assert.equal(count[i], 0) : assert.ok(count[i] >= 1 && count[i] <= 4 * m.spec.rate + 1, `${design.name} ${m.part} ${count[i]}`)));
    assert.equal(v.step(1 / 60, ships, new Set()).length, 0);
  }
});
