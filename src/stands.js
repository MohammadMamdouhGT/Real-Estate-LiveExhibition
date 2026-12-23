import { installDisplays } from './fittings.js';
import * as T from '../vendor/three.module.js';
import { buildings, sites } from './sites.js';
import { asset } from './asset.js';
import { isCompact } from './quality.js';

const night = 0x132932,
  ink = 0x0c191f,
  brass = 0xd6ae72,
  warm = 0xffe1ab;
const lantern = [222, 6, 284, 344];
function paint(ctx, s, pic) {
  const gx = ((s.n - 1) % 4) * 512,
    gy = Math.floor((s.n - 1) / 4) * 512;
  ctx.save();
  ctx.translate(gx, gy);
  const rect = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  function line(str, x, y, size, width, color = '#ffffff', weight = 600) {
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px Manrope, Arial';
    ctx.fillText(str, x, y, width);
  }
  function logo(x, y, w, h) {
    if (!pic) {
      line(s.name, x + w / 2, y + h / 2, 23, w - 10, '#152733');
      return;
    }
    const aspect = pic.width / pic.height;
    const height = Math.min(h, w / aspect),
      width = height * aspect;
    ctx.drawImage(pic, 1, 1, 1, 1, x, y, w, h);
    ctx.drawImage(pic, x + (w - width) * 0.5, y + (h - height) * 0.5, width, height);
  }
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const gold = '#edce97',
    dark = '#10232e',
    cream = '#fff8e9';
  rect(0, 0, 218, 420, dark);
  line('LIVE REAL ESTATE', 110, 12, 15, 194, gold, 800);
  line('EXHIBITION', 110, 28, 12, 194, cream, 600);
  rect(6, 38, 208, 118, '#0a141c');
  line(s.number, 110, 205, 51, 150, gold, 500);
  const words = s.name.split(' '),
    rows = [];
  ctx.font = '700 17px Manrope, Arial';
  let row = '';
  for (const word of words) {
    if (row && ctx.measureText(row + ' ' + word).width > 188) {
      rows.push(row);
      row = '';
    }
    row += (row ? ' ' : '') + word;
  }
  rows.push(row);
  rows
    .slice(0, 5)
    .forEach((word, i) =>
      line(word, 110, 278 + (i - (Math.min(5, rows.length) - 1) / 2) * 21, 17, 188, cream, 700),
    );
  rect(220, 0, 292, 354, dark);
  rect(222, 6, 284, 225, '#ffffff');
  logo(222, 6, 284, 225);
  rect(222, 231, 284, 3, gold);
  line(s.number, 317, 291, 84, 141, gold, 600);
  rect(390, 258, 1, 65, '#8f784f');
  line('HALL', 448, 273, 20, 87, cream, 500);
  line('0' + s.hall, 448, 307, 31, 88, cream, 600);
  rect(0, 425, 512, 87, dark);
  ctx.letterSpacing = '2px';
  line(s.name.toUpperCase(), 256, 469, 48, 474, cream, 600);
  ctx.restore();
}

// One shared texture and a single set of sign faces per hall. Give every face
// its own outward-facing UVs so artwork reads correctly from all four aisles.
function signsForHall(scene, hall, panel) {
  const scale = isCompact() ? 0.5 : 1;
  const tex = panel(2048 * scale, 2560 * scale, (ctx) => ctx.scale(scale, scale));
  tex.anisotropy = 4;
  const ctx = tex.image.getContext('2d');
  // Keep the placeholder labels usable while logos arrive. Coalesce completions
  // so a burst of downloads doesn't upload the full atlas every frame.
  let uploadPending = false;
  for (const s of sites) {
    if (s.hall !== hall) continue;
    paint(ctx, s, null);
    if (!s.logo) continue;
    const img = new Image();
    img.src = asset(s.logo);
    img.decode().then(() => {
      if (!img.width || !img.height) return;
      paint(ctx, s, img);
      if (uploadPending) return;
      uploadPending = true;
      setTimeout(() => {
        tex.needsUpdate = true;
        uploadPending = false;
      }, 100);
    }, () => {});
  }
  const faces = [],
    uv = [],
    indices = [];
  const material = new T.MeshBasicMaterial({ map: tex, toneMapped: false });
  function region(s, [left, top, w, h]) {
    return [
      (left + 512 * ((s.n - 1) % 4)) / 2048,
      1 - (top + h + 512 * Math.floor((s.n - 1) / 4)) / 2560,
      w / 2048,
      h / 2560,
    ];
  }
  return {
    face(s, tile, x, y, z, w, h, a) {
      const [u, v, du, dv] = region(s, tile);
      const b = faces.length / 3;
      for (const [i, j] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ]) {
        faces.push(x + Math.cos(a) * w * (i - 0.5), y + h * (j - 0.5), z - Math.sin(a) * w * (i - 0.5));
        uv.push(u + i * du, v + j * dv);
      }
      indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
    },
    finish() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(faces, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(indices);
      const m = new T.Mesh(g, material);
      m.name = 'Hall ' + hall + ' • developer signs';
      scene.add(m);
    },
  };
}

