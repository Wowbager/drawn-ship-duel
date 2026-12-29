import assert from 'node:assert/strict';
import test from 'node:test';
import { HangarTour, type TourSeen } from '../../src/app/ships/tour.ts';

const seen = (o: Partial<TourSeen> = {}): TourSeen => ({ picked: 0, build: 'can', ...o });
test('the look around the hangar goes on when the player does what it says', () => {
  const t = new HangarTour(seen()), id = () => t.step?.id ?? null;
  assert.equal(id(), 'list'); assert.equal(t.see(seen()), false); assert.ok(t.see(seen({ picked: 1 }))); assert.equal(id(), 'ship');
  t.next(); assert.equal(id(), 'bars'); t.next(); assert.equal(id(), 'build'); assert.equal(t.step!.next, null, 'only building goes on');
  t.see(seen({ picked: 1, build: 'cannot' })); assert.ok(t.step!.next, 'nobody is stuck with a ship they can’t pay for');
  t.see(seen({ picked: 1, build: 'built' })); assert.equal(id(), 'on');
});
test('whoever builds at once is done with the rest, and it goes on where it was', () => {
  const t = new HangarTour(seen()); t.see(seen({ build: 'built' })); assert.equal(t.step!.id, 'on');
  assert.equal(new HangarTour(seen(), 2).step!.id, 'bars'); assert.equal(new HangarTour(seen({ build: 'built' }), 3).step!.id, 'on'); assert.equal(new HangarTour(seen(), 9).step, null);
});
test('in a quick battle nothing is built', () => {
  const t = new HangarTour(seen({ build: null })); for (let i = 0; i < 3; i++) t.next();
  assert.equal(t.step!.id, 'on'); assert.equal(t.of, 4);
});
