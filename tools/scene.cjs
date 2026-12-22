const fs = require('node:fs'),
  path = require('node:path');
const src = process.argv[2];
const file = path.join(src, process.argv[3] || 'Generated/RuntimeHall2/Hall2.prefab');
const vec = (s, field) =>
  s
    .match(new RegExp(field + ': \\{([^}]+)'))?.[1]
    .split(',')
    .map((x) => Number(x.split(': ')[1]));
const data = fs.readFileSync(file, 'utf8').replaceAll('\r', '').split('--- !u!');
const all = {},
  objs = {},
  tforms = {};
for (const s of data.slice(1)) {
  const [key, id] = s.split('\n', 1)[0].split(' &');
  const o = (all[id] = { key, id, s });
  if (key === '1') {
    objs[id] = o;
    o.name = s.match(/m_Name: (.*)/)?.[1];
    o.enabled = !s.includes('m_IsActive: 0');
    o.children = [];
    o.cmps = [];
  }
}
for (const c of Object.values(all)) {
  const o = objs[c.s.match(/m_GameObject: \{fileID: (\d+)/)?.[1]];
  if (!o) continue;
  o.cmps.push(c);
  if (['4', '224'].includes(c.key)) {
    tforms[c.id] = o;
    o.tf = c.id;
    o.pos = vec(c.s, 'm_LocalPosition');
    o.rot = vec(c.s, 'm_LocalRotation');
    o.scale = vec(c.s, 'm_LocalScale');
    o.father = c.s.match(/m_Father: \{fileID: (\d+)/)?.[1];
  }
  if (c.key === '33') o.mesh = c.s.match(/m_Mesh: \{fileID: ([-\d]+), guid: (\w+)/)?.slice(1);
  if (c.key === '23') o.mat = c.s.match(/m_Materials:\n  - \{fileID: ([-\d]+), guid: (\w+)/)?.slice(1);
}
const list = Object.values(objs);
for (const o of list) {
  if (tforms[o.father]) {
    o.parent = tforms[o.father];
    o.parent.children.push(o);
  }
}
function nodes(o) {
  return [o, ...o.children.flatMap(nodes)];
}
function asLine(o) {
  return [
    o.id,
    o.name,
    o.pos?.map((n) => +n.toFixed(3)).join(','),
    o.scale?.map((n) => +n.toFixed(3)).join(','),
    o.rot?.map((n) => +n.toFixed(3)).join(','),
    o.mesh?.[1].slice(0, 6),
    o.mat?.[1].slice(0, 6),
    o.enabled ? '' : 'disabled',
  ].join(' ');
}
function tree(o, max = 2, depth = 0) {
  if (!o) return;
  console.log(' '.repeat(depth) + asLine(o));
  if (depth < max) for (let c of o.children) tree(c, max, depth + 1);
}
module.exports = { vec, list, nodes, tree, objs, asLine, all, src, fs, path };
if (require.main === module) {
  const filter = RegExp(process.argv[4] || '^New Booth ');
  for (const o of list.filter((o) => filter.test(o.name))) tree(o, +(process.argv[5] || 0));
}
