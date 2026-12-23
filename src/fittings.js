import * as T from '../vendor/three.module.js';
import { modelBytes } from './asset.js';
import { kioskScale as k } from './kioskLayout.js';

export async function loadKiosks() {
  const source = JSON.parse(new TextDecoder().decode(await modelBytes('booths/kiosks.bin.gz')));
  const materials = {
    'Graphite anodised housing': new T.MeshStandardMaterial({
      color: 0x203344,
      metalness: 0.57,
      roughness: 0.37,
    }),
    'Brushed champagne trim': new T.MeshStandardMaterial({
      color: 0xe3bd81,
      metalness: 0.78,
      roughness: 0.28,
    }),
    'Warm status light': new T.MeshBasicMaterial({ color: 0xffdf8d }),
    'Warm mineral stone': new T.MeshStandardMaterial({ color: 0xe6d7bd, roughness: 0.64 }),
    'Smoked walnut': new T.MeshStandardMaterial({ color: 0x6c4030, roughness: 0.6 }),
  };
  const templates = {};
  for (const [id, parts] of Object.entries(source)) {
    const model = new T.Group();
    for (const { name, pos, normal, idx } of parts) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
      // Mirroring Unity's Z axis reverses the winding of each face. Keep the
      // outward face visible so the screen and button sit on a solid fascia.
      for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
      g.setIndex(idx);
      g.scale(k, k, -k);
      const item = new T.Mesh(g, materials[name]);
      item.name = name;
      item.castShadow = true;
      model.add(item);
    }
    templates[id] = model;
  }
  return templates;
}

export function installDisplays(scene, s, part, kiosks) {
  const kiosk = kiosks[s.spec.id].clone();
  kiosk.position.set(s.kiosk.x, s.deckY, s.kiosk.z);
  kiosk.rotation.y = s.a;
  kiosk.name = 'Kiosk ' + s.number;
  scene.add(kiosk);
  const { side, y, dist, width: w, height: h } = s.display;
  const graphite = 0x17242f;
  part(side, y, dist - 0.105, w + 0.19, h + 0.23, 0.17, graphite, 'metal');
  part(side, y, dist - 0.039, w + 0.09, h + 0.09, 0.055, 0xc3ac8a, 'metal');
  part(side, y, dist - 0.012, w + 0.035, h + 0.035, 0.018, 0x060c12);
  // Unity uses pairs of uprights behind the free-standing wall screens.
  if ([2, 3, 5].includes(s.design)) {
    for (const dir of [-1, 1]) {
      const x = side + dir * w * 0.37;
      part(x, (y + s.deckY) / 2, dist - 0.235, 0.11, y - s.deckY, 0.14, graphite, 'metal');
      part(x, s.deckY + 0.029, dist - 0.235, 0.58, 0.058, 0.46, graphite, 'metal');
    }
  }
}