// On distant GLBs collapse subpixel bevels and lettering on the same grid.
// Original material boundaries, normals, textures, full silhouettes and the
// close-up meshes are kept. Each model has only one shared distant geometry.
function distanceGeometry(mesh, cache) {
  const src = mesh.geometry,
    p = src.attributes.position;
  if (!src.index || src.index.count < 3600 || !(p.array instanceof Int16Array)) return;
  if (cache.has(src)) return cache.get(src);
  const pos = p.clone(),
    grid = Math.max(1, Math.round(0.037 / mesh.scale.x));
  for (let i = 0; i < pos.array.length; i++)
    pos.array[i] = Math.max(-32768, Math.min(32767, Math.round(pos.array[i] / grid) * grid));
  const a = pos.array,
    source = src.index.array,
    idx = new source.constructor(source.length);
  const same = (p, q) => a[p] === a[q] && a[p + 1] === a[q + 1] && a[p + 2] === a[q + 2];
  let count = 0;
  for (let i = 0; i < source.length; i += 3) {
    const x = source[i] * 3,
      y = source[i + 1] * 3,
      z = source[i + 2] * 3;
    if (same(x, y) || same(y, z) || same(z, x)) continue;
    idx[count++] = source[i];
    idx[count++] = source[i + 1];
    idx[count++] = source[i + 2];
  }
  if (count > source.length * 0.88) {
    cache.set(src, null);
    return;
  }
  const g = new T.BufferGeometry();
  for (const [key, attr] of Object.entries(src.attributes))
    g.setAttribute(key, key === 'position' ? pos : attr);
  g.setIndex(new T.BufferAttribute(idx.slice(0, count), 1));
  cache.set(src, g);
  return g;
}

