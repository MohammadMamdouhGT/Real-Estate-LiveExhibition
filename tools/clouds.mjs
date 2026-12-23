// Optional offline bake. Run node tools/clouds.mjs with sharp installed.
// The PNG is a linear data texture: opacity, direct sunlight and diffuse
// skylight, both light channels premultiplied for correct mip filtering.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const sharp = createRequire(import.meta.url)('sharp');
const width = 3072, height = 672, ppd = width / 360;
const pixels = Buffer.alloc(width * height * 3);
let seed = 35437;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const lut = Float32Array.from({ length: 65536 }, () => random() - 0.5);
const clamp = (v) => Math.max(0, Math.min(v, 1));
const curve = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + t * (b - a);
function plane(k, x, y) {
  return mix(mix(lut[k & 65535], lut[(k + 1) & 65535], x),
    mix(lut[(k + 277) & 65535], lut[(k + 278) & 65535], x), y);
}
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const id = i + j * 277 + k * 7283;
  x = curve(x - i);
  y = curve(y - j);
  return mix(plane(id, x, y), plane(id + 7283, x, y), curve(z - k));
}
// Use a local tangent volume for each bank. The view points down its Z
// axis. Flatten the condensate near the common condensation altitude.
function bank(azimuth, base, loft, span, count, opacity = 1) {
  const w = Math.ceil(span * 1.45 * ppd), h = Math.ceil(loft * 1.75 * ppd);
  const depth = 40, stride = w * h, density = new Float32Array(stride * depth);
  const scale = loft * ppd, dz = 1.65 / depth, top = 1.42;
  const offset = 182 * random();
  // Accumulate soft, overlapping cores. A second generation of smaller
  // caps keeps the outline irregular, especially along the sun-facing rim.
  function puff(cx, cy, cz, r, stretch) {
    const rx = r * stretch;
    const left = Math.max(0, Math.floor(w / 2 + (cx - rx * 1.25) * scale));
    const right = Math.min(w, Math.ceil(w / 2 + (cx + rx * 1.25) * scale));
    for (let k = 0; k < depth; k++) {
      const z2 = ((k * dz - 0.825 - cz) / r) ** 2;
      if (z2 > 1.55) continue;
      for (let j = 0; j < h; j++) {
        const radial = z2 + ((top - j / scale - cy) / r) ** 2;
        if (radial > 1.55) continue;
        for (let i = left; i < right; i++) {
          const index = k * stride + j * w + i;
          const v = 1.55 - radial - (((i - w / 2) / scale - cx) / rx) ** 2;
          density[index] = Math.max(density[index], v * r);
        }
      }
    }
  }
  for (let i = 0; i < count; i++) {
    const u = (i + random()) / count;
    const x = (u - 0.5) * span / loft, z = (random() - 0.5) * 0.45;
    const r = (0.08 + 0.34 * random()) * (0.53 + 0.47 * Math.sin(Math.PI * u));
    const y = r * (0.33 + 0.72 * random()) - 0.04;
    puff(x, y, z, r, 1.76);
    puff(x, 0.056, z, 0.156, 3.35);
    for (let n = 0; n < 7; n++)
      puff(x + (random() - 0.5) * 2.38 * r, y + random() * r, z + (random() - 0.5) * r,
        r * (0.32 + 0.48 * random()), 1.12);
  }
  for (let k = 0; k < depth; k++) {
    const z = k * dz * 3;
    for (let j = 0; j < h; j++) {
      const y = top - j / scale;
      for (let i = 0; i < w; i++) {
        const id = k * stride + j * w + i;
        if (density[id] === 0) continue;
        const x = i / scale + offset;
        const detail = noise(x * 3, y * 3, z) + 0.52 * noise(x * 7, y * 7, z * 2.3) +
          0.27 * noise(x * 15, y * 15, z * 5) + 0.16 * noise(x * 32, y * 32, z * 10) +
          0.09 * noise(x * 67, y * 67, z * 21);
        const core = density[id] - 0.19 + 0.39 * detail;
        const floor = y + 0.058 + 0.15 * noise(x * 1.6, 0, z) + 0.13 * detail;
        density[id] = clamp(core * 4.6) * clamp(floor * 8);
      }
    }
  }
  // March towards the low western sun. Longer steps farther from the
  // sample approximate the widening light cone through the moist air.
  const angle = (-22.35 - azimuth) * Math.PI / 180;
  const sx = Math.sin(angle), sz = Math.cos(angle);
  const sy = 0.091 - sz * Math.sin((base + loft * 0.36) * Math.PI / 180);
  const steps = [0.023, 0.057, 0.105, 0.181, 0.305, 0.51, 0.85, 1.36].map((d, i) => ({
    x: Math.round(sx * d * scale), y: Math.round(-sy * d * scale),
    z: Math.round(sz * d / dz), weight: 0.03 * 1.56 ** i,
  }));
  for (let j = 0; j < h; j++) {
    const row = height - 1 - Math.round((base + loft * top) * ppd) + j;
    if (row < 0 || row >= height) continue;
    for (let i = 0; i < w; i++) {
      let transmission = 1, direct = 0, diffuse = 0;
      for (let k = 0; k < depth && transmission > 0.006; k++) {
        const id = k * stride + j * w + i;
        if (!density[id]) continue;
        let optical = 0;
        for (const s of steps) {
          const x = i + s.x, y = j + s.y, z = k + s.z;
          if (x < 0 || x >= w || z < 0 || z >= depth || y < 0 || y >= h) break;
          optical += density[z * stride + y * w + x] * s.weight;
        }
        const absorbed = transmission * (1 - Math.exp(-density[id] * 9.5 * dz));
        direct += absorbed * (0.66 * Math.exp(-optical * 10) + 0.34 * Math.exp(-optical * 2.2));
        diffuse += absorbed * clamp(top - j / scale + 0.17);
        transmission -= absorbed;
      }
      if (transmission === 1) continue;
      const col = (Math.round((azimuth + 180) * ppd - w / 2) + i + width) % width;
      const id = (row * width + col) * 3;
      const alpha = (1 - transmission) * opacity;
      for (const [lane, value] of [alpha, direct * opacity, diffuse * opacity].entries())
        pixels[id + lane] = Math.min(255, Math.round(value * 255 + pixels[id + lane] * (1 - alpha)));
    }
  }
}

