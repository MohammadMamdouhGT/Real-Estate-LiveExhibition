import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import { sites } from '../src/sites.js';
import { buildStands } from '../src/stands.js';
import { addBoothDetails } from '../src/boothDetails.js';
import { createHotspots } from '../src/hotspots.js';
import { createDisplays } from '../src/displays.js';

const noop = () => {};
const en = (text) => text;

// Record logical drawing scale while exercising the actual geometry and screen maps.
function canvas() {
  const c = {};
  const ctx = new Proxy({
    scale(x, y) { c.firstScale ??= [x, y]; },
    createLinearGradient: () => ({ addColorStop: noop }),
    measureText: () => ({ width: 100 }),
  }, { get: (target, key) => target[key] ?? noop });
  c.getContext = () => ctx;
  return c;
}
function panel(width, height, draw) {
  const c = Object.assign(canvas(), { width, height });
  draw(c.getContext('2d'), width, height);
  return new T.CanvasTexture(c);
}

async function exhibition(compact) {
  globalThis.matchMedia = () => ({ matches: compact });
  const scene = new T.Scene();
  const brand = new T.Mesh(new T.PlaneGeometry(7, 0.55));
  brand.name = 'brand';
  const model = { root: new T.Group().add(brand), width: 12, height: 6, depth: 8, floor: 0 };
  const kiosks = Object.fromEntries(sites.map((s) => [s.spec.id, new T.Group()]));
  buildStands(scene, Array(15).fill(model), noop, noop, panel, {}, kiosks);
  addBoothDetails(scene, sites, en);
  const { targets } = createHotspots(scene, sites);
  const displays = await createDisplays(scene, sites, targets, en, noop);
  const panels = scene.children.filter((m) =>
    /developer signs|Printed signs|Project display|Kiosk cinema/.test(m.name));
  return { panels, displays };
}

test('compact halls cut canvas area by 75% and restore crisp close-ups without changing UVs', async (t) => {
  const video = new EventTarget();
  const control = {
    querySelector: () => control, setAttribute: noop, classList: { remove: noop },
  };
  Object.assign(video, { readyState: 2, pause: noop, load: noop, removeAttribute: noop });
  globalThis.document = {
    createElement: canvas, addEventListener: noop,
    getElementById: (id) => id === 'kioskVideo' ? video : control,
  };
  globalThis.Image = class { async decode() {} };
  sites[0].profile = { kiosk: { video: 'movie.mp4' } };
  t.after(() => {
    sites[0].profile = null;
    delete globalThis.document;
    delete globalThis.Image;
    delete globalThis.matchMedia;
  });
  const desktop = await exhibition(false);
  const { panels, displays } = await exhibition(true);
  assert.equal(panels.length, 2 + 7 + 38 * 2);
  for (const [i, mesh] of panels.entries()) {
    const other = desktop.panels[i];
    assert.equal(mesh.name, other.name);
    assert.deepEqual(mesh.geometry.attributes.uv.array, other.geometry.attributes.uv.array);
    const image = mesh.material.map.image, full = other.material.map.image;
    assert.equal(image.width, full.width / 2);
    assert.equal(image.height, Math.round(full.height / 2));
    assert.deepEqual(image.firstScale, [0.5, image.height / full.height]);
  }
  assert.equal(displays.buttonArtwork.width, 1006);
  const camera = new T.PerspectiveCamera();
  for (const [name, width] of [['Project display', 768], ['Kiosk cinema', 512]]) {
    const mesh = panels.find((m) => m.name === name);
    const move = (distance) => {
      camera.position.copy(mesh.position).addScaledVector(new T.Vector3(sites[0].nx, 0, sites[0].nz), distance);
      camera.lookAt(mesh.position);
      displays.update(0, camera, -1);
    };
    move(32);
    const original = mesh.material.map;
    move(3);
    const close = mesh.material.map;
    assert.equal(close.image.width, width);
    assert.equal(original.image.width, 0);
    move(10);
    assert.equal(mesh.material.map, close);
    if (name === 'Kiosk cinema') {
      assert.ok(displays.play(0));
      video.dispatchEvent(new Event('loadeddata'));
      const film = mesh.material.map;
      assert.ok(film.isVideoTexture);
      move(14);
      assert.equal(mesh.material.map, film);
      displays.stop();
    } else move(14);
    assert.equal(mesh.material.map.image.width, width / 2);
    assert.equal(close.image.width, 0);
  }
});
