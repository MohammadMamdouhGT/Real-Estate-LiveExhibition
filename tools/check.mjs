// Run with node tools/check.mjs. No browser, server or Unity installation required.
import assert from 'node:assert/strict';
import { normalize } from '../server/catalogue.mjs';
import { assignCatalogue, buildings, rects, routes, sites } from '../src/sites.js';

const companies = Array.from({ length: 38 }, (_, i) => ({ id: 100 - i, name: 'Exhibitor ' + i }));
assignCatalogue(normalize({ isSuccess: true, data: { companies } }, assert.fail));

assert.equal(sites.length, 38);
assert.equal(new Set(sites.map((s) => s.number)).size, 38);
assert.equal(new Set(sites.map((s) => s.name)).size, 38);
assert.equal(new Set(sites.map((s) => s.design)).size, 14);
for (const s of sites) {
  assert.equal(s.hall, s.i < 19 ? 1 : 2);
  assert.equal(s.name, companies[s.i].name);
}
for (const hall of [1, 2]) {
  assert.equal(sites.filter((s) => s.hall === hall).length, 19);
  assert.equal(buildings.filter((s) => s.hall === hall && s.n === 20).length, 1);
}
const labels = new Map();
for (const s of buildings) {
  labels.set(s.rect, s.n === 20 ? 'forum ' + s.hall : 'booth ' + s.number);
  if (s.n !== 20) {
    assert(!routes.canEnter(s.kiosk.x, s.kiosk.z), 'kiosk should sit inside deck ' + s.number);
  }
}
assert.equal(rects.length, labels.size);
for (const [i, r] of rects.entries()) {
  assert(labels.has(r) && r.w > 0 && r.d > 0);
  assert(!routes.canEnter(r.x, r.z), labels.get(r) + ' has no collision');
  for (const t of rects.slice(i + 1)) {
    const overlapX = (r.w + t.w) / 2 - Math.abs(r.x - t.x);
    const overlapZ = (r.d + t.d) / 2 - Math.abs(r.z - t.z);
    assert(Math.min(overlapX, overlapZ) < 1e-6, labels.get(r) + ' overlaps ' + labels.get(t));
  }
}
console.log('38 booths, 38 kiosks, two forums. No footprint overlaps.');

// Clip sightlines at eye level against neighboring footprints. Each booth's
// own counter is intentionally in frame so it is excluded from this check.
function crosses(a, b, r) {
  let near = 0,
    far = 1;
  for (const [axis, span] of [
    ['x', r.w],
    ['z', r.d],
  ]) {
    const step = b[axis] - a[axis],
      offset = r[axis] - a[axis];
    if (Math.abs(step) < 1e-10) {
      if (Math.abs(offset) > span / 2) return false;
    } else {
      const mid = offset / step,
        half = span / (2 * Math.abs(step));
      near = Math.max(near, mid - half);
      far = Math.min(far, mid + half);
      if (near >= far) return false;
    }
  }
  return true;
}
const obstructions = [];
for (const s of sites) {
  const v = s.view;
  assert([v.x, v.z, v.y, v.pitch, v.yaw].every(Number.isFinite));
  assert(routes.canEnter(v.x, v.z), 'Unwalkable view ' + s.number);
  assert((v.x - s.x) * s.nx + (v.z - s.z) * s.nz > 0, 'Behind ' + s.number);
  assert.equal(routes.path(v, s.front(0.56)).length, 2, 'Blocked approach ' + s.number);
  const neighbors = rects.filter((r) => r !== s.rect && r !== s.kiosk);
  const blockers = new Set();
  let count = 0;
  for (let i = -50; i <= 50; i++) {
    const target = s.front(0, (s.width * i) / 100);
    const hits = neighbors.filter((r) => crosses(v, target, r));
    if (hits.length) count++;
    for (const r of hits) blockers.add(labels.get(r));
  }
  if (count)
    obstructions.push(s.number + ' blocked on ' + count + '/101 rays by ' + [...blockers].join(', '));
}
if (obstructions.length) {
  console.error(obstructions.join('\n'));
  process.exitCode = 1;
} else console.log('All 38 views clear across the entire facade.');

for (const z of [12, -72, -156]) {
  assert(routes.canEnter(0, z));
  for (const x of [-2.51, 2.51]) assert(!routes.canEnter(x, z));
}
for (const [x, z] of [
  [-7, -163],
  [7, -163],
  [22, -165],
  [2, 24],
  [0, 33],
  [0, -173],
  [56, -20],
]) {
  assert(!routes.canEnter(x, z));
  assert.deepEqual(routes.path({ x, z }, sites[0].view), []);
}
const points = sites.map((s) => ({ name: s.number, x: s.view.x, z: s.view.z }));
for (const [name, x, z] of [
  ['walkway', 0, 30],
  ['entrance', 0, 12],
  ['hall link', 0, -72],
  ['rear door', 0, -156],
  ['terrace', 0, -168],
  ['west terrace', -17, -169],
  ['east terrace', 17, -169],
])
  points.push({ name, x, z });
let checked = 0;
const testedTurns = new Set();
const same = (a, b) => a.x === b.x && a.z === b.z;
for (const a of points)
  for (const b of points) {
    const id = a.name + ' to ' + b.name;
    const path = routes.path(a, b);
    assert(path.length && same(path[0], a) && same(path.at(-1), b), 'Missing route ' + id);
    if (a === b) {
      assert.equal(path.length, 1);
      continue;
    }
    for (let i = 1; i < path.length; i++) {
      const p = path[i - 1],
        q = path[i];
      const dx = q.x - p.x,
        dz = q.z - p.z;
      const steps = Math.ceil(Math.hypot(dx, dz) / 0.05);
      assert(steps > 0, 'Duplicate waypoint ' + id);
      if (i > 1) {
        const prev = path[i - 2],
          key = [prev.x, prev.z, q.x, q.z].join();
        if (!testedTurns.has(key)) {
          assert(routes.path(prev, q).length > 2, 'Redundant turn ' + id);
          testedTurns.add(key);
        }
      }
      for (let k = 0; k <= steps; k++) {
        assert(routes.canEnter(p.x + (dx * k) / steps, p.z + (dz * k) / steps), 'Collision ' + id);
      }
    }
    checked++;
  }
console.log(checked + ' directed routes verified at 5 cm intervals across both halls and outdoor areas.');
