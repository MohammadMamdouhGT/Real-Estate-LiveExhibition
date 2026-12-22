import * as THREE from '../../vendor/three.module.js';

const TAU = Math.PI * 2;

// Seeded variation keeps plant placement and the frond shadows reproducible.
function seed(n) {
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function canvas(width, height) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c.getContext('2d');
}

function texture(ctx) {
  const map = new THREE.CanvasTexture(ctx.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// A transparent pinna atlas on a curved ribbon avoids thousands of tiny
// triangles for the individual leaflets on each palm.
function leafMap() {
  const ctx = canvas(512, 160),
    rnd = seed(270);
  ctx.lineCap = 'round';
  for (let side of [-1, 1]) {
    for (let i = 0; i < 62; i++) {
      const f = i / 62;
      const x = 26 + f * 474;
      const length = Math.pow(Math.sin(Math.PI * (f * 0.97 + 0.03)), 0.62);
      const y = (63 + rnd() * 15) * side * length;
      const tip = Math.min(510, x + (19 + rnd() * 36) * length);
      ctx.fillStyle = ['#fbf9e7', '#cad9bd', '#dde4d2', '#b4be97', '#edebcb'][Math.floor(rnd() * 5)];
      ctx.beginPath();
      ctx.moveTo(x - 3, 80);
      ctx.quadraticCurveTo(x + 6, 80 + y * 0.7, tip, 80 + y);
      ctx.quadraticCurveTo(x + 16, 80 + y * 0.68, x + 3, 80);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#ecd994';
  ctx.beginPath();
  ctx.moveTo(0, 74);
  ctx.lineTo(512, 80);
  ctx.lineTo(0, 86);
  ctx.fill();
  return texture(ctx);
}

function meshData() {
  const pos = [],
    rgb = [],
    uv = [],
    faces = [];
  function point(x, y, z, c, u = 0, v = 0) {
    pos.push(x, y, z);
    rgb.push(c.r, c.g, c.b);
    uv.push(u, v);
    return pos.length / 3 - 1;
  }
  function quad(a, b, c, d) {
    faces.push(a, b, c, a, c, d);
  }
  function geometry() {
    const g = new THREE.BufferGeometry();
    for (const [key, arr, n] of [
      ['position', pos, 3],
      ['color', rgb, 3],
      ['uv', uv, 2],
    ])
      g.setAttribute(key, new THREE.Float32BufferAttribute(arr, n));
    g.setIndex(faces);
    g.computeVertexNormals();
    return g;
  }
  return { point, quad, faces, geometry };
}

function crown() {
  const g = meshData(),
    rnd = seed(802),
    traces = [];
  const tiers = [
    // fronds, span, tip elevation, arch, tint
    [9, 3.0, -1.25, 1.22, 0x849347],
    [8, 3.55, 0.26, 1.28, 0x669445],
    [6, 2.63, 1.63, 0.99, 0x8fa948],
    [5, 1.33, 2.69, 0.55, 0xb4bf63],
  ];
  for (const [count, span, tip, arch, tint] of tiers) {
    const start = rnd() * TAU;
    for (let i = 0; i < count; i++) {
      const a = start + ((i + 0.28 * rnd()) * TAU) / count;
      const length = span * (0.9 + 0.22 * rnd());
      const height = tip + 0.66 * (rnd() - 0.5);
      const drift = 0.42 * (rnd() - 0.5);
      const color = new THREE.Color(tint).multiplyScalar(0.68 + 0.54 * rnd());
      const trace = [];
      for (let j = 0; j <= 5; j++) {
        const t = j / 5,
          d = length * t,
          angle = a + drift * t;
        const x = d * Math.cos(angle),
          z = d * Math.sin(angle);
        const y = t * height + 4 * arch * t * (1 - t);
        trace.push([x, y, z]);
        const width = 0.55 * Math.min(1, length / 2);
        for (let k = -1; k <= 1; k++) {
          const v = k * width;
          const p = g.point(
            x - v * Math.sin(angle),
            y - Math.abs(v) * 0.54,
            z + v * Math.cos(angle),
            color,
            t,
            (k + 1) * 0.5,
          );
          if (j && k > -1) g.quad(p - 4, p - 3, p, p - 1);
        }
      }
      traces.push(trace);
    }
  }
  return { geometry: g.geometry(), traces };
}

function body() {
  const g = meshData(),
    rnd = seed(911);
  // Overlapping, alternating rings of retained leaf bases give the trunk
  // its diamond pattern. The entire trunk is one unit tall before scaling.
  for (let i = 0; i < 21; i++) {
    const y = i / 21,
      r = 0.204 + 0.087 * Math.pow(2 * y - 1, 4);
    const a0 = ((i % 2) * TAU) / 16;
    for (let k = 0; k < 8; k++) {
      const a = a0 + (k * TAU) / 8;
      const c = new THREE.Color(i > 17 ? 0x796037 : 0x926749).multiplyScalar(0.72 + rnd() * 0.61);
      const pt = (angle, h, radius, color) =>
        g.point(radius * Math.cos(angle), h, radius * Math.sin(angle), color);
      const b = pt(a, y, r * 0.95, c);
      pt(a + TAU / 16, y + 0.052, r * 1.14, c);
      pt(a, y + 0.075, r * 0.87, c.clone().multiplyScalar(1.5));
      pt(a - TAU / 16, y + 0.052, r * 1.14, c);
      g.quad(b, b + 1, b + 2, b + 3);
    }
  }
  // Inner trunk under the relief.
  for (let i = 0; i < 9; i++) {
    const a = (i * TAU) / 8,
      c = new THREE.Color(0x503e2d);
    const b = g.point(0.19 * Math.cos(a), 0, 0.19 * Math.sin(a), c);
    g.point(0.19 * Math.cos(a), 1.02, 0.19 * Math.sin(a), c);
    if (i) g.quad(b - 2, b - 1, b + 1, b);
  }
  return g.geometry();
}

function planter() {
  const g = meshData(),
    rnd = seed(180);
  function ring(r, y, R, Y, tint) {
    const c = new THREE.Color(tint);
    for (let i = 0; i <= 16; i++) {
      const a = (i * TAU) / 16;
      const p = g.point(r * Math.cos(a), y, r * Math.sin(a), c);
      g.point(R * Math.cos(a), Y, R * Math.sin(a), c);
      if (i) g.quad(p - 2, p - 1, p + 1, p);
    }
  }
  ring(0.83, 0, 0.83, 0.12, 0x968575);
  ring(0.87, 0.12, 0.9, 0.33, 0xd5c5ac);
  ring(0.9, 0.33, 0.75, 0.33, 0xf4e7d3);
  ring(0.75, 0.33, 0, 0.31, 0x5f4a33);
  for (let i = 0; i < 62; i++) {
    const a = i * 2.4,
      x = Math.cos(a),
      z = Math.sin(a),
      d = 0.22 + rnd() * 0.45;
    const h = 0.43 + rnd() * 0.44,
      e = d + 0.13 + rnd() * 0.25;
    const c = new THREE.Color(i % 5 ? 0x729239 : 0xb8bc4c).multiplyScalar(0.62 + rnd() * 0.78);
    const b = g.point(d * x, 0.31, d * z, c.clone().multiplyScalar(0.42));
    g.point(d * x - 0.09 * z, h * 0.76, d * z + 0.09 * x, c);
    g.point(e * x, h, e * z, c);
    g.point(d * x + 0.09 * z, h * 0.76, d * z - 0.09 * x, c);
    g.quad(b, b + 1, b + 2, b + 3);
  }
  return g.geometry();
}

// A single soft mask for a 7 m palm. Stretch it along the sun ray to match
// the instance height. The shadow uses the actual curved frond profiles.
function shadowMask(traces) {
  const ctx = canvas(320, 448);
  const slope = Math.hypot(0.55, 0.4) / 0.7;
  ctx.strokeStyle = '#302829';
  ctx.lineCap = 'round';
  ctx.filter = 'blur(2.6px)';
  for (const trace of traces) {
    for (let i = 1; i < trace.length; i++) {
      const [x, y, z] = trace[i - 1],
        [u, v, w] = trace[i];
      ctx.lineWidth = [5, 13, 16, 11, 4][i - 1];
      ctx.beginPath();
      ctx.moveTo(160 + x * 32, 400 - (z + (7 + y) * slope) * 32);
      ctx.lineTo(160 + u * 32, 400 - (w + (7 + v) * slope) * 32);
      ctx.stroke();
    }
  }
  ctx.filter = 'blur(1px)';
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(160, 400);
  ctx.lineTo(160, 400 - 7 * slope * 32);
  ctx.stroke();
  ctx.fillStyle = '#33262a';
  ctx.beginPath();
  ctx.ellipse(160, 394, 30, 33, 0, 0, TAU);
  ctx.fill();
  return texture(ctx);
}

export function createPalms(scene, placements) {
  if (!placements.length) return;
  const rnd = seed(749);
  const plants = placements.map(([x, z, h]) => ({
    x,
    z,
    h,
    angle: rnd() * TAU,
    scale: 0.84 + 0.24 * rnd(),
  }));
  const { geometry, traces } = crown();
  const solid = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const green = new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    alphaTest: 0.38,
    map: leafMap(),
    emissive: 0x212709,
  });
  const shade = new THREE.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    map: shadowMask(traces),
    opacity: 0.35,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  function add(name, g, m, transform) {
    // Small spatial batches keep the fronds behind the camera out of the draw list.
    for (let start = 0; start < plants.length; start += 14) {
      const nearby = plants.slice(start, start + 14);
      const group = new THREE.InstancedMesh(g, m, nearby.length);
      group.name = name;
      const item = new THREE.Object3D();
      nearby.forEach((p, i) => {
        item.rotation.y = p.angle;
        item.position.set(p.x, 0, p.z);
        transform(item, p);
        item.updateMatrix();
        group.setMatrixAt(i, item.matrix);
      });
      scene.add(group);
    }
  }
  add('Palm planters', planter(), solid, () => {});
  add('Palm trunks', body(), solid, (o, p) => o.scale.set(1, p.h, 1));
  add('Date palm fronds', geometry, green, (o, p) => {
    o.position.y = p.h;
    o.scale.setScalar(p.scale);
  });
  const plane = new THREE.PlaneGeometry(10, 14).rotateX(-Math.PI / 2).translate(0, 0, -5.5);
  add('Palm shadows', plane, shade, (o, p) => {
    o.position.y = 0.018;
    o.rotation.y = Math.atan2(-0.55, 0.4);
    o.scale.set(p.scale, 1, p.h / 7);
  });
}
