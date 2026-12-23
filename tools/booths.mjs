// Optional offline asset preparation. Run from the preview folder, passing the source Assets path.
// Dependencies: Node.js 22+ and sharp. All outputs go to the preview's assets/booths folder.
import fs from 'node:fs';
import { authored } from './authoring.mjs';
const partFile = new URL('../src/modelParts.json', import.meta.url);
const parts = JSON.parse(fs.readFileSync(partFile));
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import * as T from '../vendor/three.module.js';
const sharp = createRequire(import.meta.url)('sharp');
const base = process.argv[2];
const target = new URL('../assets/booths/', import.meta.url);
fs.mkdirSync(target, { recursive: true });
const ids = ['Marina', 'Aurelia', 'Meridian', 'Azure', 'Coastal', 'Forum'];
const names = fs.readdirSync(base).filter((x) => /premium_.*glb$/.test(x));
const heroes = [
  'premium_azure_real_estate_booth/waterfront',
  'premium_marina_real_estate_booth/courtyard',
  null,
  'premium_azure_real_estate_booth/villa',
  'premium_coastal_real_estate_booth/resort',
  'premium_real_estate_expo_corner/waterfront',
];
function buildGlb(j, b) {
  const src = Buffer.from(JSON.stringify(j)),
    len = (src.length + 3) & ~3;
  const out = Buffer.alloc(28 + len + b.length, 32);
  out.write('glTF');
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(len, 12);
  out.write('JSON', 16);
  src.copy(out, 20);
  out.writeUInt32LE(b.length, 20 + len);
  out.write('BIN\0', 24 + len);
  b.copy(out, 28 + len);
  return out;
}

