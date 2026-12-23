import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../vendor/three.module.js';
import { lookAround, walkStep, walkSpeed } from '../src/tourControls.js';
import { followCamera } from '../src/followCamera.js';
import { companionSlot } from '../src/misoFlight.js';
import { makeMiso } from '../src/miso.js';
import { sites } from '../src/sites.js';
import { frameKiosk } from '../src/kioskView.js';
import { kioskLayout } from '../src/kioskLayout.js';

const home = () => ({ x: -16.24, y: 1.69, z: -6.7, yaw: 0, pitch: 0 });
function direction(dx, dy, avatar) {
  const p = home();
  lookAround(p, dx, dy);
  const camera = new T.PerspectiveCamera(68, 16 / 9);
  camera.position.set(p.x, p.y, p.z);
  camera.rotation.set(p.pitch, -p.yaw, 0, 'YXZ');
  const follow = followCamera({ setVisible() {}, update() {} });
  follow(p, camera, 1 / 60, -1, avatar);
  return camera.getWorldDirection(new T.Vector3());
}

test('mouse and touch deltas turn toward the drag in Solo and following views', () => {
  for (const avatar of [false, true]) {
    const rest = direction(0, 0, avatar);
    assert.ok(direction(100, 0, avatar).x > rest.x);
    assert.ok(direction(-100, 0, avatar).x < rest.x);
    assert.ok(direction(0, -100, avatar).y > rest.y);
    assert.ok(direction(0, 100, avatar).y < rest.y);
  }
  const p = home();
  lookAround(p, 0, 2000);
  assert.equal(p.pitch, -1.12);
  lookAround(p, 0, -1);
  assert.ok(p.pitch > -1.12);
});

test('fast walking works in both halls and indoors without diagonal acceleration or wall tunnelling', () => {
  for (const solo of [false, true])
    for (const inside of [false, true])
      for (const route of [false, true]) {
        const normal = walkSpeed(solo, inside, false, route, true);
        const fast = walkSpeed(solo, inside, true, route, true);
        assert.ok(fast > normal);
        const p = home();
        walkStep(p, 1, 1, fast, () => true);
        assert.ok(Math.abs(Math.hypot(p.x - home().x, p.z - home().z) - fast) < 1e-8);
      }
  const p = home();
  walkStep(p, 0, 0.5, 1, () => true);
  assert.ok(Math.abs(p.z - home().z + 0.5) < 1e-8);
  walkStep(p, 0, 1, 7.8, (x, z) => z > -8 || z < -8.25);
  assert.ok(p.z > -8 && p.z <= -7.8);
});

test('close-up Start exploring stays centered on all 38 controls across screen sizes', () => {
  for (const site of sites) {
    const { screen, button } = kioskLayout(site);
    for (const [w, h] of [[320, 568], [390, 844], [844, 390], [640, 320], [1024, 768], [1920, 1080]]) {
      const camera = new T.PerspectiveCamera(68, w / h, 0.07, 3600);
      const placement = frameKiosk(camera, site, h);
      const point = (panel, side, up) =>
        new T.Vector3(side * panel.width, up * panel.height, 0)
          .applyEuler(new T.Euler(panel.pitch, panel.yaw, 0, 'YXZ'))
          .add(panel).project(camera);
      const left = point(button, -0.5, 0), right = point(button, 0.5, 0);
      assert.ok(Math.abs(placement.left - (50 + 25 * (left.x + right.x))) < 1e-6);
      assert.ok(Math.abs(placement.top - 50 * (1 - left.y)) < 1e-6);
      assert.ok(Math.abs(placement.width - 50 * (right.x - left.x)) < 1e-6);
      const hitHalf = Math.max(22, Math.max(154, placement.width * w / 100) * 89 / 1006);
      const center = h * placement.top / 100;
      assert.ok(Math.abs(point(screen, -0.5, 0).x) <= 0.85);
      assert.ok(center - hitHalf > h * (1 - point(screen, 0, -0.5).y) / 2, 'clear of film');
      assert.ok(center + hitHalf < h - 46 - Math.max(8, h * 0.03) - 21, 'clear of playback bar');
    }
  }
});

test('Miso avoids a blocked shoulder, banks into motion and settles without snapping', async (t) => {
  const p = home();
  const slot = companionSlot(p, 1.6, (x) => x < p.x);
  assert.ok(slot.x < p.x && slot.reach === 1);
  const file = 'miso.bin.gz';
  globalThis.__galleryAssets = {
    [file]: readFileSync(new URL('../assets/' + file, import.meta.url)).toString('base64'),
  };
  t.after(() => { delete globalThis.__galleryAssets; });
  const miso = await makeMiso(new T.Scene());
  const dt = 1 / 60, target = { x: 0, z: 19.68 }, eye = { x: 0, y: 1.65, z: 22 };
  for (let i = 0; i < 60; i++) miso.update(dt, i * dt, target, eye, true);
  const previous = miso.root.position.clone();
  target.x = 1;
  miso.update(dt, 1, target, eye, false);
  assert.ok(miso.root.position.x > previous.x && miso.root.position.x < target.x);
  assert.ok(Math.abs(miso.root.rotation.z) > 0.001);
  for (let i = 61; i < 250; i++) miso.update(dt, i * dt, target, eye, false);
  assert.ok(Math.abs(miso.root.position.x - target.x) < 1e-5);
  assert.ok(Math.abs(miso.root.rotation.z) < 0.001);
  miso.root.updateMatrixWorld();
  miso.root.traverse((node) => assert.ok(node.matrixWorld.elements.every(Number.isFinite)));
  miso.update(dt, 5, null, eye, false);
  assert.equal(miso.root.visible, false);
});
