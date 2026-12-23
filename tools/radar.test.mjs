import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawPlan } from '../src/directory.js';
import { project, routeLength } from '../src/radar.js';
import { sites } from '../src/sites.js';
import { path, rooms } from '../src/walk.js';

test('each map touch target lines up with its booth and the shared portal', () => {
  const portal = { x: 0, z: -72 };
  assert.deepEqual(project(portal, 1), { x: 300, y: 40 });
  assert.deepEqual(project(portal, 2), { x: 300, y: 460 });
  for (const s of sites) {
    const center = project(s.rect, s.hall);
    const entry = project(rooms[s.i].entry, s.hall);
    assert(Math.abs(center.x - entry.x) <= s.rect.w * 2.5);
    assert(Math.abs(center.y - entry.y) <= s.rect.d * 2.5);
    assert(center.x > 25 && center.x < 575 && center.y > 40 && center.y < 460);
    if (s.hall === 1) {
      const other = project(sites[s.i + 19].rect, 2);
      assert(Math.hypot(center.x - other.x, center.y - other.y) < 1e-8);
    }
  }
});

test('guided distance uses the walking route through the door between halls', () => {
  const a = rooms[0].entry, b = rooms[37].entry;
  const waypoints = path(a, b).slice(1);
  assert(waypoints.length > 1);
  assert(routeLength(a, waypoints) > Math.hypot(a.x - b.x, a.z - b.z));
  assert.equal(routeLength(b, []), 0);
  assert.equal(routeLength({x: 0, z: 0}, [{x: 3, z: 0}, {x: 3, z: 4}]), 7);
});

test('radar tracks heading, room numbers, exits, guide route and locale changes', () => {
  const labels = [], rotations = [], routes = [];
  const ctx = new Proxy({
    canvas: { parentElement: { setAttribute() {} } },
    fillText: (value) => labels.push(value),
    rotate: (yaw) => rotations.push(yaw),
    setLineDash: (style) => routes.push(style),
    createRadialGradient: () => ({ addColorStop() {} }),
  }, { get: (obj, key) => obj[key] ?? (() => {}) });
  const p = { x: 0, z: 22, yaw: 0 };
  drawPlan(ctx, p, [], -1);
  assert(labels.includes('01') && labels.includes('19') && !labels.includes('20'));
  assert(labels.includes('Gate 1 · Exit'));
  labels.length = 0;
  p.z = -80;
  p.yaw += Math.PI / 2;
  drawPlan(ctx, p, [rooms[37].entry], 37);
  assert(labels.includes('20') && labels.includes('38') && labels.includes('Terrace'));
  assert.equal(rotations.at(-1), Math.PI / 2);
  assert.equal(routes.length, 1);
  drawPlan(ctx, p, [rooms[37].entry], 37, (en, ar) => ar);
  assert(labels.includes('الشرفة'));
});
