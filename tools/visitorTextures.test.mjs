import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as T from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { guests } from '../src/crowd.js';
import { createGuests } from '../src/guests.js';
import { createPlayer, roster } from '../src/player.js';
import { prepareVisitorTexture } from '../src/visitorTexture.js';
import { assignCatalogue } from '../src/sites.js';

// Digests of the supplied color atlases, independent of mesh/clip packing.
// The two Guide materials use PNGs at Unity's 1024px import limit.
const originals = [
  ['358aace42eca505b9952ebcf20b4a05a444ca939f4d05f79e89004877b941d70', 'guests/0', 'players/khalid'],
  ['cf59ddaa20b6883117d8d00a3f9a45684dbf97d2039b207ff0383ec7261df94f', 'guests/1'],
  ['60b25783edc331eec1c016327b84569e445a5c3077664176d57ddf6f1da3d3f7', 'guests/2', 'players/mariam'],
  ['a93e7d2bbc0bf76f239164bd6d507cfb57226fec4373ca3152a146aba33be31a', 'guests/3', 'players/nour'],
  ['55c25e4043fea57cf22b1a2579e2e9eaab721702aa48f2cb355e5ffd8e079008', 'guests/4'],
  ['208e186bf8e3262b5921fe0540426313e05a8a237166ce975ecb2a191caffacc', 'guests/5', 'players/salma'],
  ['361cfb955ae71d939abe3f2fa319f5fd6b565d413a378323844c64bad1013a75', 'guests/6', 'players/youssef'],
  ['aacdeb68570d294f7672fa626ff7cd3c3e49cc9acbecbe7d27f5bd4934776e1f', 'guests/7'],
  ['7dd8740a7e825514cb99d639849214ae37a62c5fa896a1f9e5b3fb0c64dcad2d', 'guests/staff-female'],
  ['f40a8a523a442f608232503e5a9b9655162127ee167a1c3784359b32af29f664', 'guests/staff-male'],
  ['a02a6a7a50c2232eab84efb96fd8f23d371bae6bd3b54c89c1494f39ab185109', 'players/adam'],
  ['67b7b08320e6b5b37ccb6bb94aa546c575d5ac2f8f618b08280928a6298966de', 'players/gentleman'],
];
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

function textureContext() {
  const calls = [];
  return {
    TEXTURE_2D: 0x0de1, TEXTURE_MAX_LOD: 0x813b,
    texParameterf: (...args) => calls.push(args),
    check(map) {
      assert.equal(map.wrapS, T.ClampToEdgeWrapping);
      assert.equal(map.wrapT, T.ClampToEdgeWrapping);
      assert.equal(map.anisotropy, 1);
      assert.equal(map.minFilter, T.LinearMipmapLinearFilter);
      assert.equal(map.generateMipmaps, true);
      // Every initial upload and context restore must reapply the limit.
      for (let upload = 0; upload < 2; upload++) {
        assert.equal(calls.length, 0);
        map.onUpdate(map);
        assert.deepEqual(calls.pop(), [this.TEXTURE_2D, this.TEXTURE_MAX_LOD, 0.5]);
      }
    },
  };
}

test('all 17 crowd and player rigs bind the intended original PNG without a tint', () => {
  for (const [hash, ...files] of originals) {
    for (const file of files) {
      const buffer = readFileSync(new URL('../assets/' + file + '.glb', import.meta.url));
      const end = 20 + buffer.readUInt32LE(12);
      const gltf = JSON.parse(buffer.toString('utf8', 20, end));
      for (const { primitives } of gltf.meshes) for (const prim of primitives) {
        const pbr = gltf.materials[prim.material].pbrMetallicRoughness;
        assert.deepEqual(pbr.baseColorFactor ?? [1, 1, 1, 1], [1, 1, 1, 1], file);
        assert.ok(prim.attributes.TEXCOORD_0 != null, file);
        const atlas = gltf.images[gltf.textures[pbr.baseColorTexture.index].source];
        assert.equal(atlas.mimeType, 'image/png', file);
        const view = gltf.bufferViews[atlas.bufferView];
        const start = end + 8 + (view.byteOffset || 0);
        const png = buffer.subarray(start, start + view.byteLength);
        assert.equal(png.readUInt32BE(16), 1024, file);
        assert.equal(png.readUInt32BE(20), 1024, file);
        assert.equal(digest(png), hash, file);
      }
    }
  }
});

test('all visitor clones share their original model texture through animation', async (t) => {
  // Read the real GLBs with the normal loader. Only stub the browser's image decoder.
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async (blob) => ({
    width: 1024, height: 1024, hash: digest(new Uint8Array(await blob.arrayBuffer())),
  });
  t.after(() => { delete globalThis.self; delete globalThis.createImageBitmap; });
  const loader = new GLTFLoader(), scene = new T.Scene();
  const bindings = new Map();
  assignCatalogue({ slots: Array.from({ length: 38 }, () => ({ name: 'Test', projects: [] })) });
  const animate = await createGuests(scene, guests, null, {
    async loadAsync(url) {
      const data = readFileSync(new URL('../' + url, import.meta.url));
      const model = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '');
      model.scene.traverse((mesh) => {
        if (mesh.isSkinnedMesh) bindings.set(mesh.geometry, mesh.material.map);
      });
      return model;
    },
  });
  assert.equal(bindings.size, 12);
  const gl = textureContext();
  for (const map of new Set(bindings.values())) {
    prepareVisitorTexture(map, gl);
    gl.check(map);
  }
  animate(1 / 30, 1, { x: 0, z: 22 });
  let count = 0;
  scene.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const { material } = mesh;
    assert.equal(material.map, bindings.get(mesh.geometry));
    assert.equal(material.map.colorSpace, T.SRGBColorSpace);
    assert.equal(material.color.getHex(), 0xffffff);
    assert.equal(material.vertexColors, false);
    assert.equal(material.onBeforeCompile, T.Material.prototype.onBeforeCompile);
    count++;
  });
  assert.ok(count >= 110);
  const textures = new Set([...bindings.values()].map((texture) => texture.image.hash));
  assert.deepEqual(textures, new Set(originals.map(([hash]) => hash)));
});

test('switching tour characters limits clothing mipmaps without affecting the visitor pass', async (t) => {
  globalThis.self = globalThis;
  globalThis.createImageBitmap = async () => ({ width: 1024, height: 1024 });
  t.after(() => { delete globalThis.self; delete globalThis.createImageBitmap; });
  t.mock.method(GLTFLoader.prototype, 'loadAsync', function(url) {
    const data = readFileSync(new URL('../' + url, import.meta.url));
    return this.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '');
  });
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture());
  const gl = textureContext();
  const player = await createPlayer(new T.Scene(), gl);
  for (const { id } of roster) {
    assert.ok(await player.select(id));
    const body = player.root.getObjectByProperty('isSkinnedMesh', true);
    gl.check(body.material.map);
    const pass = body.getObjectByName('Visitor pass');
    if (pass) assert.equal(pass.material.map.onUpdate, null);
  }
});
