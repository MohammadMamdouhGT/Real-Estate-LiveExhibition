import * as T from '../../vendor/three.module.js';
// Flat-shaded panels in local vehicle space, nose at -Z.
function carBody({ paint, taxi, suv }) {
  const pos = [],
    colors = [];
  const tire = 0x101620,
    rim = 0xc7cbd1,
    glass = 0x20354a,
    trim = 0x18202a;
  const color = new T.Color();
  function face(a, b, c, d, tint) {
    color.setHex(tint);
    if (tint === 0xfffadd || tint === 0xf41f14) color.multiplyScalar(6);
    pos.push(...a, ...b, ...d, ...b, ...c, ...d);
    for (let i = 0; i < 6; i++) colors.push(color.r, color.g, color.b);
  }
  function box(x, y, z, w, h, l, tint) {
    const a = x - w / 2,
      b = x + w / 2,
      c = y - h / 2,
      d = y + h / 2,
      e = z - l / 2,
      f = z + l / 2;
    face([a, c, f], [b, c, f], [b, d, f], [a, d, f], tint);
    face([b, c, e], [a, c, e], [a, d, e], [b, d, e], tint);
    face([b, c, f], [b, c, e], [b, d, e], [b, d, f], tint);
    face([a, c, e], [a, c, f], [a, d, f], [a, d, e], tint);
    face([a, d, f], [b, d, f], [b, d, e], [a, d, e], tint);
    face([b, c, f], [a, c, f], [a, c, e], [b, c, e], tint);
  }
  function ring(y, w, front, rear, cut = 0.17) {
    return [
      [-w + cut, y, rear],
      [w - cut, y, rear],
      [w, y, rear - cut],
      [w, y, front + cut],
      [w - cut, y, front],
      [-w + cut, y, front],
      [-w, y, front + cut],
      [-w, y, rear - cut],
    ];
  }
  function band(a, b, tint, posts) {
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      face(a[i], a[j], b[j], b[i], posts && i % 2 ? paint : tint);
    }
  }
  const w = suv ? 0.978 : 0.926,
    h = suv ? 1.073 : 0.927,
    roof = suv ? 1.704 : 1.414;
  const base = ring(0.193, w - 0.052, -2.31, 2.31),
    sill = ring(0.32, w - 0.012, -2.37, 2.36);
  const panels = ring(h - 0.16, w, -2.34, 2.32),
    belt = ring(h, w - 0.033, -2.23, 2.25);
  const glassBase = ring(h + 0.025, w - 0.049, -1.43, suv ? 2.21 : 1.864, 0.147);
  const top = ring(roof, w - 0.215, -0.732, suv ? 1.954 : 1.083, 0.103);
  const cap = ring(roof + 0.059, w - 0.282, -0.593, suv ? 1.85 : 0.936, 0.075);
  band(base, sill, trim);
  band(sill, panels, paint);
  band(panels, belt, paint);
  band(belt, glassBase, paint);
  band(glassBase, top, glass, true);
  band(top, cap, taxi ? 0xcb201d : paint);
  const roofColor = taxi ? 0xcb201d : paint;
  face(cap[0], cap[1], cap[4], cap[5], roofColor);
  face(cap[1], cap[2], cap[3], cap[4], roofColor);
  face(cap[7], cap[0], cap[5], cap[6], roofColor);
  if (taxi) {
    box(0, roof + 0.095, 0.152, 0.53, 0.073, 0.171, trim);
    box(0, roof + 0.177, 0.152, 0.442, 0.12, 0.148, 0xffbc34);
  }
  for (const s of [-1, 1]) {
    // B pillars, door handles and mirrors.
    const q = s * (w - 0.043),
      r = s * (w - 0.209);
    const pillar = (z, tint) =>
      face([q, h + 0.025, z], [q, h + 0.025, z + 0.083], [r, roof, z + 0.083], [r, roof, z], tint);
    pillar(0.065, trim);
    if (suv) pillar(1.234, paint);
    box(s * (w + 0.035), h + 0.074, -1.04, 0.239, 0.119, 0.152, paint);
    for (const z of [-0.173, 1.006]) box(s * w, h - 0.167, z, 0.019, 0.04, 0.183, rim);
    // Narrow lamps wrapping around each corner.
    box(s * 0.563, h - 0.194, 2.334, 0.386, 0.136, 0.038, 0xf41f14);
    box(s * (w - 0.045), h - 0.194, 2.055, 0.119, 0.113, 0.217, 0xd8120c);
    face(
      [s * (w - 0.17), h - 0.259, 2.337],
      [s * w, h - 0.259, 2.162],
      [s * w, h - 0.13, 2.162],
      [s * (w - 0.17), h - 0.13, 2.337],
      0xe31b14,
    );
    box(s * 0.568, h - 0.211, -2.347, 0.388, 0.124, 0.033, 0xfffadd);
    box(s * (w - 0.036), h - 0.213, -2.061, 0.1, 0.1, 0.237, 0xfffadd);
    face(
      [s * (w - 0.17), h - 0.269, -2.351],
      [s * w, h - 0.269, -2.177],
      [s * w, h - 0.151, -2.177],
      [s * (w - 0.17), h - 0.151, -2.351],
      0xfffadd,
    );
    // Wheel face and hub. Tires intersect the lower body like recessed wheel arches.
    for (const z of [-1.493, 1.475]) {
      const rad = suv ? 0.377 : 0.337;
      const p = (a, t, u) => [s * (w + t), rad + u * Math.cos(a), z + u * Math.sin(a)];
      for (let j = 0; j < 12; j++) {
        const a = (j * Math.PI) / 6,
          b = a + Math.PI / 6;
        face(p(a, -0.188, rad), p(b, -0.188, rad), p(b, 0.031, rad), p(a, 0.031, rad), tire);
        face(p(a, 0.031, rad), p(b, 0.031, rad), p(b, 0.04, rad * 0.66), p(a, 0.04, rad * 0.66), tire);
        face(
          p(a, 0.04, rad * 0.66),
          p(b, 0.04, rad * 0.66),
          p(b, 0.049, 0),
          p(a, 0.049, 0),
          j % 2 ? 0x8693a3 : rim,
        );
      }
    }
  }
  box(0, h - 0.319, -2.355, 0.777, 0.248, 0.051, trim);
  box(0, h - 0.513, -2.37, 0.45, 0.112, 0.023, 0xebe6dd);
  box(0, h - 0.298, 2.347, 0.467, 0.127, 0.023, 0xebe6dd);
  box(0, h - 0.189, 2.342, 0.72, 0.037, 0.023, trim);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

