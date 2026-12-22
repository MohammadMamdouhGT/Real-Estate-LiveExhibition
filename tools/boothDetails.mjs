// Regenerate the read-only extract by supplying the original project's Assets folder.
// The Hall 2 streaming shell has all nineteen physical layouts resolved in Hall 1's
// coordinates, including the hand-angled banners and child transforms.
import fs from 'node:fs';
import { join } from 'node:path';
import * as T from '../vendor/three.module.js';
const source = process.argv[2];
if (!source) throw Error('Pass the path to Unity Assets');
const read = (path) => fs.readFileSync(join(source, path), 'utf8').replaceAll('\r', '');
const shell = read('Generated/AreaStreaming/Hall2Shell.prefab');
const prefabs = new Map();
for (const row of shell.split('--- !u!').slice(1)) prefabs.set(row.match(/&(-?\d+)/)[1], row);
const reference = (source, name) => source.match(new RegExp(name + ': \\{fileID: (-?\\d+)'))?.[1];
function vector(row, key) {
  const cols = row.match(new RegExp(key + ': (\\{.*?\\})'))[1];
  return Object.values(JSON.parse(cols.replace(/([xyzw]):/g, '"$1":')));
}
const tx = new Map();
for (const [id, row] of prefabs) {
  if (!row.startsWith('4 ') || !row.includes('m_LocalPosition:')) continue;
  const go = prefabs.get(reference(row, 'm_GameObject'));
  const name = go.match(/m_Name: (.+)/)?.[1];
  const parent = reference(row, 'm_Father');
  const local = new T.Matrix4().compose(
    new T.Vector3(...vector(row, 'm_LocalPosition')),
    new T.Quaternion(...vector(row, 'm_LocalRotation')),
    new T.Vector3(...vector(row, 'm_LocalScale')),
  );
  tx.set(id, { name, parent, local, children: [] });
}
for (const t of tx.values()) {
  t.up = tx.get(t.parent);
  t.up?.children.push(t);
}
function world(t) {
  return t ? (t.world ??= world(t.up).clone().multiply(t.local)) : new T.Matrix4();
}
function child(t, name) {
  if (t.name === name) return t;
  for (const c of t.children) {
    const found = child(c, name);
    if (found) return found;
  }
}
const layouts = [...tx.values()]
  .filter((t) => /^New Booth \d+$/.test(t.name))
  .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
if (layouts.length !== 19) throw Error('Expected nineteen templates');
const data = layouts.map((root, index) => {
  if (root.name !== 'New Booth ' + (20 + index)) throw Error('Unexpected template ' + root.name);
  const base = world(root).elements;
  const inv = new T.Matrix4()
    .makeRotationY(Math.atan2(base[8], base[10]))
    .setPosition(...base.slice(12, 15))
    .invert();
  const relative = (n) => inv.clone().multiply(world(child(root, n))).elements;
  function banner(name) {
    const a = relative(name);
    // Unity looks along positive Z. Reflect the local X and measure the angle
    // from the printed face's tangent, including parent nonuniform scaling.
    return [-a[12], a[14], Math.atan2(-a[2], -a[0]), Math.hypot(a[0], a[2])];
  }
  const logo = relative('Company_Logo_Surface'),
    plate = relative('Company_Nameplate');
  return {
    property: banner('Real_Estate_Banner'),
    company: banner('Company_Logo_Banner'),
    logoSize: Math.hypot(logo[0], logo[2]),
    rise: logo[13] - plate[13],
  };
});
const dir = new URL('../assets/boothDetails/', import.meta.url);
fs.mkdirSync(dir, { recursive: true });
for (const src of ['Company_Poster.png', 'Property_Poster.png']) {
  fs.copyFileSync(join(source, 'Generated', 'StandingBanners', src), new URL(src, dir));
}
const json = JSON.stringify(data, (_, x) => (typeof x === 'number' ? +x.toFixed(5) : x), 2);
fs.writeFileSync(new URL('placements.json', dir), json + '\n');
console.log('Read ' + data.length + ' booth layouts and two poster textures.');
