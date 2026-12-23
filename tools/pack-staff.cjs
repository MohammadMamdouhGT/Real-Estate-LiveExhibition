// Optional offline import of the original reception GLBs and visitor color atlases.
// node tools/pack-staff.cjs "path/to/Unity/Assets"  (requires sharp)
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const assets = process.argv[2];
if (!assets) throw new Error('Pass the source Unity Assets directory');
const aligned = (n) => Math.ceil(n / 4) * 4;
const guests = path.join(__dirname, '../assets/guests');
function read(file) {
  const source = fs.readFileSync(file);
  const end = 20 + source.readUInt32LE(12);
  const gltf = JSON.parse(source.toString('utf8', 20, end));
  const bytes = source.subarray(end + 8, end + 8 + gltf.buffers[0].byteLength);
  return { gltf, bytes };
}
function baseImage(gltf) {
  const pbr = gltf.materials[0].pbrMetallicRoughness;
  return gltf.images[gltf.textures[pbr.baseColorTexture.index].source];
}
async function convert(sex) {
  const name = 'Meshy_AI_' + sex + '_guide_1_rigged_20261104_animated_unity_humanoid_All_animation.glb';
  const { gltf, bytes } = read(path.join(assets, name));
  // Generated/ExpoCrowd/GuideF and GuideM use only the base color, with a
  // 1024px Unity importer limit for Default, Android and iOS.
  const color = await sharp(path.join(assets, baseImage(gltf).uri))
    .resize({ width: 1024, withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toBuffer();
  gltf.materials[0].pbrMetallicRoughness = {
    baseColorTexture: { index: 0 },
    metallicFactor: 0,
    roughnessFactor: 0.82,
  };
  gltf.animations = gltf.animations.filter((a) => ['Walking', 'Stand_and_Chat'].includes(a.name));
  pack('staff-' + sex, gltf, bytes, color);
}

// Keep the crowd's existing optimized geometry, UVs, bind poses and clips.
// Its final buffer view holds the atlas. Replace only that view using the
// unmodified PNG referenced by the matching Unity rig.
const rigs = [
  'Saudi_Gentleman_Rig', 'Gentleman_Rig', 'Muslim_Gentlewoman_Ri', 'Gentlewoman_Style_Thr',
  'Gentleman_Two_Rig', 'Muslim_Gentlewoman_Tw', 'Gentleman_Style_Three', 'Non_Muslim_Gentlewoma',
];
function restoreAtlas(rig, index) {
  const source = path.join(assets, 'Exhibition Visitors', 'Meshy_AI_' + rig + '_All_Animations.glb');
  const original = read(source).gltf;
  const { gltf, bytes } = read(path.join(guests, index + '.glb'));
  const count = (g) => g.accessors[g.meshes[0].primitives[0].attributes.TEXCOORD_0].count;
  const atlas = gltf.bufferViews[baseImage(gltf).bufferView];
  if (count(gltf) !== count(original) || atlas !== gltf.bufferViews.at(-1) ||
      aligned(atlas.byteOffset + atlas.byteLength) !== aligned(bytes.length))
    throw Error('Unexpected visitor rig or atlas layout for ' + rig);
  const color = fs.readFileSync(path.resolve(path.dirname(source), baseImage(original).uri));
  gltf.bufferViews.pop();
  pack(index, gltf, bytes.subarray(0, atlas.byteOffset), color);
}
function pack(name, gltf, bytes, color) {
  const offset = aligned(bytes.length);
  const view = gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: color.length }) - 1;
  gltf.images = [{ bufferView: view, mimeType: 'image/png' }];
  gltf.textures = [{ source: 0 }];
  const length = aligned(offset + color.length);
  gltf.buffers[0].byteLength = length;
  const json = Buffer.from(JSON.stringify(gltf));
  const bin = 20 + aligned(json.length);
  const output = Buffer.alloc(bin + 8 + length);
  output.write('glTF');
  output.writeUInt32LE(2, 4);
  output.writeUInt32LE(output.length, 8);
  output.writeUInt32LE(aligned(json.length), 12);
  output.write('JSON', 16);
  json.copy(output, 20);
  output.fill(32, 20 + json.length, bin);
  output.writeUInt32LE(length, bin);
  output.write('BIN', bin + 4);
  bytes.copy(output, bin + 8);
  color.copy(output, bin + 8 + offset);
  const target = path.join(guests, name + '.glb');
  fs.writeFileSync(target, output);
  console.log(path.basename(target), output.length);
}
rigs.forEach(restoreAtlas);
Promise.all(['male', 'female'].map(convert)).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