function shadowPlane() {
  // One instanced decal per vehicle, sharing a soft rectangular footprint.
  const n = 32,
    rgba = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = Math.max(0, Math.abs((x + 0.5) / n - 0.5) * 2 - 0.58);
      const v = Math.max(0, Math.abs((y + 0.5) / n - 0.5) * 2 - 0.68);
      rgba[(y * n + x) * 4 + 3] = Math.round(255 * Math.exp(-40 * (u * u + v * v)));
    }
  const map = new T.DataTexture(rgba, n, n);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return new T.MeshBasicMaterial({
    map,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -3,
  });
}

export function createTraffic(scene, random) {
  const { length, count, points } = boulevard(scene),
    rand = random(719);
  const models = [
    { paint: 0xffebbf, taxi: true },
    { paint: 0xf8f9f7, suv: true },
    { paint: 0x243951 },
    { paint: 0x9da9b5, suv: true },
    { paint: 0xfdfbf6 },
  ];
  const cars = [];
  for (const [offset, speed, gap] of [
    [1.82, 9.2, 52],
    [-1.82, -7.65, 64],
  ]) {
    const number = Math.floor(length / gap);
    for (let i = 0; i < number; i++) {
      cars.push({
        offset,
        speed,
        s: ((i + 0.18 + rand() * 0.67) * length) / number,
        type: Math.floor(rand() * models.length),
      });
    }
  }
  const mat = new T.MeshPhongMaterial({ vertexColors: true, side: T.DoubleSide, shininess: 45 });
  function batch(g, m, n, name) {
    const fleet = new T.InstancedMesh(g, m, n);
    fleet.name = name;
    fleet.frustumCulled = false;
    fleet.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(fleet);
    return fleet;
  }
  const batches = models.map((model, i) =>
    batch(
      carBody(model),
      mat,
      cars.filter((c) => c.type === i).length,
      model.taxi ? 'Boulevard taxis' : model.suv ? 'Boulevard SUVs' : 'Boulevard sedans',
    ),
  );
  const shadows = batch(
    new T.PlaneGeometry(3.04, 6.08).rotateX(-Math.PI / 2),
    shadowPlane(),
    cars.length,
    'Car shadows',
  );
  // Include the full 3.04 × 6.08 m shadow and its offset from the body.
  const bounds = new T.Sphere(new T.Vector3(), 4);
  const matrix = new T.Matrix4();
  function update(elapsed, view) {
    for (const fleet of batches) fleet.count = 0;
    shadows.count = 0;
    for (let i = 0; i < cars.length; i++) {
      const { offset, speed, s, type } = cars[i];
      const t = (((((s + elapsed * speed) % length) + length) % length) * count) / length;
      const j = Math.floor(t),
        f = t - j,
        a = points[j],
        b = points[j + 1];
      if (a.z < -154 && Math.abs(a.x) < 37) continue;
      const m = points[Math.max(0, j - 1)],
        p = points[Math.min(count, j + 2)];
      const dx = (b.x - m.x) * (1 - f) + (p.x - a.x) * f,
        dz = (b.z - m.z) * (1 - f) + (p.z - a.z) * f;
      const k = offset / Math.hypot(dx, dz);
      const x = a.x + f * (b.x - a.x) - k * dz,
        z = a.z + f * (b.z - a.z) + k * dx;
      bounds.center.set(x, 0.75, z);
      if (view && !view.intersectsSphere(bounds)) continue;
      matrix.makeRotationY(Math.atan2(-dx, -dz) + (speed < 0 ? Math.PI : 0)).setPosition(x, -0.018, z);
      const fleet = batches[type];
      fleet.setMatrixAt(fleet.count++, matrix);
      matrix.setPosition(x + 0.18, -0.009, z - 0.15);
      shadows.setMatrixAt(shadows.count++, matrix);
    }
    for (const fleet of batches) {
      fleet.visible = fleet.count > 0;
      if (fleet.visible) fleet.instanceMatrix.needsUpdate = true;
    }
    shadows.visible = shadows.count > 0;
    if (shadows.visible) shadows.instanceMatrix.needsUpdate = true;
  }
  update(0);
  return update;
}
// The perimeter boulevard uses the same curve for road markings and motion.
function boulevard(scene) {
  const road = new T.Shape();
  const r = 18;
  road.moveTo(71, 33);
  road.lineTo(71, -146);
  road.absarc(53, -146, r, 0, -Math.PI / 2, true);
  road.lineTo(-53, -164);
  road.absarc(-53, -146, r, -Math.PI / 2, -Math.PI, true);
  road.lineTo(-71, 33);
  road.absarc(-53, 33, r, Math.PI, Math.PI / 2, true);
  road.lineTo(53, 51);
  road.absarc(53, 33, r, Math.PI / 2, 0, true);
  const path = road.getPoints(30).map((p) => new T.Vector3(p.x, 0, p.y));
  const curve = new T.CurvePath();
  for (let i = 1; i < path.length; i++) curve.add(new T.LineCurve3(path[i - 1], path[i]));
  const length = curve.getLength(),
    count = Math.round(length / 1.65),
    points = curve.getSpacedPoints(count);
  const pos = [],
    idx = [],
    colors = [],
    c = new T.Color();
  function edge(i, w, h) {
    const p = points[i],
      a = points[(i - 1 + count) % count],
      b = points[(i + 1) % count];
    const d = Math.hypot(b.z - a.z, b.x - a.x);
    return [p.x - (w * (b.z - a.z)) / d, h, p.z + (w * (b.x - a.x)) / d];
  }
  function line(i, left, right, h, col) {
    const k = pos.length / 3;
    c.setHex(col);
    pos.push(...edge(i, left, h), ...edge(i, right, h), ...edge(i + 1, right, h), ...edge(i + 1, left, h));
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    for (let j = 0; j < 4; j++) colors.push(c.r, c.g, c.b);
  }
  for (let i = 0; i < count; i++) {
    if (points[i].z < -154 && Math.abs(points[i].x) < 37) continue;
    line(i, -5.15, 5.15, -0.046, 0x69656a);
    line(i, -4.71, 4.71, -0.023, 0x34333d);
    for (const side of [-1, 1]) {
      line(i, side * 4, side * 4.09, -0.015, 0xfed793);
      line(i, side * 4.69, side * 5.01, -0.01, i % 2 ? 0xd4bb91 : 0x232533);
    }
    if (i % 3 !== 2) line(i, -0.067, 0.067, -0.015, 0xebdac5);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(idx);
  const asphalt = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
  asphalt.name = 'Perimeter drive';
  scene.add(asphalt);
  return { length, count, points };
}
