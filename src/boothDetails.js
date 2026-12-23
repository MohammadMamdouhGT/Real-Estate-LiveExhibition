import * as T from '../vendor/three.module.js';
import { asset } from './asset.js';
import { isCompact } from './quality.js';
import layout from '../assets/boothDetails/placements.json' with { type: 'json' };

// Width, height and front edge of the integrated headers in the five base
// models, in metres before each stand's authored placement and scaling.
const signs = [
  [-1.83, 4.769, 1.36, 5.85, 0.6],
  [0, 5.839, 4.76, 6.4, 0.66],
  [0, 5.35, 3.737, 9.6, 0.49],
  [0, 3.963, 3.1, 9.68, 0.493],
  [0, 5.118, 3.058, 12.5, 0.9],
];
const unit = 84 / 215.775;
const up = new T.Vector3(0, 1, 0);
const cellW = 672,
  cellH = 448;
const nameTile = [4, 389, 664, 54],
  markTile = [398, 4, 256, 256],
  ticketTile = [398, 275, 256, 100];
const posterTiles = [
  [2, 2, 190, 380],
  [196, 2, 190, 380],
];
const palette = ['#0f3a40', '#413a34', '#252e35', '#215273', '#0d494d'];
const read = (c, x, y, w, h, picture, fill = false) => {
  const a = picture.width / picture.height,
    b = w / h;
  const width = a > b !== fill ? w : h * a,
    height = width / a;
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  c.drawImage(picture, x + (w - width) * 0.5, y + (h - height) * 0.5, width, height);
  c.restore();
};
const clean = (t) =>
  String(t || '')
    .replace(/\s+/g, ' ')
    .trim();
function caption(c, t, x, y, width, size, color, align = 'center') {
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.font = '750 ' + size + 'px Manrope,Arial,sans-serif';
  c.fillText(clean(t), x, y, width);
}
function logo(c, s, img, x, y, d, tr) {
  c.fillStyle = '#ffffff';
  c.fillRect(x, y, d, d);
  if (img) {
    c.drawImage(img, 0, 0, 1, 1, x, y, d, d);
    read(c, x + d * 0.03, y + d * 0.03, d * 0.94, d * 0.94, img);
  } else {
    const text = s.empty
      ? s.number
      : clean(tr(s.name, s.ar || s.name))
          .split(' ')
          .slice(0, 2)
          .map((w) => w[0])
          .join('')
          .toUpperCase();
    caption(c, text, x + d / 2, y + d / 2, d * 0.85, d * 0.44, '#173340');
  }
}
function offerTicket(c, site, tr) {
  const count = site.profile?.offersCount;
  if (!count) return;
  const percent = site.profile.maxDiscountPercent;
  const valid = percent > 0 && percent <= 100;
  const ar = (n) => String(n).replace(/[0-9.]/g, (v) => (v === '.' ? '٫' : '٠١٢٣٤٥٦٧٨٩'[+v]));
  const label = tr(
    count + (count === 1 ? ' OFFER' : ' OFFERS'),
    count === 1
      ? 'عرض واحد'
      : count === 2
        ? 'عرضان'
        : ar(count) + (count % 100 >= 3 && count % 100 <= 10 ? ' عروض' : ' عرض'),
  );
  const [x, y, w, h] = ticketTile;
  c.save();
  c.translate(x + w / 2, y + h * 0.43);
  c.scale((w - 5) / 282, (h - 5) / 100);
  c.beginPath();
  for (const [a, b] of [
    [-130, -43],
    [130, -43],
    [141, -32],
    [141, -9],
    [132, 0],
    [141, 9],
    [141, 32],
    [130, 43],
    [22, 43],
    [0, 57],
    [-22, 43],
    [-130, 43],
    [-141, 32],
    [-141, 9],
    [-132, 0],
    [-141, -9],
    [-141, -32],
  ])
    c.lineTo(a, b);
  c.closePath();
  c.fillStyle = '#0c2033';
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = '#ffcc67';
  c.stroke();
  caption(c, label, 0, valid ? -17 : 0, 229, 30, '#fff');
  if (valid) {
    const n = +percent.toFixed(2);
    const discount =
      percent < 0.01
        ? tr('Less than 0.01% off', 'خصم أقل من ٠٫٠١٪')
        : tr('Up to ' + n + '% off', 'خصم يصل إلى ' + ar(n) + '٪');
    caption(c, discount, 0, 16, 231, 26, '#ffcc67');
  }
  c.restore();
}

