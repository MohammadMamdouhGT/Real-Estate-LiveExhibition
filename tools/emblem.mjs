// node tools/emblem.mjs <path to Unity Assets>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const assets = process.argv[2];
if (!assets) throw Error('Pass the path to Unity Assets');
const mesh = readFileSync(join(assets, 'Generated/EntranceArrival/Virtual Exhibition.asset'), 'utf8');
const vertices = Buffer.from(mesh.match(/_typelessdata: (\w+)/)[1], 'hex');
const triangles = Buffer.from(mesh.match(/m_IndexBuffer: (\w+)/)[1], 'hex');
const stride = 48;
assert.equal(vertices.length, Number(mesh.match(/m_VertexCount: (\d+)/)[1]) * stride);
assert.equal(triangles.length, Number(mesh.match(/indexCount: (\d+)/)[1]) * 2);
assert.match(mesh, /m_IndexFormat: 0/);

// A separate lookup table per attribute keeps the original hard edges, gradients
// and HDR channel values without storing repeated triplets hundreds of times.
function attribute(offset, reflectZ) {
  const table = [], keys = [], lookup = new Map();
  for (let i = offset; i < vertices.length; i += stride) {
    const value = [0, 4, 8].map((k) => vertices.readFloatLE(i + k));
    if (reflectZ) value[2] *= -1;
    const key = value.join(',');
    if (!lookup.has(key)) {
      lookup.set(key, table.length);
      table.push(value);
    }
    keys.push(lookup.get(key));
  }
  return { table, keys };
}
const index = [];
for (let i = 0; i < triangles.length; i += 6) {
  // Reverse the winding to match the reflected Z axis.
  for (const k of [0, 4, 2]) index.push(triangles.readUInt16LE(i + k));
}
assert(Math.max(...index) < vertices.length / stride);
const data = {
  position: attribute(0, true),
  normal: attribute(12, true),
  color: attribute(24, false),
  index,
};
writeFileSync(new URL('../src/emblem.json', import.meta.url), JSON.stringify(data) + '\n');
