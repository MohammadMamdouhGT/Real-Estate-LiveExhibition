import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createCrowd, guests, gateBusy } from '../src/crowd.js';
import { assignCatalogue, routes } from '../src/sites.js';

function setup(slots, seed = 6) {
  assignCatalogue({
    slots: Array.from({ length: 38 }, (_, i) => (slots(i) ? { name: 'Test', projects: [] } : null)),
  });
  return createCrowd(guests, () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
}

test('independent walkers use all twelve visitor models and the supplied clips', () => {
  const { people } = setup(() => true);
  for (const hall of [1, 2]) {
    const walkers = people.filter((p) => p.walk && p.hall === hall);
    assert.equal(walkers.length, 35);
    assert.equal(new Set(walkers.map((p) => p.speed)).size, 35);
    for (let style = 0; style < 12; style++) {
      assert.equal(walkers.filter((p) => p.style === style).length, style === (hall === 1 ? 5 : 7) ? 2 : 3);
    }
  }
  for (const file of [
    ...Array.from({ length: 8 }, (_, i) => 'guests/' + i),
    'guests/staff-male',
    'guests/staff-female',
    'players/adam',
    'players/gentleman',
  ]) {
    const buf = fs.readFileSync(new URL('../assets/' + file + '.glb', import.meta.url));
    const gltf = JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));
    assert(
      gltf.animations.some((a) => a.name === 'Walking'),
      file,
    );
    if (file.includes('staff-'))
      assert(
        gltf.animations.some((a) => a.name === 'Stand_and_Chat'),
        file,
      );
    assert(gltf.images[0].bufferView != null, file);
  }
});

test('booth staff follow occupancy and the two forum staff stay on duty', () => {
  for (const active of [() => true, (i) => [1, 2, 20].includes(i), () => false]) {
    const { people } = setup(active);
    const staff = people.filter((p) => p.staff);
    assert.equal(staff.length, 2 + Array.from({ length: 38 }, (_, i) => i).filter(active).length);
    for (const p of staff) {
      const s = p.staff;
      assert(!s.empty || s.n === 20);
      assert.equal(p.style, s.n === 20 ? (s.hall === 1 ? 9 : 8) : s.i % 2 ? 9 : 8);
      assert(Math.abs(p.x - s.rect.x) < s.rect.w / 2 && Math.abs(p.z - s.rect.z) < s.rect.d / 2);
      assert(p.chat && p.y > 0);
    }
  }
});

test('Gate 1 arrivals avoid the viewer, join the aisles and keep moving in both halls', () => {
  const crowd = setup(() => true, 47);
  const visitors = crowd.people.filter((p) => p.walk);
  assert.equal(visitors.filter((p) => p.arriving).length, 12);
  const viewer = { x: 0, z: 12 };
  const distances = visitors.map(() => 0);
  let busy = false;
  for (let i = 0; i < 600; i++) {
    crowd.advance(0.1, viewer);
    busy ||= gateBusy();
    visitors.forEach((p, index) => {
      distances[index] += p.travel;
      assert(p.travel <= p.speed * 0.1 + 0.00001);
      assert(routes.canEnter(p.x, p.z));
      assert((p.x - viewer.x) ** 2 + (p.z - viewer.z) ** 2 >= 0.82 ** 2);
      for (let j = 0; j < index; j++) {
        const q = visitors[j];
        assert((p.x - q.x) ** 2 + (p.z - q.z) ** 2 >= 0.72 ** 2);
      }
    });
  }
  assert(busy && !gateBusy());
  assert(visitors.every((p) => !p.arriving && p.goal && p.previous));
  assert(Math.min(...distances) > 45);
});
