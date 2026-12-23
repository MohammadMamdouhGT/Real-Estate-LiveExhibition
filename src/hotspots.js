import * as T from '../vendor/three.module.js';
import { kioskLayout } from './kioskLayout.js';

// Authored coordinates in the five GLBs, before normalization. Width, height
// and depth follow the centre point. Each screen's Z sits just proud of its frame.
// Exclude the original kiosk boxes. Their replacement controls have dedicated
// targets and should never be obscured by a floating Projects badge.
const original = {
  1: {
    model: [[-0.35, 1.16, 0.55, 2.45, 1.98, 1.49]],
    projects: [
      [4.15, 2.39, 0.31, 0.96, 2.46, 0.09],
      [4.72, 2.45, -1.7, 0.085, 1.66, 2.8],
      [5.02, 2.43, -1.56, 0.085, 1.73, 2.7],
    ],
  },
  2: {
    model: [[0, 2.0, 0.55, 6.65, 3.73, 4.12]],
    projects: [
      [-5.1, 0.919, 4.43, 4.02, 1.59, 1.62],
      [-3.7, 1.17, -0.76, 0.92, 1.92, 0.47],
    ],
  },
  3: {
    model: [[-1.35, 1.26, 0, 4.43, 2.23, 3.02]],
    projects: [[3.92, 1.03, 3.15, 3.08, 1.71, 1.46]],
  },
  4: {
    model: [
      [-1.5, 1.2, 0.45, 2.7, 1.84, 1.61],
      [-2.38, 1, -1.84, 2.43, 1.41, 1.37],
    ],
    projects: [
      [2.72, 1.01, 2.28, 2.77, 1.43, 1.1],
      [0.77, 0.985, 2.25, 0.43, 1.41, 0.4],
      [-3.67, 2.53, -3.03, 1.56, 1.82, 0.1],
    ],
  },
  5: {
    model: [-4.55, -1.52, 1.52, 4.55].map((x, i) => [
      x,
      i === 1 ? 1.36 : 1.23,
      0.72,
      2.5,
      i === 1 ? 2.18 : 1.92,
      1.48,
    ]),
    projects: [
      ...[-1.13, 1.91, 4.94].map((x) => [x, 0.95, 2.57, 0.99, 1.32, 0.66]),
      [1.65, 2.66, -3.247, 1.45, 0.9, 0.05],
    ],
  },
};

// The supplemental series shares four miniature/desk layouts. Use the actual
// screen plane and its world transform as the source of sizing for every copy.
const layouts = [
  [
    [0.04, 1.3, 0.94, 3, 2.61, 1.68],
    [-3.18, 0.71, 1.29, 1.85, 1.42, 0.77],
  ],
  [
    [-0.29, 0.65, 1.06, 4.21, 1.31, 1.79],
    [3.18, 0.71, 1.27, 1.85, 1.42, 0.77],
  ],
  [
    [-0.05, 0.64, 0.78, 3.96, 1.27, 2.11],
    [-3.23, 0.71, 1.04, 1.91, 1.42, 0.93],
  ],
  [
    [-0.18, 0.87, 1.1, 3.45, 1.74, 1.66],
    [-3.16, 0.71, 1.16, 1.93, 1.42, 0.98],
  ],
];
const variants = [0, 1, 2, 3, 1, 0, 3, 2, 0];

