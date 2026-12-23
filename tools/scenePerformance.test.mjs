import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.js';
import { createDistrict, flight } from '../src/district.js';
import { buildStands } from '../src/stands.js';
import { sites } from '../src/sites.js';

const noop = () => {};
function canvas() {
  const surface = {};
  const ctx = new Proxy({
    canvas: surface,
    getImageData: () => ({ data: new Uint8Array(0) }),
    createLinearGradient: () => ({ addColorStop: noop }),
    measureText: () => ({ width: 55 }),
  }, { get: (target, key) => target[key] ?? noop });
  surface.getContext = () => ctx;
  return surface;
}

test('the skyline keeps every visible vertex through turns, zoom, flight and the map seam', async (t) => {
  globalThis.document = { createElement: canvas };
  t.after(() => { delete globalThis.document; });
  t.mock.method(T.TextureLoader.prototype, 'loadAsync', async () => new T.Texture());
  const scene = new T.Scene();
  const outside = await createDistrict(scene);
  scene.updateMatrixWorld();
  const city = scene.getObjectByName('Downtown • map geometry');
  const cars = scene.getObjectByName('Car shadows');
  const sky = scene.getObjectByName('Dubai evening sky');
  const { drawRange, index, attributes } = city.geometry;
  const total = drawRange.count, fleet = cars.count;
  assert.ok(total > 100000 && fleet > 0);
  assert.ok(city.renderOrder > 5 && city.renderOrder < sky.renderOrder);
  const camera = new T.PerspectiveCamera(68, 16 / 9, 0.07, 3600);
  outside(0, camera);
  assert.equal(drawRange.count, total, 'full geometry in the initial shadow pass');
  const frustum = new T.Frustum(), point = new T.Vector3(), matrix = new T.Matrix4();
  let seenWrap = false, fewest = total, fewestCars = fleet;
  for (let i = 0; i < 20; i++) {
    camera.aspect = i % 2 ? 16 / 9 : 9 / 16;
    camera.zoom = i % 3 ? 1 : 2;
    camera.updateProjectionMatrix();
    if (i < 6) {
      const { eye, look } = flight(i / 5);
      camera.position.set(...eye);
      camera.lookAt(...look);
    } else {
      camera.position.set(-16, 1.65, i % 2 ? -164 : -17);
      camera.rotation.set(0.08, i * Math.PI / 7, 0, 'YXZ');
    }
    camera.updateMatrixWorld();
    outside(i, camera);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const { start, count } = drawRange;
    seenWrap ||= start + count > total;
    fewest = Math.min(fewest, count);
    fewestCars = Math.min(fewestCars, cars.count);
    assert.ok(start + count <= index.count && count <= total);
    for (let j = start + count; j < start + total; j++) {
      point.fromBufferAttribute(attributes.position, index.getX(j)).applyMatrix4(city.matrixWorld);
      if (frustum.containsPoint(point)) assert.fail('visible city vertex omitted');
    }
  }
  assert.ok(seenWrap && fewest < total / 2 && fewestCars < fleet / 2);
  outside(0);
  assert.equal(drawRange.count, total);
  assert.equal(cars.count, fleet);
});

test('static booth bounds preserve shadow casters, all 38 overview views and hit targets', () => {
  const scene = new T.Scene();
  const root = new T.Group().add(new T.Mesh(new T.BoxGeometry(14, 6, 8).translate(0, 3, -4)));
  const models = Array(15).fill({ root, width: 14, height: 6, depth: 8, floor: 0 });
  const kiosks = Object.fromEntries(sites.map((site) => [site.spec.id, new T.Group()]));
  const panel = () => new T.CanvasTexture(canvas());
  const stands = buildStands(scene, models, noop, noop, panel, {}, kiosks);
  const camera = new T.PerspectiveCamera(68, 1.4, 0.07, 3600);
  scene.updateMatrixWorld();
  stands.update(camera.position, camera);
  const sections = scene.children.filter((m) => m.name.startsWith('stand-'));
  assert.equal(sections.length, 40);
  assert.ok(sections.every((m) => m.visible));
  const transforms = sections.map((m) => m.matrixWorld.clone());
  for (const { i, view } of sites) {
    camera.position.set(view.x, view.y, view.z);
    camera.rotation.set(view.pitch, -view.yaw, 0, 'YXZ');
    camera.updateMatrixWorld();
    stands.update(camera.position, camera);
    scene.updateMatrixWorld();
    assert.ok(scene.getObjectByName('stand-' + i).visible);
    assert.ok(sections.filter((m) => m.visible).length < 20);
    assert.ok(stands.hit.some((m) => m.userData.index === i));
  }
  for (const [i, m] of sections.entries()) {
    assert.ok(!m.matrixAutoUpdate && m.matrixWorld.equals(transforms[i]));
  }
});
