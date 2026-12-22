// Optional read-only player packer. Run with node tools/players.mjs "<Unity project directory>".
// Rebuilds deterministic standalone GLBs from the supplied model files, portraits and clips.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const assets = path.resolve(process.argv[2], 'Assets');
const destination = fileURLToPath(new URL('../assets/players/', import.meta.url));
const read = (file) => fs.readFileSync(path.join(assets, file));
const art = 'Art/PlayerCharacters/';
const names = [
  ['Delegate', 'Rigged_Exhibition_Vis'],
  ['Gentleman', 'gentleman_player_rig'],
  ['Khalid', 'Saudi_Gentleman_Rig'],
  ['Youssef', 'Gentleman_Style_Three'],
  ['Salma', 'Muslim_Gentlewoman_Tw'],
  ['Nour', 'Gentlewoman_Style_Thr'],
  ['Mariam', 'Muslim_Gentlewoman_Ri'],
];
const idle = 'Short_Breathe_and_Look_Around';
const walk = 'Walking';

function smoothNormals(vertex, normals) {
  const source = normals.slice();
  const groups = new Map();
  for (let i = 0; i < vertex.length; i += 3) {
    const key = Array.from(vertex.subarray(i, i + 3), (v) => Math.round(v * 10000)).join('/');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  }
  for (const group of groups.values()) {
    for (const a of group) {
      let x = 0,
        y = 0,
        z = 0;
      for (const b of group) {
        if (source[a] * source[b] + source[a + 1] * source[b + 1] + source[a + 2] * source[b + 2] > 0.34) {
          x += source[b];
          y += source[b + 1];
          z += source[b + 2];
        }
      }
      const length = Math.hypot(x, y, z);
      if (length > 0.01) normals.set([x / length, y / length, z / length], a);
    }
  }
}

// Keep the Unity-generated player badges separate from the shared crowd rig.
// Their chest-local coordinates and joint weights bind to the selected player's skeleton.
function visitorPass(fit) {
  const yaml = read('Resources/VisitorPasses/' + fit + '.asset').toString();
  const vertices = Number(yaml.match(/m_VertexCount: (\d+)/)[1]);
  const data = Buffer.from(yaml.match(/_typelessdata: ([\da-f]+)/)[1], 'hex');
  const faces = Buffer.from(yaml.match(/m_IndexBuffer: ([\da-f]+)/)[1], 'hex');
  if (data.length !== vertices * 64) throw Error('Unexpected pass streams');
  const pos = [],
    uv = [],
    joint = [],
    weight = [],
    index = [];
  for (let v = 0; v < vertices; v++) {
    const p = v * 24,
      t = vertices * 24 + v * 8,
      skin = vertices * 32 + v * 32;
    pos.push(-data.readFloatLE(p), data.readFloatLE(p + 4), data.readFloatLE(p + 8));
    uv.push(data.readFloatLE(t) / 3, 1 - data.readFloatLE(t + 4));
    for (let j = 0; j < 4; j++) {
      weight.push(data.readFloatLE(skin + 4 * j));
      joint.push(data.readUInt32LE(skin + 16 + 4 * j));
    }
  }
  for (let i = 0; i < faces.length; i += 6)
    index.push(faces.readUInt16LE(i), faces.readUInt16LE(i + 4), faces.readUInt16LE(i + 2));
  const print = read('Generated/EntranceArrival/Exhibition lanyard passes.png').toString('base64');
  return { pos, uv, joint, weight, index, print };
}

