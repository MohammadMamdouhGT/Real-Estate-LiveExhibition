import * as T from '../vendor/three.module.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { asset } from './asset.js';

const names = [
  'Residential Towers',
  'Villa Community',
  'Coastal Residences',
  'Business District',
  'Wave Canopy',
  'Stone Arcade',
  'Stepped Terraces',
  'Folded Roof',
  'Illuminated Rotunda',
];
const category = (name) =>
  name === 'ModelDetail'
    ? 'near'
    : name === 'ModelFar'
      ? 'far'
      : name.includes('Glass')
        ? 'glass'
        : name.includes('Lighting')
          ? 'glow'
          : name === 'Trim'
            ? 'trim'
            : 'atlas';

function signTexture(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 160;
  const c = canvas.getContext('2d');
  c.fillStyle = '#102432';
  c.fillRect(0, 0, 1536, 160);
  c.strokeStyle = '#ceaa76';
  c.lineWidth = 5;
  c.strokeRect(6, 6, 1524, 148);
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  c.fillStyle = '#ffe5be';
  c.font = '600 78px Manrope,Arial';
  c.letterSpacing = '9px';
  c.fillText(name.toUpperCase(), 768, 86, 1450);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function display(group, id, x, y, z, w, h, depth, map, metal) {
  const frame = new T.Mesh(new T.BoxGeometry(w, h, depth), metal);
  frame.position.set(x, y, z);
  group.add(frame);
  const object = new T.Mesh(
    new T.PlaneGeometry(w - 0.045, h - 0.045),
    new T.MeshBasicMaterial({ map, toneMapped: false, alphaTest: 0.3 }),
  );
  object.position.set(x, y, z + depth / 2 + 0.008);
  object.name = id;
  group.add(object);
}
export async function loadDesigns() {
  const loader = new T.TextureLoader();
  const [response, atlas] = await Promise.all([
    fetch(asset('designs/series.bin.gz')),
    loader.loadAsync(asset('designs/atlas.png')),
  ]);
  if (!response.ok) throw Error('Missing local designs');
  const raw = await response.blob(),
    sig = new Uint8Array(await raw.slice(0, 2).arrayBuffer());
  const buf =
    sig[0] === 31 && sig[1] === 139
      ? await new Response(raw.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      : await raw.arrayBuffer();
  const headerSize = new DataView(buf).getUint32(0, true);
  const { geometries, items } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, headerSize)));
  const offset = 4 + Math.ceil(headerSize / 4) * 4;
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.anisotropy = 4;
  const regular = new T.MeshStandardMaterial({
    map: atlas,
    roughness: 0.52,
    metalness: 0.072,
    side: T.DoubleSide,
  });
  const paints = {
    atlas: regular,
    near: regular,
    far: regular,
    glass: new T.MeshStandardMaterial({
      color: 0x82bfd7,
      roughness: 0.12,
      metalness: 0.35,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: T.DoubleSide,
    }),
    glow: new T.MeshBasicMaterial({ color: new T.Color(2.6, 1.82, 0.885), side: T.DoubleSide }),
    trim: new T.MeshStandardMaterial({
      color: 0xd9ad75,
      roughness: 0.26,
      metalness: 0.7,
      side: T.DoubleSide,
    }),
  };
  return items.map(({ id, parts, mask }) => {
    const root = new T.Group(),
      shell = new T.Group(),
      name = names[id - 6];
    const groups = {},
      bindings = {},
      nearFar = new T.LOD();
    root.name = name;
    root.add(shell);
    const k = 14 / 9;
    shell.scale.set(-k, k, k);
    shell.position.set(0, 0.151 * k, -3.2 * k);
    let height = 0;
    for (const { ref, name: part, scale, pos, rot } of parts) {
      if (!ref) {
        bindings[part] = { pos, scale };
        continue;
      }
      if (id === 6) {
        if (part === 'ModelDetail' || part === 'ModelFar') {
          scale[1] = 0.57;
          pos[1] = 0.0938;
        }
        if (part === 'Reception' || part === 'DeskLighting') pos[0] = 6.23;
      }
      const meta = geometries[ref],
        g = new T.BufferGeometry();
      const p = new Float32Array(buf, offset + meta.pos, meta.v * 3).slice();
      const n = new Int16Array(buf, offset + meta.normal, meta.v * 3).slice();
      const uv = new Uint16Array(buf, offset + meta.uv, meta.v * 2);
      const idx = new Uint16Array(buf, offset + meta.idx, meta.t);
      g.setAttribute('position', new T.BufferAttribute(p, 3));
      g.setAttribute('normal', new T.BufferAttribute(n, 3, true));
      g.setAttribute('uv', new T.BufferAttribute(uv, 2, true));
      g.setIndex(new T.BufferAttribute(idx, 1));
      g.applyMatrix4(
        new T.Matrix4().compose(new T.Vector3(...pos), new T.Quaternion(...rot), new T.Vector3(...scale)),
      );
      for (let i = 1; i < p.length; i += 3) {
        height = Math.max(height, p[i]);
        p[i] = Math.max(-0.151, p[i]);
      }
      (groups[category(part)] ??= []).push(g);
    }
    for (const [mat, geos] of Object.entries(groups)) {
      const mesh = new T.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], paints[mat]);
      mesh.name = mat;
      mesh.receiveShadow = true;
      mesh.castShadow = mat === 'atlas' || mat === 'trim';
      if (mat === 'near' || mat === 'far') nearFar.addLevel(mesh, mat === 'near' ? 0 : 26, 0.075);
      else shell.add(mesh);
    }
    shell.add(nearFar);
    const { pos, scale } = bindings.Company_Fascia;
    display(shell, 'brand', pos[0], pos[1], pos[2] + 0.045, ...scale, signTexture(name), paints.trim);
    const rgba = new Uint8Array(256 * 192 * 4);
    const shadows = new Uint8Array(buf, mask + offset, 256 * 192);
    for (let i = 0; i < shadows.length; i++) {
      rgba[i * 4 + 3] = shadows[i];
    }
    const shadowMap = new T.DataTexture(rgba, 256, 192);
    shadowMap.magFilter = shadowMap.minFilter = T.LinearFilter;
    shadowMap.flipY = true;
    shadowMap.needsUpdate = true;
    const shadow = new T.Mesh(
      new T.PlaneGeometry(9, 6.4),
      new T.MeshBasicMaterial({
        map: shadowMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.66,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -3,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.006;
    shadow.name = 'contact shade';
    shell.add(shadow);
    return { root, name, width: 14, depth: 6.4 * k, height: (height + 0.151) * k, floor: 0.151 * k };
  });
}