function drawCell(row, tr, prints) {
  const { s, atlas: c, logo: mark, cover, aspect } = row,
    p = s.projects[0];
  c.save();
  c.translate(row.x, row.y);
  c.clearRect(0, 0, cellW, cellH);
  for (const [i, [x, y, w, h]] of posterTiles.entries()) {
    c.save();
    c.translate(x, y);
    c.scale(w / 512, h / 1024);
    c.fillStyle = '#152733';
    c.fillRect(0, 0, 512, 1024);
    if (i === 0) {
      const id = (s.n - 1) % 4;
      if (prints[0])
        c.drawImage(
          prints[0],
          (id % 2) * 512 + 4,
          (1 - Math.floor(id / 2)) * 1024 + 4,
          504,
          1016,
          0,
          0,
          512,
          1024,
        );
      if (p) {
        if (cover) read(c, 36, 273.5, 440, 445, cover, true);
        c.fillStyle = '#efeade';
        c.fillRect(0, 896, 512, 128);
        const title = [tr(p.name, p.ar || p.name), tr(p.place, p.placeAr || p.place)]
          .filter(Boolean)
          .join(' - ');
        caption(c, title, 256, 961, 462, 25, '#0e1f29');
      }
    } else {
      if (prints[1]) c.drawImage(prints[1], 0, 0, 512, 1024);
      logo(c, s, mark, 43.5, 286.5, 425, tr);
    }
    c.restore();
  }
  const [x, y, w, h] = nameTile,
    color = palette[s.design - 1] || '#132b37';
  c.save();
  c.translate(x, y);
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  // Use physical surface aspect to retain type proportions on narrow panels.
  const stretch = w / h / aspect;
  c.scale(stretch, 1);
  c.shadowBlur = 3;
  c.shadowColor = '#ffe6c678';
  caption(c, tr(s.name, s.ar || s.name), 2, h * 0.5, w / stretch - 6, h * 0.8, '#fff8e7', 'left');
  c.restore();
  const [mx, my, m] = markTile;
  c.fillStyle = '#82909b';
  c.fillRect(mx, my, m, m);
  c.strokeStyle = '#e6f7ff';
  c.lineWidth = 3.8;
  c.strokeRect(mx + 3.5, my + 3.5, m - 7, m - 7);
  logo(c, s, mark, mx + 8, my + 8, m - 16, tr);
  offerTicket(c, s, tr);
  c.restore();
  row.batch.dirty = true;
}
function quad(data, p, axis, width, height, uv) {
  const i = data.points.length / 3;
  for (const [u, v] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]) {
    const a = (u - 0.5) * width;
    data.points.push(p.x + Math.cos(axis) * a, p.y + (v - 0.5) * height, p.z - Math.sin(axis) * a);
    data.uvs.push(uv[0] + u * uv[2], uv[1] + v * uv[3]);
  }
  data.ids.push(i, i + 1, i + 2, i, i + 2, i + 3);
}
const emptyFaces = () => ({ points: [], uvs: [], ids: [] });
function geometry(d) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(d.points, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(d.uvs, 2));
  g.setIndex(d.ids);
  return g;
}
function place(o, yaw, side, y, z) {
  return {
    x: o.x + Math.cos(yaw) * side + Math.sin(yaw) * z,
    y: o.y + y,
    z: o.z - Math.sin(yaw) * side + Math.cos(yaw) * z,
  };
}
function compose(p, a, w, h, d) {
  return new T.Matrix4().compose(
    new T.Vector3(p.x, p.y, p.z),
    new T.Quaternion().setFromAxisAngle(up, a),
    new T.Vector3(w, h, d),
  );
}
function header(root, s) {
  const node = root.children[0],
    brand = root.getObjectByName('brand');
  if (brand) brand.visible = false;
  let data = signs[s.design - 1];
  if (!data) {
    const { width: w, height: h } = brand.geometry.parameters;
    const { x, y, z } = brand.position;
    data = [x, y, z, w + 0.045, h + 0.045];
  }
  const [x, y, z, w, h] = data;
  const point = new T.Vector3(x, y, z).applyMatrix4(node.matrixWorld);
  const scale = node.getWorldScale(new T.Vector3());
  return { point, width: Math.abs(w * scale.x), height: Math.abs(h * scale.y) };
}

