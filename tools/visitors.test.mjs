import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createCrowd, guests, gateBusy } from '../src/crowd.js';
import { assignCatalogue, routes } from '../src/sites.js';
import { createGuests } from '../src/guests.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import * as T from '../vendor/three.module.js';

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

test('the landing stays clear and a collision never traps a visitor', () => {
  const crowd = setup(() => true);
  const gate = { x: 0, z: 22 };
  for (let i = 0; i < 65; i++) {
    for (const p of crowd.people) {
      if (Math.abs(p.x) < 2) assert(p.z < 19.7, 'Flight approach must be clear');
    }
    crowd.advance(0.1, gate);
  }
  const { x, z } = crowd.people[0];
  assert(!crowd.canPass(x + 0.65, z, x + 0.5, z));
  assert(crowd.canPass(x + 0.25, z, x + 0.35, z));
  assert(crowd.canPass(x + 0.65, z, x + 0.5, z, 0.34));
});

test('compact loading bounds concurrent decodes and keeps all the original visitors', async (t) => {
  // Parse all the real meshes and animations without a DOM image decoder.
  const loader = new GLTFLoader();
  const scene = new T.Scene();
  const original = setup(() => true);
  const progress = [];
  const materialMaps = new Set();
  let pending = 0, peak = 0;
  globalThis.matchMedia = () => ({ matches: true });
  t.after(() => { delete globalThis.matchMedia; });
  const animate = await createGuests(scene, guests, (fraction) => progress.push(fraction), {
    async loadAsync(url) {
      peak = Math.max(peak, ++pending);
      const bytes = fs.readFileSync(new URL('../' + url, import.meta.url));
      const end = 20 + bytes.readUInt32LE(12);
      const gltf = JSON.parse(bytes.toString('utf8', 20, end));
      delete gltf.textures;
      delete gltf.images;
      gltf.materials[0].pbrMetallicRoughness = {};
      bytes.fill(32, 20, end);
      bytes.write(JSON.stringify(gltf), 20);
      const model = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
      model.scene.traverse((m) => {
        if (!m.isSkinnedMesh) return;
        m.material.map = new T.Texture();
        materialMaps.add(m.material.map);
      });
      pending--;
      return model;
    },
  });
  assert.equal(peak, 3);
  assert.equal(progress.at(-1), 1);
  assert.deepEqual([...progress].sort((a, b) => a - b), progress);
  assert.equal(scene.children.length, original.people.length);
  assert.equal(materialMaps.size, 12);
  for (const person of scene.children) {
    assert.ok(Number.isFinite(person.scale.y) && person.scale.y > 0);
    assert.equal(person.scale.x, person.scale.y);
    assert.equal(person.scale.z, person.scale.y);
    const body = person.getObjectByProperty('isSkinnedMesh', true);
    assert.ok(materialMaps.has(body.material.map));
    assert.ok(body.bindMatrix.equals(new T.Matrix4()));
    assert.equal(body.bindMode, T.DetachedBindMode);
    assert.equal(body.frustumCulled, false);
    assert.ok(!person.getObjectByProperty('isBone', true), 'the renderer must not traverse the armature');
  }
  await t.test('an on-screen adult stays visible close up and across the hall', () => {
    const camera = new T.PerspectiveCamera(68, 1.4, 0.07, 360);
    const guest = scene.getObjectByName('Visitor 1');
    const { x, z } = guest.position;
    for (const distance of [0.2, 40, 85]) {
      camera.position.set(x, 1.54, z + distance);
      animate(0.03, distance, camera.position, camera);
      assert(guest.visible);
    }
  });
  await t.test('reuse unchanged palettes and refresh them immediately on re-entry', () => {
    const camera = new T.PerspectiveCamera(68, 1.4, 0.07, 360);
    const guest = scene.getObjectByName('Visitor 1');
    const skin = guest.getObjectByProperty('isSkinnedMesh', true);
    const bones = skin.skeleton;
    bones.computeBoneTexture();
    bones.update();
    const version = bones.boneTexture.version;
    camera.position.set(guest.position.x, 1.54, guest.position.z + 85);
    animate(0.001, 85.001, camera.position, camera);
    scene.updateMatrixWorld();
    bones.update();
    assert.equal(bones.boneTexture.version, version);
    camera.rotation.y = Math.PI;
    animate(0.2, 85.201, camera.position, camera);
    assert(!guest.visible);
    camera.rotation.y = 0;
    animate(0.001, 85.202, camera.position, camera);
    scene.updateMatrixWorld();
    bones.update();
    assert(guest.visible);
    assert.equal(bones.boneTexture.version, version + 1);
    // Check actual transformed vertices, including shoe alignment.
    const box = new T.Box3().setFromObject(skin, true);
    assert.ok(Math.abs(box.min.y - guest.position.y) < .04);
    assert.ok(box.max.y - box.min.y > 1.4);
  });
});
