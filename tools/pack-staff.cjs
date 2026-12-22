// Optional offline conversion from the original reception GLBs and color atlases.
// node tools/pack-staff.cjs "path/to/Unity/Assets"  (requires sharp)
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const assets = process.argv[2];
if (!assets) throw new Error('Pass the source Unity Assets directory');
const aligned = (n) => Math.ceil(n / 4) * 4;
async function convert(sex) {
  const name = 'Meshy_AI_' + sex + '_guide_1_rigged_20261104_animated_unity_humanoid_All_animation.glb';
  const source = fs.readFileSync(path.join(assets, name));
  const end = 20 + source.readUInt32LE(12);
  const gltf = JSON.parse(source.toString('utf8', 20, end));
  const bytes = source.subarray(end + 8, end + 8 + gltf.buffers[0].byteLength);
  const pbr = gltf.materials[0].pbrMetallicRoughness;
  const image = gltf.images[gltf.textures[pbr.baseColorTexture.index].source];
  const color = await sharp(path.join(assets, image.uri))
    .resize({ width: 1024, withoutEnlargement: true })
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
  const offset = aligned(bytes.length);
  const view = gltf.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: color.length }) - 1;
  gltf.images = [{ bufferView: view, mimeType: 'image/jpeg' }];
  gltf.textures = [{ source: 0 }];
  gltf.materials[0].pbrMetallicRoughness = {
    baseColorTexture: { index: 0 },
    metallicFactor: 0,
    roughnessFactor: 0.82,
  };
  gltf.animations = gltf.animations.filter((a) => ['Walking', 'Stand_and_Chat'].includes(a.name));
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
  const target = path.join(__dirname, '../assets/guests/staff-' + sex + '.glb');
  fs.writeFileSync(target, output);
  console.log(path.basename(target), output.length);
}
Promise.all(['male', 'female'].map(convert)).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