// All fixed aluminium rails, graphite frames and brass trims share one draw.
// Each group of six booths uses a single dynamic atlas for both printed faces,
// the name, the logo and the optional offer ticket.
export function addBoothDetails(scene, sites, tr) {
  const scale = isCompact() ? 0.5 : 1;
  const trim = new T.MeshStandardMaterial({ roughness: 0.38, metalness: 0.43 });
  const boxes = new T.InstancedMesh(new T.BoxGeometry(), trim, sites.length * 17);
  boxes.name = 'Roll-up frames and illuminated sign housings';
  let count = 0;
  const box = (p, a, w, h, d, color) => {
    boxes.setMatrixAt(count, compose(p, a, w, h, d));
    boxes.setColorAt(count++, new T.Color(color));
  };
  const arrows = [false, true].map((offered) => {
    const g = new T.BufferGeometry();
    g.setAttribute(
      'position',
      new T.Float32BufferAttribute([-0.38, 0.31, 0, 0, 0.17, 0, 0.38, 0.31, 0, 0, -0.31, 0], 3),
    );
    g.setIndex([0, 1, 3, 1, 2, 3]);
    const mesh = new T.InstancedMesh(
      g,
      new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }),
      sites.length,
    );
    mesh.count = 0;
    mesh.name = offered ? 'Offer arrows' : 'Entrance arrows';
    scene.add(mesh);
    return mesh;
  });
  let lang = tr('en', 'ar');
  const batches = [],
    rows = [],
    tickets = [],
    prints = [];
  const redraw = () => rows.forEach((r) => drawCell(r, tr, prints));
  for (let first = 0; first < sites.length; first += 6) {
    const list = sites.slice(first, first + 6),
      canvas = document.createElement('canvas');
    // Keep layout and UVs in the original design coordinates at both resolutions.
    const atlasW = cellW * 3, atlasH = cellH * Math.ceil(list.length / 3);
    canvas.width = atlasW * scale;
    canvas.height = atlasH * scale;
    const atlas = canvas.getContext('2d'),
      map = new T.CanvasTexture(canvas),
      faces = emptyFaces();
    atlas.scale(scale, scale);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    const mat = new T.MeshBasicMaterial({ map, toneMapped: false, alphaTest: 0.5 });
    const batch = { map, dirty: false };
    batches.push(batch);
    for (const [i, s] of list.entries()) {
      const x = (i % 3) * cellW,
        y = Math.floor(i / 3) * cellH,
        loc = layout[s.n - 1];
      const uv = ([u, v, w, h]) => [
        (x + u + 0.5) / atlasW,
        1 - (y + v + h - 0.5) / atlasH,
        (w - 1) / atlasW,
        (h - 1) / atlasH,
      ];
      const stand = scene.getObjectByName('stand-' + s.i);
      stand.updateWorldMatrix(true, true);
      const { point, width, height } = header(stand, s),
        a = s.a;
      const { logoSize: old } = loc,
        side = Math.max(4.3, 1.35 * old);
      // Unity's PrepareCompanyLogo expands away from the text start, with
      // an extra projection to clear the Azure corner trim.
      const left = -width * 0.5 + (s.design === 4 ? 2.3 : 0.25) * unit;
      const nameStart = left + (old + 0.55) * unit,
        nameWidth = width * 0.5 - nameStart - 0.3 * unit;
      const logoCenter = place(point, a, left + (old - side / 2) * unit, loc.rise * unit, 0.478 * unit);
      const color = palette[s.design - 1] || '#132b37';
      box(place(point, a, 0, 0, -0.01), a, width, height, 0.085, color);
      box(place(point, a, 0, -height * 0.5 + 0.008, 0.034), a, width, 0.018, 0.018, '#cfa769');
      box(
        place(logoCenter, a, 0, 0, -0.36 * unit),
        a,
        (side + 0.36) * unit,
        (side + 0.36) * unit,
        0.66 * unit,
        color,
      );
      quad(
        faces,
        place(point, a, nameStart + nameWidth / 2, 0, 0.038),
        a,
        nameWidth,
        height * 0.955,
        uv(nameTile),
      );
      quad(faces, logoCenter, a, (side + 0.08) * unit, (side + 0.08) * unit, uv(markTile));
      const row = { s, atlas, x, y, batch, aspect: nameWidth / (height * 0.955) };
      rows.push(row);
      // Hand-positioned pairs, independent of which company is currently assigned.
      for (const [which, [east, north, angle, scale]] of [loc.property, loc.company].entries()) {
        // Keep the walk-through to the Coastal table clear in 15 and 34.
        const lateral = east * unit,
          depth = north * unit - s.depth / 2 - (s.n === 15 && which === 1 ? 0.35 : 0);
        const onPlatform = Math.abs(lateral) < s.width / 2 && depth < 0;
        const center = { ...s.front(depth, lateral), y: onPlatform ? s.deckY || 0.004 : 0.004 };
        const yaw = a + angle;
        const anchor = (x, y, z) => place(center, yaw, x * unit * scale, y * unit, z * unit);
        for (const [cx, cy, cz, w, h, d] of [
          [0, 0.17, 0, 2.58, 0.26, 0.38],
          [-0.84, 0.055, 0, 0.12, 0.1, 1],
          [0.84, 0.055, 0, 0.12, 0.1, 1],
          [0, 5.18, 0, 2.48, 0.08, 0.11],
          [0, 2.65, -0.1, 0.045, 5, 0.045],
          [0, 2.75, -0.025, 2.4, 4.8, 0.04],
        ])
          box(anchor(cx, cy, cz), yaw, w * unit * scale, h * unit, d * unit, '#aab4b9');
        quad(faces, anchor(0, 2.75, 0.008), yaw, 2.4 * unit * scale, 4.8 * unit, uv(posterTiles[which]));
      }
      if (!s.empty) {
        const offer = s.profile?.offersCount > 0,
          arrow = arrows[Number(offer)];
        const p = { ...s.kiosk, y: (s.deckY || 0) + 2.85 };
        arrow.setMatrixAt(arrow.count++, compose(p, a, 4 * unit, 3.222 * unit, 1));
        if (offer) {
          const panel = emptyFaces();
          quad(panel, { x: 0, y: 0, z: 0 }, 0, 1.72, 0.642, uv(ticketTile));
          const ticket = new T.Mesh(geometry(panel), mat);
          ticket.name = 'Offer ticket ' + s.number;
          scene.add(ticket);
          tickets.push({ ticket, p });
        }
      }
    }
    const sheets = new T.Mesh(geometry(faces), mat);
    sheets.name = 'Printed signs ' + (first + 1) + '–' + (first + list.length);
    scene.add(sheets);
  }
  boxes.count = count;
  scene.add(boxes);
  redraw();
  async function request(path) {
    try {
      const img = new Image();
      img.src = asset(path);
      await img.decode();
      if (img.naturalWidth && img.naturalHeight) return img;
    } catch { /* Keep the existing fallback sign if the media is unavailable. */ }
  }
  const pendingRows = new Set();
  Promise.all(['Property_Poster.png', 'Company_Poster.png'].map((file) => request('boothDetails/' + file)))
    .then((images) => {
      prints.push(...images);
      for (const row of rows) pendingRows.add(row);
    });
  // Request only nearby branding and retain a compact thumbnail instead of
  // keeping every full-size API image alive for the duration of a visit.
  const thumbs = new Map(), jobs = [];
  let inFlight = 0;
  function thumbnail(row, key, path) {
    if (!path) return;
    if (!thumbs.has(path)) {
      thumbs.set(path, new Promise((resolve) => jobs.push({ path, resolve })));
    }
    thumbs.get(path).then((image) => {
      if (!image) return;
      row[key] = image;
      pendingRows.add(row);
    });
  }
  async function decode({ path, resolve }) {
    inFlight++;
    let c;
    try {
      const img = await request(path);
      if (!img) return;
      const ratio = Math.min(1, (480 * scale) / Math.max(img.width, img.height));
      c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * ratio));
      c.height = Math.max(1, Math.round(img.height * ratio));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    } catch {
      c = null;
    } finally {
      inFlight--;
      resolve(c);
    }
  }
  let clock = 0, lastUpload = -1, nextBatch = 0;
  return (dt, camera) => {
    clock += dt;
    if (lang !== tr('en', 'ar')) {
      lang = tr('en', 'ar');
      for (const row of rows) pendingRows.add(row);
    }
    for (const row of rows) {
      if (row.requested) continue;
      if ((camera.position.x - row.s.x) ** 2 + (camera.position.z - row.s.z) ** 2 > 32 ** 2) continue;
      row.requested = true;
      thumbnail(row, 'logo', row.s.logo);
      thumbnail(row, 'cover', row.s.projects[0]?.cover);
    }
    // A hall transfer can reveal dozens of logos at once. Share identical
    // images and pace decoding, canvas text and large texture uploads.
    while (jobs.length && inFlight < (scale < 1 ? 2 : 4)) decode(jobs.shift());
    let painted = 0;
    for (const row of pendingRows) {
      drawCell(row, tr, prints);
      pendingRows.delete(row);
      if (++painted === 3) break;
    }
    if (clock - lastUpload >= 0.045) {
      for (let i = 0; i < batches.length; i++) {
        const b = batches[nextBatch];
        nextBatch = (nextBatch + 1) % batches.length;
        if (b.dirty) {
          b.map.needsUpdate = true;
          b.dirty = false;
          lastUpload = clock;
          break;
        }
      }
    }
    const pulse = 0.5 - 0.5 * Math.cos((clock * 2 * Math.PI) / 1.5),
      dy = 0.25 * unit * Math.sin(clock * 2 * Math.PI * 0.65);
    arrows[0].material.color.setRGB(0.65 + 0.7 * pulse, 0.009, 0.013);
    arrows[1].material.color.setRGB(1, 0.62, 0.1).multiplyScalar(0.9 + 0.45 * pulse);
    for (const m of arrows) m.position.y = dy;
    for (const { ticket, p } of tickets) {
      ticket.position.set(p.x, p.y + 0.84 + dy, p.z);
      ticket.rotation.y = Math.atan2(camera.position.x - p.x, camera.position.z - p.z);
    }
  };
}
