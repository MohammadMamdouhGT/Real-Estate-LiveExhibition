import * as T from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { asset } from './asset.js';

const gallery = ['Marina', 'Aurelia', 'Meridian', 'Azure', 'Coastal', 'Forum'];
const platformHeights = [0.22, 0.19, 0.15, 0.28, 0.29, 0.21];

function prepareMaterial(m) {
  // The source models include unlit screens, backlit lettering and lamp diffusers.
  // Preserve the encoded light colours and tune the output for filmic exposure.
  m.color.multiplyScalar(0.75);
  if (m.map) m.map.anisotropy = 4;
  if (m.emissiveMap) m.emissiveMap.anisotropy = 4;
  if (
    /photograph|image|presentation|LED display|floor plan|architectural masterplan/i.test(m.name) &&
    m.map
  ) {
    m.emissiveMap = m.map;
    m.emissive.setRGB(0.34, 0.34, 0.34);
    m.emissiveIntensity = 1;
    m.roughness = 0.42;
    m.metalness = 0.02;
  } else if (/brass|champagne|aluminium|bronze/i.test(m.name)) {
    m.metalness = 0.73;
    m.roughness = 0.275;
    m.envMapIntensity = 1.38;
  } else if (/glazing|water|lagoon/i.test(m.name)) {
    m.roughness = 0.135;
    m.metalness = 0.37;
    m.envMapIntensity = 1.2;
  } else if (/LED|diffuser|luminous trim|aqua light/i.test(m.name)) {
    m.emissiveIntensity = Math.max(1.65, Math.min(m.emissiveIntensity, 3.25));
  }
}

async function loadModel(id, index) {
  const r = await fetch(asset('booths/' + id + '.glb.gz'));
  if (!r.ok) throw new Error('Missing pavilion ' + id);
  const file = await r.blob();
  const signature = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  const raw =
    signature[0] === 31 && signature[1] === 139
      ? await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      : await file.arrayBuffer();
  const { scene } = await new GLTFLoader().parseAsync(raw, '');
  scene.traverse((o) => {
    if (o.isMesh) {
      prepareMaterial(o.material);
      o.receiveShadow = true;
    }
  });
  const box = new T.Box3().setFromObject(scene),
    size = box.getSize(new T.Vector3());
  const k = (index === 5 ? 20 : 14) / size.x;
  scene.scale.setScalar(k);
  scene.position.set(-(box.min.x + box.max.x) * k * 0.5, -box.min.y * k, -box.max.z * k);
  const root = new T.Group(),
    name = index === 5 ? 'Gallery Forum' : id;
  root.name = name;
  root.add(scene);
  const width = size.x * k,
    depth = size.z * k,
    height = size.y * k,
    floor = platformHeights[index] * k;
  const alpha = await new T.TextureLoader().loadAsync(asset('booths/' + id + '.png'));
  const shadows = new T.Mesh(
    new T.PlaneGeometry(width, depth),
    new T.MeshBasicMaterial({
      color: 0x1c1310,
      alphaMap: alpha,
      depthWrite: false,
      transparent: true,
      opacity: 0.58,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
  );
  shadows.rotation.x = -Math.PI / 2;
  shadows.position.set(0, floor + 0.012, -depth / 2);
  root.add(shadows);
  return { root, name, width, depth, height, floor };
}

export async function loadPavilions() {
  return Promise.all(gallery.map(loadModel));
}
