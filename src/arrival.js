import * as T from '../vendor/three.module.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import emblem from './emblem.json' with { type: 'json' };

function entranceEmblem() {
  const shape = new T.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const { table, keys } = emblem[name];
    shape.setAttribute(name, new T.Float32BufferAttribute(keys.flatMap((key) => table[key]), 3));
  }
  shape.setIndex(emblem.index);
  // Unity's Arrival Finishes shader uses opaque, linear vertex colours and
  // fixed daylight. These facets have no metallic or daytime emission term.
  const finish = new T.ShaderMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    vertexShader: `
      varying vec3 tint, worldNormal;
      void main() {
        tint = color.rgb;
        worldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 tint, worldNormal;
      void main() {
        float light = .72 + .28 * dot(normalize(worldNormal), vec3(-.38, .74, .55));
        gl_FragColor = vec4(tint * light, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const crest = new T.Mesh(shape, finish);
  crest.name = 'Entrance skyline emblem';
  // Keep the original pivot, with the feet resting on the existing plinth.
  shape.computeBoundingBox();
  const scale = 1.54 / (shape.boundingBox.max.x - shape.boundingBox.min.x);
  crest.scale.setScalar(scale);
  crest.position.set(-4.56, 0.806 - shape.boundingBox.min.y * scale, 17.4);
  return crest;
}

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
  // Gate canopy with recessed light coves and fins.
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
        g.translate(w / 2, h / 2);
        g.rotate(-Math.PI / 2);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.letterSpacing = '3px';
        g.font = '800 39px Manrope, Arial';
        g.fillText('LIVE REAL ESTATE', 0, -21, 448);
        g.letterSpacing = '9px';
        g.font = '600 27px Manrope, Arial';
        g.fillText('EXHIBITION', 0, 25, 448);
      });
      label(flag, x + side * 0.58, 5.1, z, 1.1, 3.6);
    }
  }
  // A freestanding illuminated display, offset from the central carpet.
  const crest = entranceEmblem();
  scene.add(crest);
  for (const [y, r, h, c, finish] of [
    [0.31, 0.78, 0.62, navy, 'metal'],
    [0.625, 0.92, 0.065, 0x0654db, 'light'],
    [0.669, 0.93, 0.035, navy, 'metal'],
    [0.701, 0.93, 0.029, 0x00b9db, 'light'],
    [0.739, 0.935, 0.048, 0x073473, 'metal'],
    [0.779, 0.935, 0.036, 0x00dded, 'light'],
    [0.788, 0.81, 0.036, 0x081d45, 'metal'],
  ]) {
    box(-4.56, y, 17.4, r, h, r, c, finish, 0, rod);
  }
  return (t) => {
    // The source has a -15° parent yaw and a 24-second spin. Z is mirrored.
    crest.rotation.y = Math.PI / 12 - (t * Math.PI) / 12;
  };
}
