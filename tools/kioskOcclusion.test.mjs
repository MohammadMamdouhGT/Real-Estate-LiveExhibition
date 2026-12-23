import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../vendor/three.module.js';
import { loadPavilions } from '../src/pavilions.js';
import { loadDesigns } from '../src/designs.js';
import { loadKiosks } from '../src/fittings.js';
import { addBoothDetails } from '../src/boothDetails.js';
import { buildStands } from '../src/stands.js';
import { createHotspots } from '../src/hotspots.js';
import { createDisplays } from '../src/displays.js';
import { assignCatalogue, sites } from '../src/sites.js';

const noop = () => {};
const en = (text) => text;
function canvas() {
  const ctx = new Proxy({
    createLinearGradient: () => ({ addColorStop: noop }),
    measureText: () => ({ width: 90 }),
  }, { get: (target, key) => target[key] ?? noop });
  return { getContext: () => ctx };
}

test('built booths leave each Start exploring button visible and tappable', async (t) => {
  // Load the original GLB and series meshes. Only image decoding and browser UI are stubbed.
  const control = { addEventListener: noop, querySelector: () => control, setAttribute: noop };
  globalThis.innerWidth = 1360;
  globalThis.innerHeight = 768;
  globalThis.self = globalThis;
  globalThis.document = { createElement: canvas, getElementById: () => control, addEventListener: noop };
  globalThis.Image = class { async decode() {} };
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 });
  t.mock.method(T.TextureLoader.prototype, 'loadAsync', async () => new T.Texture());
  const fetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (request, ...args) => {
    const url = request.url ?? request;
    if (url.startsWith('./assets/')) return new Response(readFileSync(new URL('../' + url, import.meta.url)));
    assert.match(url, /^blob:/);
    return fetch(request, ...args);
  });
  t.after(() => {
    delete globalThis.innerWidth;
    delete globalThis.innerHeight;
    delete globalThis.self;
    delete globalThis.document;
    delete globalThis.Image;
    delete globalThis.createImageBitmap;
  });
  assignCatalogue(JSON.parse(readFileSync(new URL('../preview/catalogue.json', import.meta.url))));
  const [pavilions, designs, kiosks] = await Promise.all([loadPavilions(), loadDesigns(), loadKiosks()]);
  const models = [...pavilions.slice(0, 5), ...designs, pavilions[5]];
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(68, 16 / 9, 0.07, 3600);
  const panel = () => new T.CanvasTexture(canvas());
  const cube = new T.BoxGeometry();
  function box(x, y, z, w, h, d, color, kind, angle) {
    const mesh = new T.Mesh(cube);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.rotation.y = angle;
    scene.add(mesh);
  }
  const stands = buildStands(scene, models, box, noop, panel, {}, kiosks);
  const details = addBoothDetails(scene, sites, en);
  const hotspots = createHotspots(scene, sites);
  await createDisplays(scene, sites, hotspots.targets, en, noop);
  const buttons = scene.children.filter((m) => m.name === 'Start exploring');
  assert.equal(sites.length, 38);
  assert.equal(buttons.length, sites.length);
  scene.updateMatrixWorld();
  stands.update(camera.position, camera);

  const failures = new Set();
  for (const site of sites) {
    const button = buttons[site.i];
    const { width, height } = button.geometry.parameters;
    // Aim at the center from the aisle and sample all four edges from walking height.
    for (const [side, distance, elevation] of [[0, 4.5, 2.38], [-1, 2.65, 1.68], [1, 2.65, 1.68]]) {
      const at = site.front(site.kioskFront + distance, site.kioskSide + side);
      const eye = camera.position.set(at.x, elevation, at.z);
      camera.lookAt(button.position);
      camera.updateMatrixWorld();
      stands.update(eye, camera);
      details(1 / 60, camera);
      scene.updateMatrixWorld();
      hotspots.update(camera, -1, true, false);

      assert.ok(scene.getObjectByName('stand-' + site.i)?.visible, 'Missing stand ' + site.number);
      assert.ok(scene.getObjectByName('Kiosk ' + site.number)?.visible, 'Missing kiosk ' + site.number);
      // Skip invisible pick targets and translucent effects such as contact shadows.
      const visible = [];
      scene.traverseVisible((m) => {
        if (m.isMesh && m.material.visible && !m.material.transparent) visible.push(m);
      });
      const samples = side ? [[side * 0.4, 0], [0, side * 0.4]] : [[0, 0]];
      for (const [x, y] of samples) {
        const aim = button.localToWorld(new T.Vector3(x * width, y * height, 0));
        const ray = new T.Raycaster(eye, aim.clone().sub(eye).normalize(), 0, eye.distanceTo(aim) + 0.04);
        const [first] = ray.intersectObjects(visible, false);
        if (first?.object !== button) {
          const blocker = first?.object;
          failures.add(site.number + ' / ' + (blocker?.material.name || blocker?.name || 'missing'));
        }
        const picked = hotspots.getHit(ray);
        assert.ok(picked?.object.userData.target.startExploring, 'Wrong control at booth ' + site.number);
        assert.equal(picked.object.userData.index, site.i);
        assert.ok(picked.point.distanceTo(aim) < 1e-5, 'Tap plane differs at booth ' + site.number);
      }
    }
  }
  assert.deepEqual([...failures], [], 'Obstruction in front of Start exploring');
});
