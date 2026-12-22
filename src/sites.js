import fittings from './fittings.json' with { type: 'json' };
import { createRoutes } from './routes.js';

// Slot order is the order in BoothExperience. Coordinates are the platform centres,
// measured in the Unity hall's local frame. WebGL faces down -Z.
const plan = [
  [-76.25, -39.46, 0],
  [-31.25, -39.46, 0],
  [96.25, -39.46, 0],
  [141.25, -39.46, 0],
  [-89.75, -1.96, 90],
  [153.25, 6.04, 270],
  [-38, 22, 90],
  [99, 22, 270],
  [-89.75, 46.04, 90],
  [153.25, 54.04, 270],
  [-89.75, 94.04, 90],
  [-32.75, 92.54, 180],
  [31.75, 92.54, 180],
  [96.25, 92.54, 180],
  [153.25, 102.04, 270],
  [-71, 136, 180],
  [-1.25, 136.04, 180],
  [64.75, 136.04, 180],
  [117, 136, 180],
  [30.25, 32.54, 180],
];
const designOrder = [1, 2, 3, 7, 6, 9, 4, 8, 10, 11, 12, 13, 5, 14, 5, 9, 2, 4, 8, 15];
const types = [
  'Marina',
  'Aurelia',
  'Meridian',
  'Azure',
  'Coastal',
  'Residential Towers',
  'Villa Community',
  'Coastal Residences',
  'Business District',
  'Wave Canopy',
  'Stone Arcade',
  'Stepped Terraces',
  'Folded Roof',
  'Illuminated Rotunda',
  'Gallery Forum',
];
const k = 84 / 215.775;
function location(i) {
  const hall = i < 19 || i === 38 ? 1 : 2,
    n = i >= 38 ? 20 : (i % 19) + 1,
    design = designOrder[n - 1];
  const [ux, uz, yaw] = plan[n - 1];
  const cx = (ux - 32.5) * k,
    cz = 12 - (uz + 59) * k - (hall - 1) * 84;
  const a = ((180 - yaw) * Math.PI) / 180,
    nx = Math.round(Math.sin(a)),
    nz = Math.round(Math.cos(a));
  const [w, d] =
    n === 20
      ? [62.84, 50.09]
      : [1, 7, 8, 12, 14, 18].includes(n)
        ? [27.45, 19.93]
        : [2, 4, 5, 9, 17].includes(n)
          ? [41.18, 29.9]
          : [3, 6, 10, 11].includes(n)
            ? [38.43, 28.48]
            : [27.45, 17.43];
  const width = w * k,
    depth = d * k;
  const x = cx + (nx * depth) / 2,
    z = cz + (nz * depth) / 2;
  const front = (distance, side = 0) => ({
    x: x + nx * distance + nz * side,
    z: z + nz * distance - nx * side,
  });
  const rect = { x: cx, z: cz, w: nx ? depth : width, d: nx ? width : depth };
  const spec = fittings[n - 1];
  const lanternSide = width / 2 + (n === 4 ? 1.01 : -0.97);
  const [kioskSide, depthOffset] = spec?.kiosk || [0, 0];
  const kioskFront = depthOffset - depth / 2;
  const kiosk = { ...front(kioskFront, kioskSide), w: nx ? 0.72 : 2.3, d: nx ? 2.3 : 0.72 };
  const deckY =
    0.006 +
    1.0272 *
      [
        0.22, 0.135, 0.14, 0.135, 0.135, 0.14, 0.28, 0.216, 0.135, 0.14, 0.14, 0.28, 0.213, 0.216, 0.213,
        0.213, 0.135, 0.28, 0.213, 0.21,
      ][n - 1];
  const reception = spec
    ? { ...front(spec.staff[1] - depth / 2, spec.staff[0]), y: deckY, angle: a }
    : { ...front(-depth / 2 + (8.3 * depth) / 25, (-8.4 * width) / 24), y: 0.22, angle: a };
  let display;
  if (spec) {
    const [l, y, d, w, h] = spec.screen;
    display = { ...front(d - depth / 2, l), dist: d - depth / 2, side: l, y, width: w, height: h };
  }
  return {
    i,
    hall,
    n,
    design,
    type: types[design - 1],
    x,
    z,
    nx,
    nz,
    a,
    width,
    depth,
    front,
    rect,
    deckY,
    spec,
    kioskFront,
    kioskSide,
    lanternSide,
    reception,
    display,
    kiosk,
    number: String(i + 1).padStart(2, '0'),
    empty: true,
    name: 'Unassigned',
    ar: 'غير محجوز',
    logo: '',
    profile: null,
    projects: [],
  };
}
export const sites = Array.from({ length: 38 }, (_, i) => location(i));
export function assignCatalogue({ slots }) {
  if (slots?.length !== 38) throw new Error('Unexpected catalogue size');
  for (const s of sites) {
    const company = slots[s.i];
    s.empty = !company;
    s.profile = company;
    s.name = company?.name || 'Unassigned';
    s.ar = company?.ar || 'غير محجوز';
    s.logo = company?.logo || '';
    s.projects = company?.projects || [];
  }
}
export const buildings = sites.concat(location(38), location(39));
export const rects = buildings.map((s) => s.rect);
export const routes = createRoutes(rects);
for (const s of sites) {
  // Oblique views at the corners keep the next booth and kiosk out of the frame.
  const [distance, offset] = { 1: [6.7, -10], 4: [7.9, 10], 16: [8.38, 1.7] }[s.n] || [
    s.width * 0.705 + 0.85,
    0,
  ];
  for (let dist = distance; dist > 2.7; dist -= 0.25) {
    const q = s.front(dist, offset);
    if (!routes.canEnter(q.x, q.z) || routes.path(q, s.front(0.56)).length !== 2) continue;
    const yaw = Math.atan2(s.rect.x - q.x, q.z - s.rect.z);
    s.view = { ...q, y: 1.78, yaw, pitch: s.n === 1 ? 0.091 : 0.123 };
    break;
  }
  if (!s.view) throw new Error('No clear approach to ' + s.number);
}