// Bearing, apparent base elevation, vertical scale, spread, cores, opacity.
// Leave a window at -8° for the spire during both the descent and deck view.
for (const layer of [
  [-47, 10, 15, 45, 10], [-25, 18, 9, 31, 8], [-16, 6, 5, 17, 9, 0.73],
  [15, 11, 14, 34, 9], [32, 8, 6, 31, 9], [50, 18, 18, 34, 9],
  [-72, 20, 15, 41, 12], [-83, 6, 8, 30, 10], [-110, 12, 19, 42, 10],
  [85, 8, 14, 36, 9], [118, 14, 17, 39, 12], [149, 6, 11, 36, 10],
  [-151, 9, 18, 45, 10], [177, 20, 17, 37, 9], [-26, 36, 16, 43, 11],
  [18, 28, 18, 36, 10], [82, 39, 20, 56, 13], [-95, 42, 17, 58, 13],
  [-165, 42, 24, 57, 10], [146, 32, 16, 34, 9],
  [-49, 7.3, 5, 36, 19, 0.56], [39, 14, 5, 28, 15, 0.67], [-34, 26, 7, 37, 16, 0.58],
  [19, 23, 7, 37, 13, 0.53], [49, 9, 9, 33, 14, 0.65],
]) bank(...layer);
await sharp(pixels, { raw: { width, height, channels: 3 } })
  .png().toFile(fileURLToPath(new URL('../assets/clouds.png', import.meta.url)));
