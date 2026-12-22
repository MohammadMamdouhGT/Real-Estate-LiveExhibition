import * as T from '../vendor/three.module.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
export function makeArrival(scene, box, rod, label, panel) {
  const gold = 0xdbac70,
    light = 0xffe5ad,
    navy = 0x0d2431;
  const ropeCurve = new T.CatmullRomCurve3(
    [0, 0.25, 0.5, 0.75, 1].map((t) => new T.Vector3(0, 0.99 - 0.29 * 4 * t * (1 - t), t * 2.42)),
  );
  const rope = new T.TubeGeometry(ropeCurve, 18, 0.037, 10, false);
  const ball = new T.SphereGeometry(0.084, 14, 10);
  const ropes = [],
    joints = [];
  for (let side of [-1, 1]) {
    for (let j = 0; j < 10; j++) {
      const z = 13.3 + 2.42 * j;
      if (j < 9) ropes.push(rope.clone().translate(2.13 * side, 0, z));
      joints.push(ball.clone().translate(2.13 * side, 1.095, z));
    }
  }
  scene.add(
    new T.Mesh(mergeGeometries(ropes), new T.MeshStandardMaterial({ color: 0x92152c, roughness: 0.9 })),
  );
  scene.add(
    new T.Mesh(
      mergeGeometries(joints),
      new T.MeshStandardMaterial({ color: gold, metalness: 0.85, roughness: 0.21 }),
    ),
  );
  // Gate canopy with recessed light coves, fins, and the four tower crest.
  for (let i = -18; i <= 18; i++) {
    box(i * 0.43, 5.036, 14, 0.19, 0.15, 5.74, 0x694534);
    if (i % 6 === 0) box(i * 0.43, 4.955, 14, 0.061, 0.026, 5.6, light, 'light');
  }
  for (let side of [-1, 1]) {
    for (let j = 0; j < 31; j++)
      box((8.4 + j * 1.52) * side, 5.17, 12.28, 0.26, 10.44, 0.68, 0x896743, 'metal');
    box(31.1 * side, 9.77, 12.67, 46.8, 0.09, 0.17, light, 'light');
    // Warm architectural lanterns, sheltered seating and garden beds.
    for (let row = 0; row < 3; row++) {
      const z = 19 + row * 8;
      for (let x of [5.7, 18.6, 30.6]) {
        box(side * x, 0.14, z, 4.54, 0.41, 5.52, 0x66584a);
        box(side * x, 0.37, z, 4.45, 0.075, 5.47, gold, 'metal');
        box(side * x, 0.425, z, 4.32, 0.08, 5.36, 0x38502a);
        box(side * x, 0.24, z + 2.77, 4.26, 0.047, 0.062, light, 'light');
        for (let d of [-1, 1]) {
          box(side * x + d * 1.95, 0.62, z, 0.33, 0.46, 4.88, 0x42572b);
          box(side * x, 0.59, z + 2.27 * d, 3.64, 0.39, 0.43, 0x53682d);
        }
      }
      for (let x of [10.8, 24]) {
        box(side * x, 0.22, z, 1.47, 0.45, 4, 0x283640);
        box(side * x, 0.5, z, 1.65, 0.12, 4.1, 0xa3734c);
        box(side * x, 0.22, z + 2.01, 1.34, 0.063, 0.04, light, 'light');
      }
    }
    for (let j = 0; j < 5; j++) {
      const x = side * (9.3 + j * 3.6),
        z = 15.7;
      box(x, 0.072, z, 0.33, 0.15, 0.33, 0x394449, 'metal', 0, rod);
      box(x, 3.53, z, 0.044, 7, 0.044, gold, 'metal', 0, rod);
      const flag = panel(160, 500, (g, w, h) => {
        g.fillStyle = j % 2 ? '#163443' : '#d2ac78';
        g.fillRect(0, 0, w, h);
        g.fillStyle = j % 2 ? '#ffe2a8' : '#162a39';
        g.translate(74, 250);
        g.rotate(-Math.PI / 2);
        g.textAlign = 'center';
        g.letterSpacing = '5px';
        g.font = 'bold 37px Manrope';
        g.fillText('GULF TERMINAL', 0, 12, 448);
      });
      label(flag, x + side * 0.58, 5.1, z, 1.1, 3.6);
    }
  }
  // A freestanding illuminated display, offset from the central carpet.
  const crest = new T.Group();
  scene.add(crest);
  crest.position.set(-4.56, 1.47, 17.4);
  const trim = new T.MeshStandardMaterial({
    color: 0xd5ad78,
    roughness: 0.21,
    metalness: 0.83,
    emissive: 0x72421a,
  });
  for (let i = 0; i < 4; i++) {
    const h = [0.61, 0.92, 1.08, 0.77][i],
      m = new T.Mesh(new T.BoxGeometry(0.2, h, 0.29), trim);
    m.position.set((i - 1.5) * 0.27, h * 0.5 - 0.58, 0);
    crest.add(m);
  }
  for (let d of [-1, 1]) {
    const m = new T.Mesh(new T.BoxGeometry(0.92, 0.091, 0.29), trim);
    m.position.set(d * 0.35, 0.48, 0);
    m.rotation.z = -d * 0.63;
    crest.add(m);
  }
  for (const [y, r, h, c] of [
    [0.11, 0.93, 0.24, navy],
    [0.25, 0.89, 0.055, light],
    [0.51, 0.77, 0.51, navy],
    [0.78, 0.82, 0.052, gold],
  ]) {
    box(-4.56, y, 17.4, r, h, r, c, c === light ? 'light' : 'metal', 0, rod);
  }
  return (t) => {
    crest.rotation.y = t * 0.26;
  };
}
