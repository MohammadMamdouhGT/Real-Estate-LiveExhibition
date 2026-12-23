import { gateBusy } from './crowd.js';
import { makeArrival } from './arrival.js';
import * as T from '../vendor/three.module.js';
import { createPalms } from './district/palms.js';

import { tileFloor, surface } from './stone.js';
import { buildStands } from './stands.js';
const dark = 0x142329,
  brass = 0xce9657,
  led = 0xffdc9f,
  steel = 0x344044,
  ink = 0x12202a;
const exhibition = 'LIVE REAL ESTATE EXHIBITION';
function panel(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(c.getContext('2d'), w, h);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
function letters(text, sub, color = '#f7dba1', bg = '#112632') {
  return panel(1536, 288, (g, w, h) => {
    if (bg) {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#a48450';
      g.lineWidth = 5;
      g.strokeRect(10, 10, w - 20, h - 20);
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.font = '600 ' + (text.length > 21 ? 75 : 99) + 'px Manrope, Arial';
    g.letterSpacing = '9px';
    g.fillText(text, w / 2, sub ? 110 : 145, 1460);
    if (sub) {
      g.fillStyle = '#fbf9ec';
      g.font = sub === 'EXHIBITION' ? '700 55px Manrope, Arial' : '600 39px Manrope, Arial';
      g.letterSpacing = sub === 'EXHIBITION' ? '20px' : '10px';
      g.fillText(sub, w / 2, 211, 1400);
    }
  });
}
export function buildHall(scene, models, kiosks, camera) {
  const floor = tileFloor(scene);
  // The marble shader samples four textures. Let opaque furniture and booths
  // fill their depth first so hidden floor fragments can be discarded early.
  floor.renderOrder = 5;
  const batches = new Map(),
    o = new T.Object3D(),
    doors = [];
  const cube = new T.BoxGeometry(),
    rod = new T.CylinderGeometry(1, 1, 1, 20);
  const materials = {
    wood: surface('wood_table_001', 1),
    stone: surface('granite_tile_02', 2),
    metal: new T.MeshStandardMaterial({ metalness: 0.74, roughness: 0.28 }),
    matte: new T.MeshStandardMaterial({ metalness: 0.11, roughness: 0.66 }),
    light: new T.MeshBasicMaterial({ color: new T.Color(2.2, 2, 1.74) }),
    glass: new T.MeshStandardMaterial({
      transparent: true,
      opacity: 0.083,
      color: 0x8cb4bf,
      metalness: 0.31,
      roughness: 0.21,
      envMapIntensity: 0.26,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  };
  function box(x, y, z, w, h, l, c, kind = 'matte', angle = 0, geo = cube) {
    const key = kind + (geo === cube ? 'box' : 'rod');
    if (!batches.has(key)) batches.set(key, { m: materials[kind], geo, items: [] });
    o.position.set(x, y, z);
    o.rotation.set(0, angle, 0);
    o.scale.set(w, h, l);
    o.updateMatrix();
    batches.get(key).items.push([o.matrix.clone(), new T.Color(c)]);
  }
  function label(tex, x, y, z, w, h, angle = 0) {
    const m = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true, alphaTest: 0.05 }),
    );
    m.position.set(x, y, z);
    m.rotation.y = angle;
    scene.add(m);
    return m;
  }
  // Three long roof lights, stained timber baffles and bronze mullions.
  for (const [x, w] of [
    [-37.75, 34.5],
    [-8.5, 10],
    [8.5, 10],
    [37.75, 34.5],
  ]) {
    box(x, 13.45, -72, w, 0.64, 168, 0x18232c);
    for (let j = 0.24; j < w; j += 0.49) {
      box(x - w / 2 + j, 13.01, -72, 0.19, 0.35, 168, j % 3 < 1 ? 0x895d42 : 0x704731);
    }
  }
  for (const x of [-17, 0, 17]) {
    box(x, 13.6, -72, 7, 0.065, 168, 0xffffff, 'glass');
    for (const dx of [-3.51, -1.17, 1.17, 3.51]) {
      box(x + dx, 13.33, -72, 0.13, 0.36, 168, steel, 'metal');
      if (Math.abs(dx) > 3) box(x + dx, 12.87, -72, 0.103, 0.058, 168, led, 'light');
    }
    for (let z = -156; z <= 12; z += 3.5) box(x, 13.15, z, 7.08, 0.268, 0.135, steel, 'metal');
  }
  for (const side of [-1, 1]) {
    box(side * 54.98, 6.5, -72, 0.052, 13, 168, 0xffffff, 'glass');
    box(side * 54.95, 0.32, -72, 0.22, 0.64, 168, dark);
    for (let z = -156; z <= 12; z += 3.5) {
      box(side * 54.92, 6.53, z, 0.245, 13, 0.194, steel, 'metal');
      box(side * 54.77, 6.52, z, 0.062, 12.55, 0.095, brass, 'metal');
    }
    for (const h of [4.8, 9.6, 12.98]) box(side * 54.9, h, -72, 0.15, 0.162, 168, steel, 'metal');
  }
  for (let z = -155.65; z <= 12; z += 7) {
    for (const [x, w] of [
      [-37.75, 34.5],
      [-8.5, 10],
      [8.5, 10],
      [37.75, 34.5],
    ]) {
      box(x, 12.73, z, w, 0.25, 0.315, dark, 'metal');
      box(x, 12.584, z, w - 0.48, 0.052, 0.072, led, 'light');
      for (let i = 1; i < w; i += 3.45) {
        const px = x - w / 2 + i;
        box(px, 12.42, z, 0.154, 0.38, 0.154, ink, 'metal', 0, rod);
        box(px, 12.21, z, 0.136, 0.044, 0.136, 0xffedcf, 'light', 0, rod);
      }
    }
  }
  // Continuous warm rings set below the trusses. Each rests on four thin pendant wires.
  const rings = [3.05, 2.16, 1.27].map((r) => [
    new T.TorusGeometry(r, 0.085, 6, 72),
    new T.TorusGeometry(r, 0.057, 6, 72),
  ]);
  const rim = new T.MeshStandardMaterial({ color: brass, metalness: 0.82, roughness: 0.24 });
  for (const dz of [0, -84]) {
    const accent = dz ? 0x10363a : 0x152638;
    const sign = letters(
      dz ? 'HALL   02' : 'HALL   01',
      dz ? 'BOOTHS    20  –  38' : 'BOOTHS    01  –  19',
      '#f9dba6',
      dz ? '#0e3638' : '#13293a',
    );
    for (const x of [-17, 17, 0])
      for (const z0 of x ? [1, -17, -32, -51, -65] : [1, -36, -64]) {
        const z = z0 + dz;
        for (let j = 0; j < (x ? 2 : 3); j++) {
          const r = [3.05, 2.16, 1.27][j],
            y = (x ? 10.84 : 10.22) - j * 0.39;
          for (let k = 0; k < 2; k++) {
            const ring = new T.Mesh(rings[j][k], k ? materials.light : rim);
            ring.position.set(x, y - k * 0.078, z);
            ring.rotation.x = Math.PI / 2;
            scene.add(ring);
          }
          for (let i = 0; i < 4; i++) {
            const t = ((i + 0.5) * Math.PI) / 2;
            box(x + r * Math.cos(t), (13.28 + y) / 2, z + r * Math.sin(t), 0.018, 13.28 - y, 0.018, steel);
          }
        }
      }
    for (const x of [-17, 17]) {
      const z = dz - 8;
      box(x, 8.08, z, 6.52, 1.34, 0.16, accent);
      for (const dx of [-2.84, 2.84]) box(x + dx, 10.94, z, 0.033, 4.43, 0.033, brass, 'metal');
      for (const s of [-1, 1]) label(sign, x, 8.08, z + 0.088 * s, 6.46, 1.29, s === 1 ? 0 : Math.PI);
      box(x, 7.395, z, 6.46, 0.04, 0.144, led, 'light');
    }
  }
  // Glazed entry, shared portal and terrace exit.
  for (const z of [12, -72, -156]) {
    for (const side of [-1, 1]) {
      if (z === -72) {
        for (let i = 0; i < 13; i++) {
          const x = side * (5 + 4 * i);
          box(x, 6.53, z, 3.996, 13.06, 0.22, 0x39424a, 'stone');
          box(x - 1.91 * side, 6.53, z, 0.115, 13.06, 0.275, brass, 'metal');
          box(x + 1.89 * side, 6.53, z, 0.036, 13.06, 0.316, led, 'light');
        }
      } else {
        box(29 * side, 6.53, z, 52, 13.06, 0.088, 0xffffff, 'glass');
        for (let x = 3; x <= 55; x += 4) box(side * x, 6.57, z, 0.165, 13.14, 0.24, steel, 'metal');
      }
      box(29 * side, 0.26, z, 52, 0.52, 0.27, ink);
      for (let h of [4.84, 9.73, 13.04]) box(29 * side, h, z, 52, 0.17, 0.24, steel, 'metal');
      const door = new T.Group();
      scene.add(door);
      doors.push(door);
      for (const [w, h, x, y, m] of [
        [3, 4.66, 0, 2.35, materials.glass],
        [0.075, 4.71, -1.5 * side, 2.355, materials.metal],
        [3, 0.054, 0, 1.43, materials.light],
        [3, 0.026, 0, 1.34, materials.light],
      ]) {
        const part = new T.Mesh(new T.BoxGeometry(w, h, 0.068), m);
        part.position.set(x, y, 0);
        door.add(part);
      }
      door.position.set(1.5 * side, 0, z);
      box(3.18 * side, 2.38, z, 0.36, 4.76, 0.96, ink);
      box(3.11 * side, 2.42, z, 0.064, 4.84, 1.04, led, 'light');
      for (let j = 0; j < 17; j++)
        box((3.54 + j * 0.31) * side, 6.68, z, 0.153, 12.99, 0.58, 0xb69b7c, 'wood');
    }
    box(0, 9.57, z, 6, 7.12, 0.16, ink);
    box(0, 5.48, z, 7.04, 1.46, 0.97, ink);
    for (const facing of [-1, 1]) {
      const [title, sub] =
        z === -72
          ? facing > 0
            ? ['HALL   02', 'BOOTHS    20  –  38']
            : ['HALL   01', 'BOOTHS    01  –  19']
          : z === 12
            ? facing > 0
              ? ['HALL   01', exhibition]
              : ['GATE   1', 'MAIN EXIT']
            : facing > 0
              ? ['TERRACE', 'DOWNTOWN DUBAI']
              : ['HALL   02', exhibition];
      label(letters(title, sub), 0, 5.48, z + facing * 0.5, 6.77, 1.27, facing > 0 ? 0 : Math.PI);
    }
  }
  // Gate 1 and the tree-lined ceremonial approach.
  box(0, -0.055, 28, 7.35, 0.1, 32, 0xc7b899);
  box(0, 0.012, 24, 4.15, 0.024, 24, 0x8e1027);
  box(0, 5.37, 14, 17, 0.56, 5.8, dark, 'metal');
  box(0, 5.14, 16.91, 17, 0.072, 0.062, led, 'light');
  box(0, 7.45, 12.42, 14, 3.81, 0.46, dark, 'metal');
  label(letters('LIVE REAL ESTATE', 'EXHIBITION'), 0, 7.45, 12.68, 13.9, 2.61);
  label(letters('GATE   1', null, '#ffdc97', null), 0, 5.38, 16.94, 4.3, 0.68);
  for (const side of [-1, 1]) {
    for (const z of [13.1, 16.1]) {
      box(side * 7, 2.58, z, 1, 5.15, 0.98, ink);
      box(side * 6.54, 2.58, z + 0.51, 0.06, 5.1, 0.07, led, 'light');
    }
    box(side * 2.11, 0.041, 24, 0.037, 0.038, 24, led, 'light');
    for (let j = 0; j < 10; j++) {
      const z = 13.3 + 2.42 * j;
      box(2.13 * side, 0.067, z, 0.18, 0.11, 0.18, brass, 'metal', 0, rod);
      box(2.13 * side, 0.54, z, 0.035, 1, 0.035, brass, 'metal', 0, rod);
      box(2.13 * side, 1.028, z, 0.065, 0.09, 0.065, brass, 'metal', 0, rod);
    }
  }
  makeArrival(scene, box, rod, label, panel);
  createPalms(
    scene,
    [-1, 1].flatMap((s) =>
      [19, 27, 35].flatMap((z) => [5.7, 18.6, 30.6].map((x) => [s * x, z, x === 5.7 ? 5.6 : 7.2])),
    ),
  );
  // The promenade opens onto a panoramic observation deck.
  box(0, -0.051, -165, 46, 0.1, 18, 0xb6a799);
  box(0, 0.55, -173.7, 46, 1.1, 0.06, 0xffffff, 'glass');
  box(0, 1.12, -173.7, 46, 0.054, 0.09, brass, 'metal');
  for (let x = -23; x <= 23; x += 2) box(x, 0.55, -173.7, 0.045, 1.1, 0.044, steel, 'metal');
  for (let s of [-1, 1]) {
    box(s * 7, 0.32, -163, 4.6, 0.64, 0.85, 0x233138);
    box(s * 7, 0.66, -163, 4.7, 0.08, 0.92, 0xb78d57);
    box(s * 7, 0.52, -162.54, 4.4, 0.045, 0.02, led, 'light');
  }
  const stands = buildStands(scene, models, box, label, panel, materials, kiosks);
  for (const [key, { m, geo, items }] of batches) {
    const mesh = new T.InstancedMesh(geo, m, items.length);
    mesh.name = key;
    items.forEach(([mat, col], i) => {
      mesh.setMatrixAt(i, mat);
      mesh.setColorAt(i, col);
    });
    scene.add(mesh);
  }
  const doorOpen = new Map();
  return {
    floor,
    hit: stands.hit,
    animate(dt, p, visitor = p, onDoor) {
      floor.visible = p.z < 37 && p.z > -176 && p.y < 14;
      stands.update(p, camera);
      doors.forEach((door, i) => {
        const open =
          (Math.abs(visitor.z - door.position.z) < 5 && Math.abs(visitor.x) < 5) ||
          (Math.abs(door.position.z - 12) < 1 && gateBusy());
        if (open !== doorOpen.get(door.position.z)) {
          if (doorOpen.has(door.position.z) && Math.hypot(visitor.x, visitor.z - door.position.z) < 9)
            onDoor?.(open);
          doorOpen.set(door.position.z, open);
        }
        door.position.x = T.MathUtils.lerp(
          door.position.x,
          (i % 2 ? 1 : -1) * (open ? 4.55 : 1.5),
          1 - Math.exp(-dt * 7),
        );
      });
    },
  };
}
