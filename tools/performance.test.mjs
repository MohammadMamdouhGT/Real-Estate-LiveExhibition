import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import { drawingBuffer, frameBudget, renderScale } from '../src/quality.js';
import { createRoutes } from '../src/routes.js';
import { rooms, canEnter } from '../src/walk.js';
import { buildings } from '../src/sites.js';
import { drawPlan } from '../src/radar.js';
import { lighting } from '../src/lighting.js';

function simulate(budget, fps, seconds) {
  let changes = 0;
  for (let i = 0; i < seconds * fps; i++) if (budget.sample(1 / fps)) changes++;
  return changes;
}

test('adaptive resolution reacts to sustained pressure, recovers gradually and ignores pauses', () => {
  const b = frameBudget();
  assert.equal(simulate(b, 120, 10), 0);
  b.sample(0.2);
  assert.equal(simulate(b, 60, 3), 0);
  b.sample(20);
  assert.equal(simulate(b, 60, 3), 0);
  assert.equal(simulate(b, 18, 9), 3);
  assert.equal(b.level, 3);
  b.reset();
  assert.equal(simulate(b, 60, 4), 0);
  assert.equal(simulate(b, 60, 24), 3);
  assert.equal(b.level, 0);
  // A stable 30 Hz panel should not keep forcing lower and lower resolution.
  assert.equal(simulate(b, 30, 25), 2);
  assert.equal(b.level, 2);
  assert.equal(simulate(b, 30, 20), 0);
});

test('drawing buffer resizes once per change and never exceeds the selected budget', () => {
  const calls = [];
  const resize = drawingBuffer({ setDrawingBufferSize: (...args) => calls.push(args) });
  for (const [w, h] of [[390,844], [844,390], [2560,1440], [768,1024]]) {
    for (const compact of [true, false]) for (const economy of [true, false]) {
      const base = renderScale(w, h, 3, compact, economy);
      let prev = base;
      for (const level of [0,1,2,3]) {
        const scale = renderScale(w, h, 3, compact, economy, level);
        assert.ok(scale <= prev && scale > 0);
        assert.ok(w * h * scale * scale >= 299999);
        resize(w,h,scale);
        const count = calls.length;
        for (let i = 0; i < 20; i++) resize(w,h,scale);
        assert.equal(calls.length, count);
        assert.deepEqual(calls.at(-1), [w,h,scale]);
        prev = scale;
      }
    }
  }
});

test('the same post-processing shaders change workload without changing the camera or materials', () => {
  const camera = new T.PerspectiveCamera();
  const scene = new T.Scene();
  const shaders = new Set(), samples = [];
  const renderer = {
    extensions: { has: () => true },
    capabilities: { maxSamples: 4 },
    getContext: () => ({ getInternalformatParameter: () => [4, 2] }),
    getDrawingBufferSize: (size) => size.set(1600, 900),
    setRenderTarget() {},
    render(mesh) {
      if (mesh === scene) return;
      shaders.add(mesh.material);
      samples.push(mesh.material.uniforms.taps.value);
    },
  };
  const render = lighting(renderer, scene, camera);
  const proj = camera.projectionMatrix.clone();
  for (const level of [0,1,2,3,0]) render(level);
  assert.equal(shaders.size, 2);
  assert.deepEqual(samples, [12,12,9,9,7,7,5,5,12,12]);
  assert.ok(proj.equals(camera.projectionMatrix));
});

test('radar paints the booth labels only once when walking or turning', () => {
  let text = 0, draws = 0;
  const context = (canvas) => new Proxy({
    canvas, fillText() { text++; }, drawImage() { draws++; },
    createRadialGradient: () => ({ addColorStop() {} }),
  }, { get: (target, prop) => target[prop] ?? (() => {}) });
  const ctx = context({
    ownerDocument: { createElement: () => ({ getContext: () => context({}) }) },
    parentElement: { setAttribute() {} },
  });
  const p = { x: 0, z: 22, yaw: 0 }, route = [];
  drawPlan(ctx, p, route, -1);
  const labels = text;
  assert.ok(labels >= 20);
  for (let i = 1; i <= 60; i++) {
    p.yaw = i * 0.02;
    p.z -= 0.1;
    drawPlan(ctx, p, route, -1);
  }
  assert.equal(text, labels);
  assert.equal(draws, 61);
  drawPlan(ctx, p, route, -1);
  assert.equal(draws, 61);
  p.z = -83;
  drawPlan(ctx, p, route, -1);
  assert.equal(text, labels * 2);
  drawPlan(ctx, p, route, 26);
  assert.equal(text, labels * 3);
});

test('indexed collision probes preserve exact obstacle edges, halls, doors and terrace', () => {
  const rectangles = [
    ...buildings.filter((b) => b.n === 20).map((b) => b.rect),
    ...rooms.flatMap((r) => r.obstacles),
  ];
  const pad = 0.24;
  const obstacles = rectangles.map(({x,z,w,d}) => {
    const a = w * .5 + pad, b = d * .5 + pad;
    return [x-a,x+a,z-b,z+b];
  });
  const clearBuilding = createRoutes([],pad,true).canEnter;
  const check = (x,z) => {
    const expected = clearBuilding(x,z) && !obstacles.some(([l,r,b,f]) => x>=l && x<=r && z>=b && z<=f);
    assert.equal(canEnter(x,z), expected, 'Collision at ' + x + ', ' + z);
  };
  for (const [l,r,b,f] of obstacles) for (const d of [0,1e-6]) {
    check(l-d,(b+f)/2);
    check(r+d,(b+f)/2);
    check((l+r)/2,b-d);
    check((l+r)/2,f+d);
  }
  for (let x=-56; x<=56; x+=1) for (let z=-174; z<=33; z+=1) check(x,z);
});
