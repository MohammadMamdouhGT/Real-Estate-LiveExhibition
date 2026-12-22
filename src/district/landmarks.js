import * as THREE from '../../vendor/three.module.js';

// Metres east and south of the tower. The footprints here are stylised,
// allowing each facade to be described by a few swept cross-sections.
export const landmarkSites = {
  burj: [-22, -2],
  opera: [-247, 173],
  address: [454, 352],
};

const tau = 2 * Math.PI;
const glass = 1,
  hotel = 2,
  theatre = 3,
  metal = 0;

// The facade is drawn in metres, so floor lines survive zooming. Smoothly
// integrate the fine mullions when they're too small to resolve from a bike.
function facadeMaterial() {
  return new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    vertexShader: `
      #include <fog_pars_vertex>
      attribute vec4 paint;
      varying vec4 surface;
      varying vec3 face, point;
      varying vec2 grid;
      void main() {
        surface = paint;
        point = (modelMatrix * vec4(position,1.)).xyz;
        face = mat3(modelMatrix) * normal;
        grid = uv;
        vec4 mvPosition = viewMatrix * vec4(point, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      varying vec4 surface;
      varying vec3 face, point;
      varying vec2 grid;
      float bar(float f, float width) {
        float spread = max(.0005, fwidth(f));
        float d = abs(fract(f + .5)-.5);
        float a = min(1., width / spread);
        float fade = smoothstep(.5 * abs(width-spread), .5 * (width+spread), d);
        return mix(a * (1.-fade), width, smoothstep(.55, .98, spread));
      }
      float randomCell(vec2 p) {
        vec3 q = fract(p.xyx * vec3(.1031, .11369, .13787));
        q += dot(q, q.yzx + 19.19);
        return fract((q.x + q.y) * q.z);
      }
      void main() {
        vec3 n = normalize(face);
        vec3 sun = normalize(vec3(-.58,.102,-1.));
        vec3 ray = normalize(point - cameraPosition);
        vec3 r = reflect(ray,n);
        float sky = clamp(r.y * 1.4 + .08, 0., 1.);
        float light = max(dot(n,sun), 0.);
        float edge = pow(1. - abs(dot(ray,n)), 3.);
        float sparkle = max(dot(sun,r),0.);
        vec3 silver = vec3(.18,.226,.29) + light * vec3(.85,.53,.3) + edge * .25;
        vec3 c;
        if (surface.w < .5) {
          c = surface.rgb * (.57 + light * vec3(.78,.70,.56)) + .06 * edge;
        } else {
          bool isHotel = surface.w > 1.5 && surface.w < 2.5;
          bool isOpera = surface.w > 2.5;
          vec2 pane = grid / vec2(isOpera ? 2.15 : 1.64, isHotel ? 4.0 : 3.9);
          float blinds = mix(randomCell(floor(pane)), .5, smoothstep(.5,1.,fwidth(pane.x)));
          float horizon = .5 + .5 * cos(r.x * 11. + r.z * 8.);
          float deep = .65 + .24 * horizon + .10 * sin(r.z * 12. + point.y * .023);
          vec3 reflection = mix(vec3(.44,.62,.7),vec3(.09,.30,.51),sky);
          reflection += vec3(.26,.17,.07) * max(0.,dot(r.xz,sun.xz));
          reflection *= deep * (.65 + .20 * n.z - .17 * n.x + .25 * light);
          reflection += .24 * edge + vec3(.95,.6,.28) * pow(sparkle,18.);
          
          c = reflection * surface.rgb * (.14 + .22*blinds);
          float suite = randomCell(floor(pane*vec2(.35,1.)));
          float lit = smoothstep(.76,.83,suite) * (.41+.56*blinds);
          c += vec3(1.15,.53,.19) * lit * (1.-bar(pane.y,.23)) * (1.-bar(pane.x,.11));
          c += vec3(1.65,.95,.49)*bar(pane.y/12.,.015);
          c += vec3(1.3,.56,.21)*pow(max(dot(r,sun),0.),12.);
          if(isOpera)c*=1.47;
          if(isOpera) c = mix(c, vec3(.84,.33,.075), smoothstep(.50,.86,blinds) * .34);
          // Shadow gap, transom, pressure caps and the main standing ribs.
          c *= 1. - bar(pane.y-.11, .18) * .48;
          c = mix(c, silver, bar(pane.y,.068) * .75);
          c = mix(c, silver, bar(pane.x,.070) * .82);
          c = mix(c, silver, bar(pane.x/4.,.052) * .8);
          if (isHotel) c = mix(c,vec3(.96,.84,.7)*(.6+light), bar(pane.y,.23));
        }
        c *= .71 + .29 * smoothstep(0.,26.,point.y);
        c += vec3(1.,.84,.67) * pow(sparkle,110.) * 1.45;
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

function batch() {
  const positions = [],
    normals = [],
    uvs = [],
    colors = [],
    indices = [];
  function vertex(p, n, u, rgb, type) {
    positions.push(...p);
    normals.push(...n);
    uvs.push(u, p[1]);
    colors.push(rgb.r, rgb.g, rgb.b, type);
    return positions.length / 3 - 1;
  }
  // Section points run clockwise when viewed from above. Each side gets
  // its own normal to catch a ribbon of sky or sun on the curved facades.
  function sweep(low, high, type, tint, close = true) {
    const color = new THREE.Color(tint);
    const total = low.length;
    let u = 0;
    for (let i = 0; i < total; ++i) {
      const j = (i + 1) % total,
        a = low[i],
        b = high[i],
        c = high[j],
        d = low[j];
      const asc = new THREE.Vector3().fromArray(b).sub(new THREE.Vector3().fromArray(a));
      const run = new THREE.Vector3().fromArray(d).sub(new THREE.Vector3().fromArray(a));
      const n = asc.cross(run).normalize().toArray();
      const k = vertex(a, n, u, color, type);
      vertex(b, n, u, color, type);
      u += run.length();
      vertex(c, n, u, color, type);
      vertex(d, n, u, color, type);
      indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
    if (close) {
      const start = positions.length / 3;
      const roof = new THREE.Color(0xc7c7bb);
      for (const p of high) vertex(p, [0, 1, 0], 0, roof, metal);
      for (let i = 1; i < total - 1; i++) indices.push(start, start + i + 1, start + i);
    }
  }
  function transform(x, z, angle, points) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    return points.map(([u, y, v]) => [x + u * c - v * s, y, z + u * s + v * c]);
  }
  function oval(x, z, width, depth, y, top, type, tint, angle = 0, sides = 32, scale = 1) {
    function rim(h, f) {
      return transform(
        x,
        z,
        angle,
        Array.from({ length: sides }, (_, i) => [
          f * width * Math.cos((tau * i) / sides),
          h,
          f * depth * Math.sin((tau * i) / sides),
        ]),
      );
    }
    sweep(rim(y, 1), rim(top, scale), type, tint);
  }
  function box(x, z, width, depth, y, top, type, tint, angle = 0) {
    const w = width / 2,
      d = depth / 2;
    const rect = (h) =>
      transform(x, z, angle, [
        [-w, h, -d],
        [w, h, -d],
        [w, h, d],
        [-w, h, d],
      ]);
    sweep(rect(y), rect(top), type, tint);
  }
  function finish(name, site, material) {
    const g = new THREE.BufferGeometry();
    for (const [key, values, d] of [
      ['position', positions, 3],
      ['normal', normals, 3],
      ['uv', uvs, 2],
      ['paint', colors, 4],
    ]) {
      g.setAttribute(key, new THREE.Float32BufferAttribute(values, d));
    }
    g.setIndex(indices);
    const mesh = new THREE.Mesh(g, material);
    mesh.name = name;
    mesh.position.set(site[0], 0, site[1]);
    return mesh;
  }
  return { sweep, transform, oval, box, finish };
}

function burjKhalifa() {
  const { oval, sweep, transform, finish } = batch();
  const pearl = 0xe4e6dd,
    bright = 0xf1f6fa,
    shade = 0x728996;
  // Three buttresses. The terraces recede in a spiral, one wing at a time.
  // Every exposed wing end has a round, ribbed curtain wall.
  const terrace = [
    [49, 193, 340, 471, 555, 618],
    [98, 239, 386, 499, 579, 638],
    [145, 291, 429, 531, 601, 658],
  ];
  oval(0, 0, 54, 54, 0, 10, glass, 0xacc7ca);
  oval(0, 0, 55, 55, 9.6, 11, metal, pearl);
  for (let side = 0; side < 3; ++side) {
    const a = 1.5 + (side * tau) / 3,
      dx = Math.cos(a),
      dz = Math.sin(a);
    const px = 46 * dx,
      pz = 46 * dz;
    oval(px, pz, 36, 26, 0, 8.4, glass, 0xc8d7dc, a);
    oval(px, pz, 38, 27, 8.4, 9.5, metal, pearl, a);
    for (let i = -8; i <= 8; i++) {
      const t = (i * Math.PI) / 16;
      const u = 46 + 37 * Math.cos(t),
        v = 26.5 * Math.sin(t);
      oval(dx * u - dz * v, dz * u + dx * v, 0.34, 0.34, 0, 8.4, metal, pearl, a, 6, 1.6);
    }
    oval(55 * dx, 55 * dz, 24, 19, 9.5, 14, glass, 0xbfcfda, a);
    oval(55 * dx, 55 * dz, 25, 20, 14, 14.8, metal, bright, a);
    for (let i = 0; i < 6; ++i) {
      const start = i ? terrace[side][i - 1] : 9;
      const end = terrace[side][i];
      const length = [76, 65, 54, 43, 32, 21][i];
      const width = [12.5, 12, 11.4, 10.7, 9.7, 8.1][i];
      const rim = (y, extra = 0) => {
        const r = width + extra;
        const points = [[0, y, -r - 2]];
        for (let j = 0; j <= 18; j++) {
          const arc = (j * Math.PI) / 18 - Math.PI / 2;
          points.push([length - width + Math.cos(arc) * r, y, Math.sin(arc) * r]);
        }
        points.push([0, y, r + 2]);
        return transform(0, 0, a, points);
      };
      sweep(rim(start), rim(end - 2.4), glass, bright, false);
      sweep(rim(end - 2.4, 0.1), rim(end - 0.8, 0.1), metal, shade, false);
      sweep(rim(end - 0.8, 0.4), rim(end, 0.4), metal, pearl);
      // Small mechanical enclosures sit inside the stepped parapet.
      oval(dx * (length - 7), dz * (length - 7), 4.4, 6.5, end, end + 2.4, metal, shade, a, 16);
      for (const sign of [-1, 1]) {
        for (let v = length - width; v > 8; v -= 11) {
          const depth = sign * (width + 2 * (1 - v / (length - width)));
          const x = dx * v - dz * depth,
            z = dz * v + dx * depth;
          oval(x, z, 0.52, 0.62, start, end - 0.25, metal, pearl, a, 6);
        }
      }
    }
  }
  // Core and telescoping crown of the tower.
  let start = 11;
  for (const [end, r] of [
    [193, 22],
    [340, 20.5],
    [471, 18.7],
    [555, 16],
    [618, 13.6],
    [674, 10.7],
    [703, 8.2],
    [723, 6.1],
    [744, 4.6],
    [759, 3.3],
  ]) {
    oval(0, 0, r, r, start, end - 1.1, glass, bright, 0, 36);
    oval(0, 0, r + 0.35, r + 0.35, end - 1.1, end, metal, pearl);
    start = end;
  }
  oval(0, 0, 2.1, 2.1, 759, 792, metal, shade, 0, 12, 0.68);
  oval(0, 0, 1.45, 1.45, 792, 828, metal, pearl, 0, 10, 0.38);
  return finish;
}

function operaHouse() {
  const { sweep, transform, oval, finish } = batch();
  // Dhow-like hull widening towards the water. A broad metallic eave
  // rises from the lower entry canopy into the bow.
  const angle = 0.2;
  function outline(scale, lift, portion) {
    return transform(
      0,
      0,
      angle,
      Array.from({ length: 80 }, (_, i) => {
        const a = (tau * i) / 80,
          x = Math.cos(a),
          z = Math.sin(a);
        const y = lift + portion * (25 + 12 * x + 4 * x * x);
        return [scale * 63 * x, y, scale * 35 * z * (1 + 0.24 * x)];
      }),
    );
  }
  sweep(outline(0.86, 0, 0), outline(0.98, 0, 0.95), theatre, 0xe1b48b);
  sweep(outline(0.99, 0, 0.94), outline(1.05, 0, 1), metal, 0xe3b481);
  sweep(outline(1.05, -0.2, 1), outline(1.05, 0.68, 1), metal, 0xffe4b2);
  for (let i = 0; i < 5; ++i) {
    const r = 0.975 + 0.012 * i;
    sweep(outline(r, 0.3, 0.95 + i * 0.01), outline(r, 0.53, 0.95 + i * 0.01), metal, 0xb48052, false);
  }
  oval(-6, 3, 37, 20, 15, 31, metal, 0xe7cbac, angle);
  oval(-6, 3, 35, 18, 31, 34, theatre, 0xe5c8ac, angle);
  oval(-6, 3, 37.5, 20, 34, 35, metal, 0xf3dfbc, angle);
  return finish;
}

function addressDowntown() {
  const { oval, box, finish } = batch();
  const stone = 0xe9d7bc,
    pale = 0xdde3e1,
    blue = 0xa6c0d2;
  const angle = 0.58;
  const along = (f, t) => [
    f * Math.cos(angle) - t * Math.sin(angle),
    f * Math.sin(angle) + t * Math.cos(angle),
  ];
  oval(-9, -8, 40, 53, 0, 16, hotel, pale, angle);
  oval(-9, -8, 41, 54, 16, 18, metal, stone, angle);
  box(...along(9, 0), 33, 34, 18, 229, glass, blue, angle);
  for (let side of [-1, 1]) {
    for (let j = 0; j < 3; ++j) {
      const p = along(-4 + j * 6, side * (19 + j * 4));
      const top = 208 - j * 32;
      oval(...p, 15 - j * 2, 12, 18, top, hotel, blue, angle, 20);
      oval(...p, 15.4 - j * 2, 12.6, top, top + 2.3, metal, stone, angle, 20);
    }
    box(...along(14, side * 15), 8, 3, 18, 241, metal, stone, angle);
    box(...along(-13, side * 13), 4, 3, 18, 254, metal, stone, angle);
  }
  oval(...along(-9, 0), 17, 18, 18, 247, hotel, pale, angle);
  oval(...along(-9, 0), 17.5, 18.5, 247, 250, metal, stone, angle);
  oval(...along(-7, 0), 15, 15, 250, 263, glass, blue, angle, 32, 0.83);
  oval(...along(-7, 0), 13.5, 13.5, 263, 266, metal, stone, angle);
  oval(...along(-7, 0), 9.3, 9.3, 266, 273, metal, stone, angle, 24, 0.41);
  oval(...along(-7, 0), 1.9, 1.9, 273, 302, metal, pale, angle, 10, 0.35);
  return finish;
}

export function createLandmarks(scene) {
  const material = facadeMaterial();
  const burj = burjKhalifa();
  const opera = operaHouse();
  const address = addressDowntown();
  scene.add(
    burj('Burj Khalifa', landmarkSites.burj, material),
    opera('Dubai Opera', landmarkSites.opera, material),
    address('Address Downtown', landmarkSites.address, material),
  );
}