// Project the low exhibition furniture onto its own deck and blur two shadow
// scales. This keeps the grounding detail under very different lighting.
async function bakeDeck(groups, id, number) {
  const width = 512,
    height = 512;
  const minX = [-5, -10, -7, -5, -6.7, -12][number],
    maxX = [5.04, 10, 7, 5, 6.7, 12][number];
  const minZ = [-3.5, -7, -5, -3.5, -4.1, -12.57][number],
    maxZ = [3.5, 7, 5, 3.5, 4.11, 12.5][number];
  const floor = [0.22, 0.19, 0.15, 0.28, 0.29, 0.21][number];
  const layer = new Uint8Array(width * height);
  for (const { p, i } of groups) {
    const X = (q) => (width * (p[3 * q] - minX)) / (maxX - minX),
      Z = (q) => (height * (p[3 * q + 2] - minZ)) / (maxZ - minZ);
    for (let t = 0; t < i.length; t += 3) {
      const a = i[t],
        b = i[t + 1],
        c = i[t + 2];
      const y = (p[3 * a + 1] + p[3 * b + 1] + p[3 * c + 1]) / 3 - floor;
      if (y < 0.048 || y > 2.3) continue;
      const power = 255 * Math.exp(-y * 0.62);
      const ax = X(a),
        az = Z(a),
        bx = X(b),
        bz = Z(b),
        cx = X(c),
        cz = Z(c);
      const dx = bx - ax,
        dz = bz - az,
        ex = cx - ax,
        ez = cz - az,
        det = dx * ez - dz * ex;
      if (Math.abs(det) < 0.04) continue;
      const xMin = Math.max(0, Math.floor(Math.min(ax, bx, cx))),
        xMax = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx)));
      const zMin = Math.max(0, Math.floor(Math.min(az, bz, cz))),
        zMax = Math.min(height - 1, Math.ceil(Math.max(az, bz, cz)));
      for (let z = zMin; z <= zMax; z++)
        for (let x = xMin; x <= xMax; x++) {
          const u = ((x - ax) * ez - (z - az) * ex) / det,
            v = ((z - az) * dx - (x - ax) * dz) / det;
          if (u >= 0 && v >= 0 && u + v <= 1) layer[z * width + x] = Math.max(power, layer[z * width + x]);
        }
    }
  }
  const blur = (s) =>
    sharp(layer, { raw: { width, height, channels: 1 } })
      .blur(s)
      .greyscale()
      .raw()
      .toBuffer();
  const [near, far] = await Promise.all([blur(4.5), blur(16)]);
  const img = await sharp(
    Uint8Array.from(layer, (_, i) => Math.min(255, near[i] * 0.74 + far[i] * 0.64)),
    { raw: { width, height, channels: 1 } },
  )
    .greyscale()
    .png()
    .toBuffer();
  fs.writeFileSync(new URL(id + '.png', target), img);
}
async function processPavilion(id, number) {
  const file = names.find((n) =>
    n.startsWith('premium_' + (id === 'Forum' ? 'real_estate_expo' : id.toLowerCase())),
  );
  const b = fs.readFileSync(join(base, file)),
    size = b.readUInt32LE(12),
    j = JSON.parse(b.subarray(20, 20 + size)),
    raw = b.subarray(28 + size);
  const out = {
    asset: { version: '2.0', generator: 'Live Real Estate Exhibition pavilion preparation' },
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    meshes: [],
    materials: j.materials,
    images: j.images,
    textures: j.textures,
    samplers: j.samplers,
    extensionsUsed: [...(j.extensionsUsed || []), 'KHR_mesh_quantization'],
    extensionsRequired: ['KHR_mesh_quantization'],
    bufferViews: [],
    accessors: [],
  };
  const chunks = [];
  let offset = 0;
  function append(typed) {
    const piece = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength),
      pad = (4 - (piece.length % 4)) % 4;
    chunks.push(piece, Buffer.alloc(pad));
    out.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: piece.length });
    offset += piece.length + pad;
    return out.bufferViews.length - 1;
  }
  function attr(data, type, count, componentType, extra = {}) {
    out.accessors.push({ bufferView: append(data), type, componentType, count, ...extra });
    return out.accessors.length - 1;
  }
  function read(index) {
    const a = j.accessors[index],
      v = j.bufferViews[a.bufferView],
      C = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType];
    if (v.byteStride || a.sparse) throw Error('Expected packed attributes');
    return new C(
      raw.buffer,
      raw.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0),
      a.count * { VEC3: 3, VEC2: 2, SCALAR: 1 }[a.type],
    );
  }
  let images = [];
  for (const image of j.images || []) {
    const v = j.bufferViews[image.bufferView],
      pic = image.uri
        ? fs.readFileSync(join(base, image.uri))
        : raw.subarray(v.byteOffset, v.byteOffset + v.byteLength);
    images.push(pic);
    const compact = await sharp(pic)
      .resize({ width: 768, withoutEnlargement: true })
      .jpeg({ quality: 86 })
      .toBuffer();
    image.bufferView = append(compact);
    image.mimeType = 'image/jpeg';
    delete image.uri;
  }
  let hero = heroes[number];
  const cover = await sharp(hero ? join(base, 'MobileModelTextures', hero + '.png') : images[0])
    .resize({ width: 1024, withoutEnlargement: true })
    .jpeg({ quality: 92 })
    .toBuffer();
  fs.writeFileSync(new URL(number + '.jpg', target), cover);
  const groups = j.materials.map((m) => ({
    p: [],
    n: [],
    uv: m.pbrMetallicRoughness?.baseColorTexture ? [] : null,
    i: [],
  }));
  let changes = 0,
    omitted = 0;
  const ranges = {};
  const tmp = new T.Vector3();
  function visit(index, parent) {
    const n = j.nodes[index],
      local = n.matrix
        ? new T.Matrix4().fromArray(n.matrix)
        : new T.Matrix4().compose(
            new T.Vector3(...(n.translation || [])),
            new T.Quaternion(...(n.rotation || [])),
            new T.Vector3(...(n.scale || [1, 1, 1])),
          ),
      m = parent.clone().multiply(local),
      normal = new T.Matrix3().getNormalMatrix(m);
    for (const c of n.children || []) visit(c, m);
    // The live bilingual button is rendered by displays.js. Exclude the
    // original blank enamel/brass insert before batching by material, or it
    // sits in front of the button and hides its text on several pavilions.
    if (/^Start_Exploring_(?:Button|Label)(?:_\d+)?$/.test(n.name)) return;
    for (const prim of j.meshes[n.mesh]?.primitives || []) {
      const obj = authored(number, n.name);
      if (!obj) {
        omitted++;
        continue;
      }
      if (obj.transform) changes++;
      const transform = obj.transform || m;
      const nTransform = obj.transform ? new T.Matrix3().getNormalMatrix(transform) : normal;
      const g = groups[prim.material],
        o = g.p.length / 3,
        position = obj.pos || read(prim.attributes.POSITION),
        norm = obj.normal || read(prim.attributes.NORMAL),
        uv = obj.transform
          ? obj.uv
          : g.uv && prim.attributes.TEXCOORD_0 != null
            ? read(prim.attributes.TEXCOORD_0)
            : null;
      for (let k = 0; k < position.length; k += 3) {
        tmp.fromArray(position, k).applyMatrix4(transform);
        g.p.push(tmp.x, tmp.y, tmp.z);
        tmp.fromArray(norm, k).applyNormalMatrix(nTransform);
        g.n.push(Math.round(tmp.x * 127), Math.round(tmp.y * 127), Math.round(tmp.z * 127));
        if (g.uv)
          g.uv.push(uv?.[(k / 3) * 2] || 0, obj.uv ? 1 - uv[(k / 3) * 2 + 1] : uv?.[(k / 3) * 2 + 1] || 0);
      }
      const elements =
        prim.indices == null ? Array.from({ length: position.length / 3 }, (_, k) => k) : read(prim.indices);
      const start = g.i.length;
      if (obj.idx) {
        for (let i = 0; i < obj.idx.length; i += 3)
          g.i.push(o + obj.idx[i], o + obj.idx[i + 2], o + obj.idx[i + 1]);
      } else for (const i of elements) g.i.push(o + i);
      const label = n.name.split('__')[0];
      if (/Scale_Model|^06_Maquette|^05_Central_Masterplan|^05_Residential_Quarter/.test(label)) {
        (ranges[label] ??= []).push([prim.material, start, g.i.length - start]);
      }
    }
  }
  for (const i of j.scenes[j.scene || 0].nodes) visit(i, new T.Matrix4());
  await bakeDeck(groups, id, number);
  for (const [material, g] of groups.entries()) {
    if (!g.p.length) continue;
    const count = g.p.length / 3,
      min = [Infinity, Infinity, Infinity],
      max = [-Infinity, -Infinity, -Infinity];
    // Uniform fixed-point storage keeps sub-millimetre detail over the largest exhibit.
    const pos = Int16Array.from(g.p, (v, k) => {
      const u = Math.round(v * 2304);
      if (Math.abs(u) > 32767) throw Error('Position overflow');
      min[k % 3] = Math.min(min[k % 3], u);
      max[k % 3] = Math.max(max[k % 3], u);
      return u;
    });
    const attributes = {
      POSITION: attr(pos, 'VEC3', count, 5122, { min, max }),
      NORMAL: attr(Int8Array.from(g.n), 'VEC3', count, 5120, { normalized: true }),
    };
    if (g.uv) attributes.TEXCOORD_0 = attr(Float32Array.from(g.uv), 'VEC2', count, 5126);
    const indices = attr(
      count > 65535 ? Uint32Array.from(g.i) : Uint16Array.from(g.i),
      'SCALAR',
      g.i.length,
      count > 65535 ? 5125 : 5123,
    );
    out.scenes[0].nodes.push(out.nodes.length);
    out.nodes.push({
      name: j.materials[material].name,
      mesh: out.meshes.length,
      scale: [1 / 2304, 1 / 2304, 1 / 2304],
    });
    out.meshes.push({ primitives: [{ attributes, material, indices }] });
  }
  if (number < 5) {
    parts[number] = Object.keys(ranges)
      .sort()
      .map((key) =>
        ranges[key].map(([m, i, c]) => [
          out.meshes.findIndex((mesh) => mesh.primitives[0].material === m),
          i,
          c,
        ]),
      );
    if (!parts[number].length) throw Error('Incomplete miniatures ' + id);
  }
  console.log(id, changes, 'overrides /', omitted, 'disabled');
  out.buffers = [{ byteLength: offset }];
  const packed = gzipSync(buildGlb(out, Buffer.concat(chunks)), { level: 6 });
  fs.writeFileSync(new URL(id + '.glb.gz', target), packed);
  console.log(id, packed.length, out.meshes.length);
}
for (let i = 0; i < ids.length; i++) await processPavilion(ids[i], i);

fs.writeFileSync(partFile, JSON.stringify(parts));
