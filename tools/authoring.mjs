// Read the prepared, fully expanded hall. The source GLBs do not contain
// Unity's edited seats, reception desks, wall architecture or display bases.
import scene from './scene.cjs';
import * as T from '../vendor/three.module.js';
import { gzipSync } from 'node:zlib';
const { src, fs, path, list, nodes, all } = scene;
const project = path.join(src, 'Generated');
const files = new Map();
for (const folder of ['ReceptionUpgrade', 'UnletteredDisplays', 'PremiumKiosks']) {
  for (const f of fs.readdirSync(path.join(project, folder)).filter((f) => f.endsWith('.asset'))) {
    const file = path.join(project, folder, f);
    const guid = fs.readFileSync(file + '.meta', 'utf8').match(/^guid: (\w+)/m)[1];
    files.set(guid, file);
  }
}
const prefab = (n) => list.find((o) => o.name === 'New Booth ' + (n + 19));
const roots = [1, 2, 3, 7, 13].map(prefab);
roots.push(list.find((o) => o.name === 'premium_real_estate_expo_corner'));
const cache = new Map();
function load(guid, id) {
  const file = files.get(guid);
  if (!cache.has(file)) {
    const entries = new Map();
    for (const chunk of fs.readFileSync(file, 'utf8').replaceAll('\r', '').split('--- !u!43 &').slice(1))
      entries.set(chunk.split('\n', 1)[0], chunk);
    cache.set(file, entries);
  }
  const s = cache.get(file).get(id);
  if (!s) throw Error('Missing mesh ' + file + ' ' + id);
  const count = +s.match(/m_VertexCount: (\d+)/)[1];
  const data = Buffer.from(s.match(/_typelessdata: (\w+)/)[1], 'hex');
  const channels = Array.from(
    s.matchAll(/- stream: (\d+)\n\s+offset: (\d+)\n\s+format: (\d+)\n\s+dimension: (\d+)/g),
    (m) => m.slice(1).map(Number),
  );
  const strides = [];
  const widths = [4, 2, 1, 1, 2, 2, 1, 1, 2, 2, 4, 4];
  for (const [st, off, format, d] of channels)
    if (d) strides[st] = Math.max(strides[st] || 0, off + widths[format] * d);
  const attr = (i) => {
    const [stream, offset, format, dim] = channels[i];
    if (!dim) return;
    const base = strides.slice(0, stream).reduce((n, w) => n + Math.ceil((w * count) / 16) * 16, 0);
    if (format !== 0) throw Error(file + ' unsupported ' + format);
    const arr = new Float32Array(dim * count);
    for (let k = 0; k < count; k++) {
      for (let j = 0; j < dim; j++)
        arr[dim * k + j] = data.readFloatLE(base + k * strides[stream] + offset + 4 * j);
    }
    return arr;
  };
  const pos = attr(0),
    normal = attr(1),
    uv = attr(4);
  const bytes = Buffer.from(s.match(/m_IndexBuffer: (\w+)/)[1], 'hex');
  const C = s.includes('m_IndexFormat: 1') ? Uint32Array : Uint16Array;
  const idx = new C(bytes.buffer, bytes.byteOffset, bytes.byteLength / C.BYTES_PER_ELEMENT);
  if (!normal || !pos || pos.length !== normal.length) throw Error('Unsupported vertex layout ' + file);
  return { pos, normal, uv, idx };
}
function matrix(o, root) {
  const result = new T.Matrix4().makeScale(-1, 1, 1);
  for (const child of lineage(o, root).reverse()) {
    if (child.name === 'VisualShell') continue;
    result.multiply(
      new T.Matrix4().compose(
        new T.Vector3(...child.pos),
        new T.Quaternion(...child.rot),
        new T.Vector3(...child.scale),
      ),
    );
  }
  return result;
}
function lineage(o, b) {
  const arr = [];
  for (let cur = o; cur && cur !== b; cur = cur.parent) arr.push(cur);
  return arr;
}
const h = roots.map(
  (root) =>
    new Map(
      nodes(root)
        .filter((o) => o.mesh)
        .map((o) => [o.name, o]),
    ),
);
export function authored(number, name) {
  const o = h[number].get(name);
  if (!o) {
    if (number === 5 && !/Waterfront|VIP.*art|VIP.*frame/i.test(name)) return {};
    return null;
  }
  if (
    lineage(o, roots[number]).some((c) => !c.enabled) ||
    !o.cmps.some((c) => c.key === '23' && c.s.includes('m_Enabled: 1'))
  )
    return null;
  if (files.has(o.mesh[1])) {
    return { ...load(o.mesh[1], o.mesh[0]), transform: matrix(o, roots[number]) };
  }
  return {};
}

function instance(n, pattern) {
  const info = Object.values(all).find(
    (c) =>
      c.key === '1001' &&
      c.s.includes('m_TransformParent: {fileID: ' + prefab(n).tf + '}') &&
      pattern.test(c.s),
  );
  if (!info) return {};
  const values = Object.fromEntries(
    Array.from(info.s.matchAll(/propertyPath: (m_Local\w+\.\w)\n +value: (.+)/g), (m) => [
      m[1],
      Number(m[2]),
    ]),
  );
  const read = (name, k) => ['x', 'y', 'z'].map((ch) => values['m_Local' + name + '.' + ch] ?? k);
  return { pos: read('Position', 0), scale: read('Scale', 1) };
}
const fittings = [];
const geometry = {};
for (let n = 1; n <= 19; n++) {
  const b = prefab(n),
    k = b.children.find((o) => o.name.startsWith('Premium_Kiosk_'));
  const { pos: p, scale: d } = instance(n, /value: Project touchscreen housing/);
  const host = instance(n, /value: Receptionist\b/);
  const ss = 84 / 215.775;
  const [sx, sy, sz] = b.scale.map((v) => v * ss);
  const id = k.name.slice('Premium_Kiosk_'.length);
  if (!geometry[id]) {
    geometry[id] = k.children
      .filter((o) => o.mesh)
      .map((o) => {
        const { pos, normal, idx } = load(o.mesh[1], o.mesh[0]);
        return { name: o.name, pos: Array.from(pos), normal: Array.from(normal), idx: Array.from(idx) };
      });
  }
  fittings.push({
    id,
    kiosk: [-k.pos[0] * sx, k.pos[2] * sz],
    staff: [-host.pos[0] * sx, host.pos[2] * sz],
    screen: [-p[0] * sx, p[1] * sy, p[2] * sz, d[0] * sx * 960, d[1] * sy * 540],
  });
}
const write = (key, obj) =>
  fs.writeFileSync(
    new URL('../src/' + key + '.json', import.meta.url),
    JSON.stringify(obj, (k, v) => (typeof v === 'number' ? +v.toFixed(5) : v), 2) + '\n',
  );
write('fittings', fittings);
fs.writeFileSync(
  new URL('../assets/booths/kiosks.bin.gz', import.meta.url),
  gzipSync(JSON.stringify(geometry, (k, v) => (typeof v === 'number' ? +v.toFixed(5) : v))),
);
