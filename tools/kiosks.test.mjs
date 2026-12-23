import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../vendor/three.module.js';
import { assignCatalogue, sites } from '../src/sites.js';
import { kioskLayout } from '../src/kioskLayout.js';
import { loadKiosks } from '../src/fittings.js';
import { createHotspots } from '../src/hotspots.js';
import { createDisplays } from '../src/displays.js';

function point(panel, x, y) {
  return new T.Vector3(x * panel.width, y * panel.height, 0)
    .applyEuler(new T.Euler(panel.pitch, panel.yaw, 0, 'YXZ'))
    .add(panel);
}

test('all five kiosk shells support the entire button and movie on the same tilted face', async (t) => {
  const file = 'booths/kiosks.bin.gz';
  globalThis.__galleryAssets = {
    [file]: readFileSync(new URL('../assets/' + file, import.meta.url)).toString('base64'),
  };
  t.after(() => { delete globalThis.__galleryAssets; });
  const models = await loadKiosks();
  assert.equal(Object.keys(models).length, 5);
  for (const s of sites) {
    const model = models[s.spec.id];
    model.position.set(s.kiosk.x, s.deckY, s.kiosk.z);
    model.rotation.y = s.a;
    model.updateMatrixWorld();
    const { button, screen } = kioskLayout(s);
    assert.ok(Math.abs(button.y - s.deckY - 0.82483) < 0.0001);
    assert.ok(Math.abs(screen.y - s.deckY - 1.62668) < 0.0001);
    for (const panel of [button, screen]) {
      const intoFrame = new T.Vector3(0, 0, -1).applyEuler(new T.Euler(panel.pitch, s.a, 0, 'YXZ'));
      for (const x of [-0.49, 0, 0.49]) {
        for (const y of [-0.49, 0, 0.49]) {
          const ray = new T.Raycaster(point(panel, x, y), intoFrame);
          const [face] = ray.intersectObject(model);
          assert.equal(face?.object.name, 'Graphite anodised housing', s.number);
          assert.ok(Math.abs(face.distance - 0.01168) < 0.0001, s.number);
        }
      }
    }
  }
});

test('the rendered controls and their click targets coincide across both halls', async (t) => {
  // Stub drawing and video playback only. Use real scene transforms and Three.js picking.
  const noop = () => {};
  const context = new Proxy({}, { get: () => () => ({ addColorStop: noop }) });
  const element = () => ({
    getContext: () => context, classList: { remove: noop }, addEventListener: noop,
    querySelector: element, setAttribute: noop, removeAttribute: noop, load: noop, pause: noop,
  });
  const controls = new Map();
  globalThis.document = {
    createElement: element, addEventListener: noop,
    getElementById(id) {
      if (!controls.has(id)) controls.set(id, element());
      return controls.get(id);
    },
  };
  globalThis.Image = class {
    naturalWidth = 1024;
    naturalHeight = 196;
    async decode() {}
  };
  t.after(() => { delete globalThis.document; delete globalThis.Image; });
  assignCatalogue(JSON.parse(readFileSync(new URL('../preview/catalogue.json', import.meta.url))));
  const scene = new T.Scene(), camera = new T.PerspectiveCamera();
  for (const site of sites) {
    const stand = new T.Group();
    stand.name = 'stand-' + site.i;
    stand.position.set(site.x, site.deckY, site.z);
    stand.rotation.y = site.a;
    stand.add(new T.Group());
    stand.children[0].position.z = -site.depth / 2;
    scene.add(stand);
  }
  const hotspots = createHotspots(scene, sites);
  let arabic = false;
  const displays = await createDisplays(scene, sites, hotspots.targets, (en, ar) => arabic ? ar : en, noop);
  const buttons = scene.children.filter((m) => m.name === 'Start exploring');
  const movies = scene.children.filter((m) => m.name === 'Kiosk cinema');
  assert.equal(buttons.length, 38);
  assert.equal(movies.length, 38);
  const english = displays.buttonArtwork;
  assert.equal(english, buttons[0].material.map.image);
  assert.equal(english.width, 1006);
  assert.equal(english.height, 178);
  scene.updateMatrixWorld();
  for (const site of sites) {
    hotspots.update(camera, site.i, true, false, true);
    for (const side of [-0.9, 0, 0.9]) {
      const at = site.front(site.kioskFront + 2.48, site.kioskSide + side);
      const eye = new T.Vector3(at.x, site.deckY + 1.98, at.z);
      for (const [mesh, flag] of [[buttons[site.i], 'startExploring'], [movies[site.i], 'kioskScreen']]) {
        for (const [x, y] of [[0, 0], [-0.44, 0], [0.44, 0], [0, 0.45], [0, -0.45]]) {
          const { width, height } = mesh.geometry.parameters;
          const aim = mesh.localToWorld(new T.Vector3(x * width, y * height, 0));
          const ray = new T.Raycaster(eye, aim.clone().sub(eye).normalize());
          const hit = hotspots.getHit(ray);
          assert.equal(hit?.object.userData.target[flag], true,
            [site.number, flag, side, x, y, hit?.object.name, hit?.distance, eye.distanceTo(aim)].join(' '));
          assert.ok(hit.point.distanceTo(aim) < 0.00001);
        }
      }
    }
    assert.ok(displays.play(site.i));
    assert.equal(buttons.filter((m) => !m.visible).length, 1);
    assert.equal(buttons[site.i].visible, false);
  }
  displays.stop();
  assert.ok(buttons.every((m) => m.visible));
  arabic = true;
  displays.update(0, camera, -1);
  assert.notEqual(displays.buttonArtwork, english);
  assert.ok(buttons.every((m) => m.material.map.image === displays.buttonArtwork));
});
