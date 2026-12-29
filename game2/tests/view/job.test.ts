import test from 'node:test';
import assert from 'node:assert/strict';
import { READY_SHIPS } from '../../src/core/content/index.ts';
import { doJob, planOf } from '../../src/view/hull/job.ts';
import { lookOf } from '../../src/view/hull/looks.ts';
import { onPaper } from '../../src/view/hull/plan.ts';

test('a job survives the way to the background and back, and says where the ship is', () => {
  const { design } = READY_SHIPS[0], job = { design, look: lookOf(design), scale: 14, paper: true }, here = doJob(job), there = structuredClone(doJob(structuredClone(job)));
  assert.deepEqual(there, here);
  assert.deepEqual(here.paper, onPaper(planOf(design)));
  const [x0, y0, x1, y1] = here.box, seen = (x: number, y: number) => here.data[(y * here.W + x) * 4 + 3] > 40;
  let on = 0;
  for (let y = 0; y < here.H; y++) for (let x = 0; x < here.W; x++) if (seen(x, y)) { on++; assert.ok(x >= x0 && x < x1 && y >= y0 && y < y1); }
  assert.ok(on > 1000);
});