export function buildStands(scene, models, box, label, panel, materials, kiosks) {
  const sections = [],
    hit = [],
    cache = new Map();
  const frustum = new T.Frustum(), projection = new T.Matrix4();
  const signs = [null, signsForHall(scene, 1, panel), signsForHall(scene, 2, panel)];
  const hidden = new T.MeshBasicMaterial({ visible: false }),
    cube = new T.BoxGeometry();
  for (const s of buildings) {
    const model = models[s.design - 1],
      root = model.root.clone();
    const sx = s.width / model.width,
      sz = s.depth / model.depth;
    // The source prefabs scale in plan and keep a fixed human-scale vertical axis.
    const sy =
      s.design >= 6 && s.design <= 14 ? 1.0272 / (14 / 9) : Math.min((sx + sz) * 0.5, 10.79 / model.height);
    const h = model.height * sy;
    root.position.set(s.x, s.n === 20 ? 0.006 : s.deckY - model.floor * sy, s.z);
    root.rotation.y = s.a;
    root.scale.set(sx, sy, sz);
    root.name = 'stand-' + s.i;
    const details = [];
    root.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const far = distanceGeometry(mesh, cache);
      if (far) details.push({ mesh, near: mesh.geometry, far });
    });
    scene.add(root);
    // A fixed booth never changes transform. Bake its matrices once, including
    // both model-detail levels. Bounds include the far mesh's rounded vertices.
    root.updateWorldMatrix(true, true);
    const bounds = new T.Box3().setFromObject(root);
    for (const { mesh, far } of details) {
      if (!far.boundingBox) far.computeBoundingBox();
      bounds.union(far.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
    }
    root.traverse((node) => {
      node.matrixAutoUpdate = false;
      node.matrixWorldAutoUpdate = false;
    });
    sections.push({ root, bounds, hall: s.hall, x: s.rect.x, z: s.rect.z, details, low: false });
    function part(side, y, front, w, height, d, color, kind = 'matte') {
      const q = s.front(front, side);
      box(q.x, y, q.z, w, height, d, color, kind, s.a);
    }
    part(0, s.deckY * 0.55, 0.014, s.width - 0.1, 0.026, 0.027, warm, 'light');
    if (s.n === 20) {
      // Block clicks on booths beyond the forum walls.
      const blocker = new T.Mesh(cube, hidden);
      blocker.position.set(s.rect.x, h / 2, s.rect.z);
      blocker.scale.set(s.width, h, s.depth);
      scene.add(blocker);
      hit.push(blocker);
      continue;
    }
    const art = signs[s.hall];
    const brand = root.getObjectByName('brand');
    if (brand) brand.visible = false;
    installDisplays(scene, s, part, kiosks);
    const side = s.lanternSide;
    const { x, z } = s.front(0.6, side);
    const target = (x, y, z, w, height, d) => {
      const t = new T.Mesh(cube, hidden);
      t.position.set(x, y, z);
      t.scale.set(w, height, d);
      t.rotation.y = s.a;
      t.userData.index = s.i;
      scene.add(t);
      hit.push(t);
    };
    target(s.rect.x, h * 0.5, s.rect.z, s.width, h, s.depth);
    target(s.kiosk.x, s.deckY + 1.2, s.kiosk.z, 2.34, 2.4, 0.7);
    target(x, 4.57, z, 1.51, 1.86, 1.51);
    function kiosk(offset, y, front, w, height, d, color, kind) {
      part(side + offset, y, 0.6 + front, w, height, d, color, kind);
    }
    // Four-sided illuminated wayfinding, suspended on a pair of slim
    // ceiling hangers. Each lightbox is centred at the end of the deck.
    kiosk(0, 4.57, 0, 1.49, 1.85, 1.49, night, 'metal');
    for (const y of [3.66, 5.48]) kiosk(0, y, 0, 1.521, 0.052, 1.521, brass, 'metal');
    for (const dir of [-1, 1]) {
      kiosk(dir * 0.516, 9.25, 0, 0.026, 7.5, 0.026, ink, 'metal');
      kiosk(dir * 0.516, 5.55, 0, 0.084, 0.15, 0.084, brass, 'metal');
      for (const front of [-0.722, 0.722])
        kiosk(dir * 0.722, 4.57, front, 0.063, 1.813, 0.063, brass, 'metal');
    }
    kiosk(0, 3.628, 0, 1.39, 0.034, 1.39, ink, 'metal');
    kiosk(0, 3.601, 0, 1.047, 0.026, 1.047, warm, 'light');
    for (let i = 0; i < 4; i++) {
      const a = s.a + i * Math.PI * 0.5;
      art.face(s, lantern, x + 0.751 * Math.sin(a), 4.57, z + 0.751 * Math.cos(a), 1.376, 1.732, a);
    }
  }
  signs[1].finish();
  signs[2].finish();
  let first = true;
  return {
    hit,
    update(p, camera) {
      if (camera) {
        projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(projection);
      }
      for (const entry of sections) {
        // Submit all casters for the initial shadow bake. Then reject only
        // whole booths outside the view or already behind the hall divider.
        const inHall = (entry.hall === 1 ? p.z > -87 : p.z < -57) || p.y > 13;
        entry.root.visible = first || (inHall && (!camera || frustum.intersectsBox(entry.bounds)));
        if (!entry.root.visible || !entry.details.length) continue;
        const d = (entry.x - p.x) ** 2 + (entry.z - p.z) ** 2;
        const low = d > (entry.low ? 34 ** 2 : 38 ** 2);
        if (entry.low === low) continue;
        entry.low = low;
        for (const item of entry.details) item.mesh.geometry = low ? item.far : item.near;
      }
      first = false;
    },
  };
}
