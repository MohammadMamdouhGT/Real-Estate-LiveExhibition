import { buildings, rects, sites } from './sites.js';
import { interior } from './interiors.js';
import { createRoutes } from './routes.js';

// Manual movement only tests the real architecture. For automatic walks, join
// two local navigation graphs to the shared concourse at their front approaches.
// A route to one company cannot cut through a neighbour's sales display.
const radius = 0.24;
export const rooms = sites.map((s) => interior(s));
const world = createRoutes(
  [
    ...buildings.filter((s) => s.n === 20).map((s) => s.rect),
    ...rooms.flatMap((r) => r.obstacles),
  ],
  radius,
  false,
);
const aisle = createRoutes(rects, radius);
const cache = new Map();
function local(i) {
  if (!cache.has(i)) {
    const walls = rects.filter((r) => r !== sites[i].rect);
    cache.set(i, createRoutes([...walls, ...rooms[i].obstacles], radius));
  }
  return cache.get(i);
}
export function boothAt({ x, z }, pad = 0) {
  return sites.findIndex(
    ({ rect: r }) => Math.abs(x - r.x) <= r.w * 0.5 + pad && Math.abs(z - r.z) <= r.d * 0.5 + pad,
  );
}
export function ground(pos) {
  const i = boothAt(pos);
  return i < 0 ? 0 : rooms[i].height;
}
export const canEnter = world.canEnter;
function join(...parts) {
  if (parts.some((p) => !p.length)) return [];
  return parts.flatMap((part, n) => (n === 0 ? part : part.slice(1)));
}
export function path(from, to) {
  const a = boothAt(from, radius),
    b = boothAt(to, radius);
  if (a === b) return (a < 0 ? aisle : local(a)).path(from, to);
  const start = a < 0 ? from : rooms[a].approach,
    end = b < 0 ? to : rooms[b].approach;
  return join(
    a < 0 ? [from] : local(a).path(from, start),
    aisle.path(start, end),
    b < 0 ? [to] : local(b).path(end, to),
  );
}