function plate(kind, arabic) {
  const canvas = document.createElement('canvas');
  canvas.width = 416;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  ctx.beginPath();
  ctx.roundRect(3, 3, 410, 106, 54);
  ctx.fillStyle = '#0a1b28';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#eabd80';
  ctx.stroke();
  const cx = arabic ? 357 : 59;
  ctx.beginPath();
  ctx.arc(cx, 56, 39, 0, Math.PI * 2);
  ctx.fillStyle = '#ffdb9c';
  ctx.fill();
  ctx.save();
  ctx.translate(cx, 56);
  ctx.strokeStyle = '#15222b';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  if (kind === 'model') {
    ctx.beginPath();
    ctx.moveTo(0, 1);
    for (const [x, y] of [
      [-20, -10],
      [0, -22],
      [20, -10],
      [0, 1],
      [0, 23],
      [20, 11],
      [20, -10],
    ])
      ctx.lineTo(x, y);
    ctx.moveTo(0, 23);
    ctx.lineTo(-20, 11);
    ctx.lineTo(-20, -10);
    ctx.stroke();
  } else {
    ctx.strokeRect(-17, -20, 34, 40);
    ctx.beginPath();
    for (const y of [-9, 1, 11]) {
      ctx.moveTo(-8, y);
      ctx.lineTo(8, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#fff4e9';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 46px Manrope, Tahoma, Arial';
  const labels = { model: ['3D model', 'المجسّم'], projects: ['Projects', 'المشروعات'] };
  ctx.fillText(labels[kind][arabic ? 1 : 0], arabic ? 161 : 249, 57, 268);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    alphaTest: 0.15,
    toneMapped: false,
  });
}

export function createHotspots(scene, sites) {
  const hit = [],
    targets = sites.map(() => []),
    roots = [],
    groups = sites.map(() => []);
  const inert = new T.MeshBasicMaterial({ visible: false });
  const box = new T.BoxGeometry(),
    plane = new T.PlaneGeometry();
  function register(s, kind, center, width, height, depth, offset = 0, extra = {}) {
    const { x, y, z } = center;
    const target = { x, y, z, width, height, depth, yaw: s.a, kind, index: s.i, offset, ...extra };
    targets[s.i].push(target);
    const mesh = new T.Mesh(depth ? box : plane, inert);
    mesh.name = kind + ' · ' + s.number;
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth || 1);
    mesh.rotation.set(extra.pitch || 0, s.a, 0, 'YXZ');
    mesh.userData = { index: s.i, kind, target };
    mesh.updateMatrixWorld();
    // These stationary proxies are picked directly. Keeping them outside
    // the scene avoids visiting every invisible hit surface on every render.
    groups[s.i].push(mesh);
    hit.push(mesh);
  }
  for (const s of sites) {
    const stand = scene.getObjectByName('stand-' + s.i),
      node = stand.children[0];
    roots.push(stand);
    stand.updateWorldMatrix(true, true);
    const scale = node.getWorldScale(new T.Vector3());
    function local(kind, [x, y, z, w, h, d = 0], offset) {
      const pt = new T.Vector3(x, y, z).applyMatrix4(node.matrixWorld);
      register(s, kind, pt, w * Math.abs(scale.x), h * scale.y, d * scale.z, offset);
    }
    if (s.design <= 5) {
      for (const [kind, items] of Object.entries(original[s.design]))
        items.forEach((data, i) => local(kind, data, i));
    } else {
      const [model, desk] = layouts[variants[s.design - 6]];
      local('model', s.design === 11 || s.design === 14 ? [0.04, 0.965, 0.94, 3, 1.93, 1.68] : model, 0);
      local('projects', s.design === 6 ? [3.18, ...desk.slice(1)] : desk, 0);
    }
    const d = s.display;
    register(s, 'screen', d, d.width, d.height, 0);
    const { screen, button, frame } = kioskLayout(s);
    register(s, 'screen', screen, screen.width, screen.height, 0, 0, {
      kioskScreen: true, pitch: screen.pitch,
    });
    register(s, 'kiosk', button, button.width, button.height, 0, 0, {
      startExploring: true, pitch: button.pitch,
    });
    register(s, 'kiosk', frame, frame.width, frame.height, frame.depth, 0, { pitch: frame.pitch });
    register(s, 'kiosk', { ...s.kiosk, y: s.deckY + 0.34 }, 0.64, 0.68, 0.3);
    register(s, 'kiosk', { ...s.kiosk, y: s.deckY + 2.85 }, 1.3, 1.08, 0.47, 0, { sign: true });
    register(s, 'kiosk', { ...s.front(0.6, s.lanternSide), y: 4.57 }, 1.5, 1.86, 1.5, 0, { sign: true });
  }

  // Two pooled, depth-tested hints at most. The wall slideshow and kiosk
  // video have their own controls, so the hints never cover the photographs.
  const paints = Object.fromEntries(['model', 'projects'].map((k) => [k, [plate(k, false), plate(k, true)]]));
  const badges = Array.from({ length: 2 }, () => {
    const mesh = new T.Mesh(plane, paints.model[0]);
    mesh.visible = false;
    mesh.layers.disableAll();
    scene.add(mesh);
    return mesh;
  });
  const eye = new T.Vector3(),
    look = new T.Vector3(),
    aim = new T.Vector3();
  const candidate = [],
    projected = new T.Vector3(),
    seen = new Set();
  let current = -1,
    live = false;
  function update(camera, activeIndex, enabled, arabic, hideHints = false) {
    current = activeIndex;
    live = enabled;
    for (const b of badges) {
      b.visible = false;
      b.layers.disableAll();
    }
    if (!enabled) return;
    camera.updateMatrixWorld();
    camera.getWorldPosition(eye);
    camera.getWorldDirection(look);
    if (hideHints) return;
    candidate.length = 0;
    // Use only one stand when the visitor is in the public aisle.
    let chosen = activeIndex;
    if (chosen < 0) {
      let best = Infinity;
      for (const s of sites) {
        const dx = eye.x - s.x,
          dz = eye.z - s.z;
        const front = dx * s.nx + dz * s.nz,
          side = dx * s.nz - dz * s.nx;
        if (front < -0.9 || front > 4.35 || Math.abs(side) > s.width / 2 + 1.55) continue;
        const score = front + Math.abs(side) * 0.2 + 2 * (look.x * s.nx + look.z * s.nz);
        if (score < best) {
          best = score;
          chosen = s.i;
        }
      }
    }
    if (chosen < 0) return;
    for (const mesh of groups[chosen]) {
      const t = mesh.userData.target;
      if (sites[chosen].empty && t.kind === 'projects') continue;
      if (t.kind === 'screen' || t.kind === 'kiosk' || t.width < 0.12 || t.depth < 0.12) continue;
      aim.subVectors(mesh.position, eye);
      const distance = aim.length(),
        forward = aim.dot(look);
      if (distance > (t.kind === 'model' ? 8.6 : 5.8) || forward <= 0.2) continue;
      projected.copy(mesh.position).project(camera);
      if (Math.abs(projected.x) > 0.93 || Math.abs(projected.y) > 0.76) continue;
      // Move the label towards the camera to sit on the near side of the display case.
      const s = sites[chosen];
      const fx = Math.abs(aim.x * s.nz - aim.z * s.nx),
        fz = Math.abs(aim.x * s.nx + aim.z * s.nz);
      const frac =
        Math.min(
          t.width / Math.max(0.001, fx),
          t.depth / Math.max(0.001, fz),
          t.height / Math.max(0.001, Math.abs(aim.y)),
        ) * 0.5;
      const depth = forward * (1 - frac) * 0.865 - 0.05;
      if (depth < 0.25) continue;
      const rank = distance + Math.abs(projected.x) * 2 + Math.abs(projected.y);
      candidate.push({ mesh, t, rank, depth, x: projected.x, y: projected.y });
    }
    candidate.sort((a, b) => a.rank - b.rank);
    seen.clear();
    let count = 0;
    const ph = Math.min(33, innerWidth * 0.066);
    for (const c of candidate) {
      if (seen.has(c.t.kind)) continue;
      if (
        badges.some(
          (b) =>
            b.visible &&
            Math.abs(b.userData.u - c.x) * innerWidth < ph * 8.2 &&
            Math.abs(b.userData.v - c.y) * innerHeight < ph * 2.5,
        )
      )
        continue;
      const b = badges[count++];
      b.visible = true;
      b.layers.enable(0);
      b.material = paints[c.t.kind][arabic ? 1 : 0];
      b.userData = { ...c.mesh.userData, u: c.x, v: c.y };
      aim.subVectors(c.mesh.position, eye);
      b.position.copy(eye).addScaledVector(aim, c.depth / aim.dot(look));
      b.quaternion.copy(camera.quaternion);
      const h = (ph * 2 * c.depth) / (camera.projectionMatrix.elements[5] * innerHeight);
      b.scale.set((h * 416) / 112, h, 1);
      b.updateMatrixWorld();
      seen.add(c.t.kind);
      if (count === badges.length) break;
    }
  }

  // The screen and button sit on separate planes in front of the kiosk frame.
  // Occlusion is checked on demand, never for every frame.
  const occlusion = new T.Raycaster();
  function getHit(raycaster) {
    if (!live) return null;
    const list = current >= 0 ? groups[current] : hit;
    const picks = raycaster.intersectObjects(list, false);
    raycaster.intersectObjects(badges, false, picks);
    const first = picks[0];
    if (!first || first.distance > 16) return null;
    const { index, kind } = first.object.userData;
    const s = sites[index],
      eye = raycaster.ray.origin;
    if (s.hall !== (eye.z < -72 ? 2 : 1) || eye.z > 12 || eye.z < -156) return null;
    const front = (eye.x - s.x) * s.nx + (eye.z - s.z) * s.nz;
    if (current < 0 && front < -1.2 && kind !== 'kiosk') return null;
    occlusion.ray.copy(raycaster.ray);
    // Desk/miniature footprints may overlap a kiosk. Prefer a visible control
    // over those coarse boxes, but respect an actual mesh blocking the view.
    const kioskControl =
      (kind === 'model' || kind === 'projects') &&
      !badges.includes(first.object) &&
      picks.find(({ object, distance }) => {
        const t = object.userData.target;
        return t.index === index && distance <= 16 && (t.startExploring || t.kioskScreen);
      });
    // The space between miniature towers can reveal a wall display, too.
    const screen =
      kind === 'model' &&
      raycaster.ray.direction.y > 0.16 &&
      !badges.includes(first.object) &&
      picks.find(
        (p) => p.object.userData.kind === 'screen' && p.object.userData.index === index && p.distance <= 16,
      );
    const control = kioskControl || screen || first;
    occlusion.far = Math.max(0, control.distance - 0.075);
    const blockers = occlusion.intersectObject(roots[index], true);
    const blocker = blockers.find(({ object }) => object.visible && !object.material.transparent);
    if (blocker && blocker.distance < first.distance - 0.075) return null;
    return blocker ? first : control;
  }
  return { hit, targets, update, getHit };
}