function build(name, source) {
  const generated = name === 'Delegate' || name === 'Gentleman';
  const id = name === 'Delegate' ? 'adam' : name.toLowerCase();
  const file = generated
    ? 'Art/VisitorRigs/Meshy_AI_' + source + '_Walking.glb'
    : 'Exhibition Visitors/Meshy_AI_' + source + '_All_Animations.glb';
  const raw = read(file);
  const end = 20 + raw.readUInt32LE(12);
  const g = JSON.parse(raw.toString('utf8', 20, end));
  const data = raw.subarray(end + 8, end + 8 + g.buffers[0].byteLength);
  const blocks = [data];
  let size = data.length;
  const pad = () => {
    const count = (4 - (size % 4)) % 4;
    blocks.push(Buffer.alloc(count));
    size += count;
  };
  function append(bytes) {
    pad();
    const index = g.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: bytes.length }) - 1;
    blocks.push(bytes);
    size += bytes.length;
    return index;
  }
  function accessor(values, type) {
    const floats = new Float32Array(values);
    if (!floats.every(Number.isFinite)) throw Error('Invalid curve data');
    const bufferView = append(Buffer.from(floats.buffer));
    const count = floats.length / (type === 'SCALAR' ? 1 : type === 'VEC3' ? 3 : 4);
    const bounds = type === 'SCALAR' ? { min: [floats[0]], max: [floats.at(-1)] } : {};
    return g.accessors.push({ bufferView, count, type, componentType: 5126, ...bounds }) - 1;
  }
  function attribute(kind) {
    const a = g.accessors[g.meshes[0].primitives[0].attributes[kind]],
      view = g.bufferViews[a.bufferView];
    if (a.byteOffset || view.byteStride || a.componentType !== 5126)
      throw Error('Expected packed float attributes');
    return new Float32Array(data.buffer, data.byteOffset + (view.byteOffset || 0), view.byteLength / 4);
  }
  if (name === 'Youssef') {
    // The player-specific jacket coordinates use Unity's bottom-left UV origin.
    const buffer = read(art + 'Youssef_OutfitUV.asset');
    const uv = attribute('TEXCOORD_0');
    const start = buffer.length - uv.byteLength;
    if (buffer.readUInt32LE(start - 4) !== uv.length / 2) throw Error('Player UV asset layout changed');
    for (let i = 0; i < uv.length; i += 2) {
      uv[i] = buffer.readFloatLE(start + 4 * i);
      uv[i + 1] = 1 - buffer.readFloatLE(start + 4 * i + 4);
    }
  }
  smoothNormals(attribute('POSITION'), attribute('NORMAL'));

  // The importer reflects X. Undo that basis change on keyed local translations
  // and quaternions so that the authored Unity clips use the exact source skeleton.
  function clip(filename, name) {
    const yaml = read(filename).toString().replaceAll('\r', '');
    const channels = [],
      samplers = [];
    for (const section of ['Rotation', 'Position']) {
      const start = yaml.indexOf('  m_' + section + 'Curves:\n');
      if (start === -1) continue;
      const body = yaml.slice(start, yaml.indexOf('\n  m_', start + 1));
      for (const block of body.split('  - curve:\n').slice(1)) {
        const bone = block
          .match(/\n    path: (.+)/)[1]
          .trim()
          .split('/')
          .at(-1);
        const node = g.nodes.findIndex((n) => n.name === bone);
        if (node < 0) throw Error('Unknown bone ' + bone);
        const times = [],
          values = [];
        const rotation = section === 'Rotation';
        for (const match of block.matchAll(/\n        time: (.+)\n        value: \{(.+?)\}/g)) {
          const components = match[2].split(',').map((pair) => Number(pair.split(':')[1]));
          const [x, y, z, w] = components;
          const next = rotation ? [x, -y, -z, w] : [-x, y, z];
          if (rotation && values.length && values.slice(-4).reduce((d, v, i) => d + v * next[i], 0) < 0) {
            for (let i = 0; i < 4; i++) next[i] *= -1;
          }
          if (times.length && +match[1] <= times.at(-1)) throw Error('Non-monotonic sequence ' + bone);
          times.push(+match[1]);
          values.push(...next);
        }
        if (!times.length) throw Error('Empty curve ' + bone);
        const sampler =
          samplers.push({
            input: accessor(times, 'SCALAR'),
            output: accessor(values, rotation ? 'VEC4' : 'VEC3'),
          }) - 1;
        channels.push({ target: { node, path: rotation ? 'rotation' : 'translation' }, sampler });
      }
    }
    if (channels.length < 20) throw Error('Incomplete clip ' + filename);
    return { name, channels, samplers };
  }
  if (generated) {
    const prefix = 'Generated/ExpoCrowd/' + name;
    g.animations = [clip(prefix + '_Idle.anim', idle), clip(prefix + '_Walk.anim', walk)];
  } else {
    const original = (type) => g.animations.find((a) => a.name === type);
    g.animations = [
      original(idle),
      name === 'Salma' ? original(walk) : clip(art + name + '_Walking.anim', walk),
    ];
  }
  const image = read(path.join(path.dirname(file), g.images[0].uri));
  const fit = { Delegate: 'Pocket-13160', Khalid: '14493', Youssef: '12661' }[name];
  if (fit) g.extras = { ...g.extras, visitorPass: visitorPass(fit) };
  g.images = [{ mimeType: 'image/png', bufferView: append(image) }];
  g.textures = [{ source: 0 }];
  g.materials = [
    { pbrMetallicRoughness: { baseColorTexture: { index: 0 }, roughnessFactor: 0.76, metallicFactor: 0 } },
  ];
  delete g.extensionsUsed;
  delete g.extensionsRequired;
  pad();
  g.buffers = [{ byteLength: size }];
  const json = Buffer.from(JSON.stringify(g));
  const aligned = (json.length + 3) & ~3;
  const head = Buffer.alloc(20);
  head.write('glTF');
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + aligned + size, 8);
  head.writeUInt32LE(aligned, 12);
  head.write('JSON', 16);
  const body = Buffer.alloc(8);
  body.writeUInt32LE(size);
  body.write('BIN', 4);
  const output = Buffer.concat([head, json, Buffer.alloc(aligned - json.length, 32), body, ...blocks]);
  fs.writeFileSync(path.join(destination, id + '.glb'), output);
  if (name !== 'Gentleman')
    fs.writeFileSync(path.join(destination, id + '.png'), read(art + name + '_Portrait.png'));
  console.log(
    id,
    output.length,
    g.animations.map((a) => a.channels.length),
  );
}
fs.mkdirSync(destination, { recursive: true });
for (const [name, model] of names) build(name, model);
