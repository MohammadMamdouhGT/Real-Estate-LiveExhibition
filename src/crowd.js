import { sites, buildings, routes, rects } from './sites.js';
import { createRoutes } from './routes.js';

export const guests = [];
const order = [5, 1, 6, 4, 3, 2, 7, 0, 6, 3, 1, 0, 2, 4, 5, 7, 1, 2, 5, 4, 6, 0, 7, 3];
function attend(place) {
  guests.push({ ...place, style: order[guests.length % order.length] });
}

// Leave a sight line from every company shortcut to the centre of its stand.
function clear(p) {
  if (!routes.canEnter(p.x, p.z)) return false;
  for (const { x, z, view } of sites) {
    const dx = view.x - x,
      dz = view.z - z;
    const t = Math.max(0, Math.min(1, ((p.x - x) * dx + (p.z - z) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x + t * dx - p.x, z + t * dz - p.z) < 1.38) return false;
  }
  return guests.every((g) => g.walk || Math.hypot(g.x - p.x, g.z - p.z) > 1.12);
}
function face(a, b, chat) {
  attend({ ...a, angle: Math.atan2(b.x - a.x, b.z - a.z), chat });
}
function talk(a, b) {
  face(a, b, true);
  face(b, a, guests.length % 3 === 0);
}
for (const s of buildings) {
  // Stand to one side of the aisle, clear of the interactive sign and entrance.
  const pair = s.n === 20 || (s.n + 2 * s.hall) % 5 < 2;
  for (const side of [-1, 1]) {
    const lateral = side * (s.width / 2 - (side < 0 ? 1.31 : 2.81));
    const distance = 1.03 + ((s.i * 13) % 5) * 0.13;
    const a = s.front(distance, lateral);
    const b = s.front(distance + 1.06, lateral - side * 0.79);
    if (!clear(a)) continue;
    if (pair && clear(b)) talk(a, b);
    else face(a, s.front(0, lateral - side * 0.58), false);
    break;
  }
}
for (const s of buildings.filter((s) => s.n === 20)) {
  const dz = (s.hall - 1) * -84;
  talk({ x: -6.9, z: dz + 3.2 }, { x: -5.65, z: dz + 3.49 });
  talk({ x: 4.24, z: dz - 0.25 }, { x: 5.13, z: dz - 1.25 });
}
// Deck visitors frame the skyline, leaving the railing overlook open.
talk({ x: 8.4, z: -167.2 }, { x: 9.5, z: -166.5 });
talk({ x: -10.3, z: -164.6 }, { x: -11.45, z: -164.03 });
attend({ x: -5.8, z: -171.6, angle: 3.05 });
attend({ x: 13.6, z: -170.8, angle: -2.9 });
// Outside the velvet ropes, between the garden beds.
talk({ x: -3.48, z: 14.53, y: -0.06 }, { x: -4.69, z: 14.79, y: -0.06 });
talk({ x: 4.77, z: 22.72, y: -0.06 }, { x: 5.65, z: 23.64, y: -0.06 });
attend({ x: 3.74, z: 14.72, y: -0.06, angle: -1.34 });

// Exhibition Hall.unity, Hall roaming point 1–72. Positions are in metres
// in the walkthrough's frame. Hall 2 uses the same layout shifted by 84 m.
const stops = [
  [0.276, 9.912],
  [0.276, -11.888],
  [-15.296, 9.912],
  [15.847, 9.912],
  [-9.067, -2.545],
  [10.005, -2.545],
  [-33.849, -67.946],
  [-15.296, -30.574],
  [12.733, -33.689],
  [47.299, -3.65],
  [9.619, -46.146],
  [-27.754, -27.46],
  [-15.296, -43.032],
  [28.305, -27.46],
  [12.733, -11.888],
  [-12.182, -11.888],
  [0.276, 0.569],
  [31.419, -46.146],
  [22.076, -11.888],
  [-37.097, -36.803],
  [-30.868, -11.888],
  [31.419, -36.803],
  [-9.067, -36.803],
  [31.419, -11.888],
  [18.764, -46.146],
  [40.762, -39.917],
  [-9.067, -49.26],
  [-30.868, -33.689],
  [-21.525, -33.689],
  [-15.296, 0.569],
  [-9.067, 6.798],
  [-5.953, -8.774],
  [3.39, -5.659],
  [6.504, 6.798],
  [6.504, -36.803],
  [12.733, 3.684],
  [15.847, -5.659],
  [18.962, -30.574],
  [-33.982, -52.375],
  [12.733, -24.345],
  [15.847, -39.917],
  [-18.411, -49.26],
  [-33.982, -61.718],
  [-24.639, -11.888],
  [-21.525, -27.46],
  [-15.296, -5.659],
  [-15.296, -24.345],
  [-15.296, -36.803],
  [-9.067, -43.032],
  [6.504, -11.888],
  [12.733, -18.117],
  [-30.868, -5.659],
  [6.501, -61.718],
  [6.504, -52.375],
  [15.847, -52.375],
  [43.406, -3.766],
  [-18.411, -11.888],
  [-33.982, -43.032],
  [34.534, -52.375],
  [-15.296, -18.117],
  [-40.211, -52.375],
  [-33.982, -27.46],
  [3.295, -42.886],
  [-40.211, -33.689],
  [-40.211, -39.917],
  [-33.982, -8.774],
  [-27.754, -8.774],
  [-24.639, -30.574],
  [-18.411, -39.917],
  [-12.182, 3.684],
  [-12.182, -39.917],
  [-12.182, -46.146],
];
const distance2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
let doorway = false;
export const gateBusy = () => doorway;
const walkSpeed = 84 / 215.775;

// Build only after assignment. The guide GLBs serve both as staff and as
// independent visitors. Each full hall has three rounds of 12 looks less one.
export function createCrowd(placements, random = Math.random) {
  const people = placements.map((p) => ({ ...p }));
  for (const site of buildings) {
    if (!site.reception || (site.n !== 20 && site.empty)) continue;
    const female = site.n === 20 ? site.hall === 1 : site.i % 2 === 1;
    people.push({ ...site.reception, height: 1.98, style: female ? 9 : 8, chat: true, staff: site });
  }
  const halls = [1, 2].map((hall) => roamingHall(hall, people, random));
  for (const hall of halls) people.push(...hall.walkers);
  // A manual step or camera probe may start inside a personal space after
  // fast travel. Always allow it to move out, never further into the person.
  function canPass(oldX, oldZ, x, z, radius = 0.6) {
    for (const person of people) {
      const dx = x - person.x, dz = z - person.z;
      if (Math.abs(dx) >= radius || Math.abs(dz) >= radius) continue;
      const gap = dx * dx + dz * dz;
      if (gap < radius * radius && gap < (oldX - person.x) ** 2 + (oldZ - person.z) ** 2) return false;
    }
    return true;
  }
  return {
    people,
    canPass,
    advance(dt, player) {
      // Split long steps for consistent steering on slow machines.
      for (const h of halls) {
        for (const p of h.walkers) p.travel = 0;
        for (let t = dt; t > 0; t -= 0.075) h.tick(Math.min(t, 0.075), player);
      }
      doorway = halls[0].walkers.some((p) => p.arriving && Math.abs(p.x) < 3 && Math.abs(p.z - 12) < 4);
    },
  };
}

function roamingHall(hall, guests, random) {
  const dz = (hall - 1) * -84;
  const fixed = guests.filter((g) => g.z > dz - 72 && g.z < dz + 12 && !g.staff);
  const nav = createRoutes(
    [...rects, ...fixed.map((g) => ({ x: g.x, z: g.z, w: 0.65, d: 0.65 }))],
    0.48,
    false,
  );
  const points = stops.map(([x, z]) => ({ x, z: z + dz }));
  // Keep the source anchors when clear; shift any blocked by a conversation.
  for (const a of points) {
    if (nav.canEnter(a.x, a.z)) continue;
    search: for (let r = 0.5; r < 6; r += 0.5)
      for (let j = 0; j < 8; j++) {
        const x = a.x + r * Math.cos((j * Math.PI) / 4),
          z = a.z + r * Math.sin((j * Math.PI) / 4);
        if (nav.canEnter(x, z) && points.every((b) => b === a || distance2(b, { x, z }) > 3)) {
          a.x = x;
          a.z = z;
          break search;
        }
      }
  }
  const occupied = sites.filter((s) => s.hall === hall && !s.empty).length;
  // Both walkthrough halls remain open even for small catalogues.
  const count = Math.max(12, Math.round((35 * occupied) / 19));
  const arrivals = hall === 1 ? Math.round((count * 12) / 35) : 0;
  const walkers = [];
  const shuffled = [...points];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  // Stagger arrivals on opposite sides of the carpet. Other starts are
  // distributed across the main aisles before filling the outer aisles.
  const initial =
    hall === 1 ? [59, 46, 31, 33, 34, 36, 39, 41, 45, 50] : [50, 35, 31, 32, 34, 37, 38, 40, 46, 51];
  if (occupied > 0 && occupied < 7) {
    // Sparse catalogues start in front of the first assigned booth rather
    // than at the forum. Put one moving guest in each active aisle.
    for (const s of sites.filter((s) => s.hall === hall && !s.empty).reverse()) {
      const front = s.front(5.4, 0.27 * s.width);
      const stop = [...points].sort((a, b) => distance2(front, a) - distance2(front, b))[0];
      const id = points.indexOf(stop);
      if (initial.includes(id)) initial.splice(initial.indexOf(id), 1);
      initial.unshift(id);
    }
  }
  const starts = [
    ...initial.map((i) => points[i]),
    ...shuffled.filter((p) => !initial.includes(points.indexOf(p))),
  ];
  const styles = hall === 1 ? [10, 3, 8, 2, 4, 7, 0, 9, 11, 1, 6, 5] : [4, 8, 2, 10, 5, 3, 11, 6, 9, 1, 0, 7];
  for (let i = 0; i < count; i++) {
    const style = styles[i % 12];
    const arriving = i < arrivals;
    let start;
    if (arriving) {
      // The flight ends at z=22. Keep the landing and camera approach clear,
      // with alternating arrivals already walking ahead towards Gate 1.
      start = { x: (i % 2 ? -1 : 1) * (0.94 + random() * 0.59), z: 12.36 + 0.61 * i + random() * 0.22 };
    } else {
      let n = starts.findIndex(
        (p) =>
          walkers.every((v) => distance2(v, p) > (style === v.style ? 18 : 5)) &&
          fixed.every((g) => g.style !== style || distance2(g, p) > 15),
      );
      start = starts.splice(Math.max(0, n), 1)[0];
    }
    const p = {
      ...start,
      walk: true,
      hall,
      style,
      arriving,
      angle: Math.PI,
      speed: (3 + 0.2 * random()) * walkSpeed,
      stalled: 0,
      travel: 0,
      goal: null,
      previous: null,
    };
    walkers.push(p);
  }
  function visible(a, b, d) {
    const n = Math.ceil(d / 0.4);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (!nav.canEnter(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false;
    }
    return true;
  }

  // Give every walker its own destination and route history. Prefer ~28 Unity
  // units of travel with open space at the far end and room for same-look guests.
  function choose(p, player) {
    let goal = null,
      best = 0;
    for (const b of points) {
      if (b === p.goal) continue;
      const dx = b.x - p.x,
        dz = b.z - p.z,
        d = Math.sqrt(dx * dx + dz * dz);
      if (d < 2.5 || d > 30) continue;
      let score = random() / (1 + Math.abs(d - 11) * 0.21);
      if (p.goal) {
        score *= 1 + (0.65 * (Math.sin(p.angle) * dx + Math.cos(p.angle) * dz)) / d;
        if (p.previous === b) score *= 0.04;
      }
      if (score <= best) continue;
      if (player && distance2(player, b) < 5) score *= 0.12;
      for (const q of walkers) {
        if (q === p) continue;
        const gap = Math.min(distance2(q, b), q.goal ? distance2(q.goal, b) : Infinity);
        if (q.goal === b || (p.goal && q.previous === b && q.goal === p.goal)) score *= 0.005;
        if (gap < 5 || (gap < 16 && q.style === p.style)) score *= 0.05;
        else if (gap < 17) score *= 0.75;
        if (score <= best) break;
      }
      if (score > best && visible(p, b, d)) {
        goal = b;
        best = score;
      }
    }
    if (!goal) return;
    p.previous = p.goal;
    p.goal = goal;
    p.stalled = 0;
  }
  for (const p of walkers) {
    if (p.arriving) p.goal = { x: p.x * 0.75, z: 8.4 };
    else choose(p);
    if (p.goal) p.angle = Math.atan2(p.goal.x - p.x, p.goal.z - p.z);
  }

  function step(p, dt, player) {
    if (p.arriving && p.z < 9.2) p.arriving = false;
    if (!p.arriving && (!p.goal || distance2(p, p.goal) < 0.42 || p.stalled > 0.72)) choose(p, player);
    if (!p.goal) return;
    // A visitor can get pinned between a stationary viewer and the velvet rope.
    // Step back until there is room to pass on the open side of the carpet.
    if (p.arriving && player && p.stalled > 0.3 && !p.pass && distance2(p, player) < 3) {
      const side = player.x > 0 ? -1 : 1;
      p.pass = { x: 1.24 * side, z: Math.min(31.86, player.z + 1.34), side };
      p.stalled = 0;
    }
    if (p.pass && (Math.abs(p.pass.x - p.x) < 0.33 || !p.arriving || !player || distance2(player, p) > 14))
      p.pass = null;
    const destination = p.pass || p.goal;
    const dx = destination.x - p.x,
      dz = destination.z - p.z,
      d = Math.hypot(dx, dz);
    if (d < 0.001) {
      p.stalled += dt;
      return;
    }
    const ux = dx / d,
      uz = dz / d;
    let avoid = 0,
      pace = 1;
    function reserve(q, personal) {
      const x = q.x - p.x,
        z = q.z - p.z;
      if (Math.abs(x) > 3 || Math.abs(z) > 3) return;
      const along = x * ux + z * uz,
        side = x * uz - z * ux;
      if (along < -0.05 || along > 2.8 || Math.abs(side) > personal) return;
      const weight = (1 - Math.abs(side) / personal) * (1 - along / 2.8);
      avoid += (side > 0 ? -1 : 1) * weight * 2;
      if (along < 1.35) pace = Math.min(pace, 1 - 0.7 * weight);
    }
    for (const q of walkers) if (q !== p) reserve(q, p.style === q.style ? 1.65 : 1.02);
    if (player && !p.pass) reserve(player, 1.45);
    if (p.pass && player && Math.abs(player.x - p.x) < 1.03 && player.z + 0.97 > p.z) {
      avoid = 0;
    }
    let aim = Math.atan2(dx, dz) + Math.atan(avoid);
    if (p.pass && player && Math.abs(player.x - p.x) < 1.03 && player.z + 0.97 > p.z) aim = 0;
    // Look one stride ahead. At corners, prefer the side that still points
    // along the desired route rather than stopping against the wall.
    function room(a) {
      return nav.canEnter(p.x + 0.52 * Math.sin(a), p.z + 0.52 * Math.cos(a));
    }
    if (!room(aim)) {
      const side = avoid > 0 ? -1 : 1;
      for (const angle of [0.48, -0.48, 0.98, -0.98, 1.55, -1.55]) {
        const alternative = aim + angle * side;
        if (room(alternative)) {
          aim = alternative;
          break;
        }
      }
    }
    const turn = Math.atan2(Math.sin(aim - p.angle), Math.cos(aim - p.angle));
    p.angle += Math.min(4.1 * dt, Math.max(-4.1 * dt, turn));
    const stride = dt * p.speed * pace * Math.max(0, Math.cos(turn * 0.8));
    const x = p.x + stride * Math.sin(p.angle),
      z = p.z + stride * Math.cos(p.angle);
    const clear = (q, min) => {
      const rx = q.x - x,
        rz = q.z - z;
      if (Math.abs(rx) >= min || Math.abs(rz) >= min) return true;
      const r2 = rx * rx + rz * rz;
      return r2 >= min * min || r2 > distance2(q, p);
    };
    let ok = nav.canEnter(x, z) && (!player || clear(player, 0.82));
    if (ok)
      for (const q of walkers)
        if (q !== p && !clear(q, 0.72)) {
          ok = false;
          break;
        }
    if (ok) {
      p.travel += stride;
      p.x = x;
      p.z = z;
    }
    p.stalled = ok && stride > dt * 0.16 ? 0 : p.stalled + dt;
  }
  return {
    walkers,
    tick(dt, player) {
      for (const p of walkers) step(p, dt, player);
    },
  };
}
