// Offline navigation in metres. The same padded rectangles govern walking
// and route planning, so every line drawn by the guide is walkable.
export function createRoutes(rects, padding = 0.36, graph = true) {
  const walls = [];
  const block = (left, right, back, front) => walls.push({ left, right, back, front });
  function obstacle({ x, z, w, d }) {
    if (![x, z, w, d].every(Number.isFinite) || w < 0 || d < 0)
      throw new RangeError('Expected a finite rectangular footprint');
    const a = w * 0.5 + padding,
      b = d * 0.5 + padding;
    block(x - a, x + a, z - b, z + b);
  }
  rects.forEach(obstacle);
  for (const x of [-7, 7]) obstacle({ x, z: -163, w: 5.2, d: 1.4 });
  // Exclude the outer corners where the building meets the narrower deck
  // and the approach. Doorway ends are inset by the visitor's clearance.
  block(-56, -21, -174, -156);
  block(21, 56, -174, -156);
  block(-56, -1.8, 12, 33);
  block(1.8, 56, 12, 33);
  for (const z of [12, -72, -156]) {
    block(-56, -2.5 + padding, z - 0.5, z + 0.5);
    block(2.5 - padding, 56, z - 0.5, z + 0.5);
  }

  // The walking camera, Miso and crowd probe the same static floor dozens of
  // times per frame. Include the far edge in the 8 m cell index so that
  // contact still counts even when a wall ends exactly on a cell boundary.
  const columns = 14, rows = 26;
  const column = (x) => Math.floor((x + 56) / 8);
  const row = (z) => Math.floor((z + 174) / 8);
  const cells = graph ? null : Array.from({ length: columns * rows }, () => []);
  if (cells) {
    for (const wall of walls) {
      const x0 = Math.max(0, column(wall.left)), x1 = Math.min(columns - 1, column(wall.right));
      const z0 = Math.max(0, row(wall.back)), z1 = Math.min(rows - 1, row(wall.front));
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) cells[j * columns + i].push(wall);
    }
  }
  function canEnter(x, z) {
    if (!(Math.abs(x) <= 55 - padding && z >= -172.8 && z <= 32)) return false;
    const nearby = cells ? cells[row(z) * columns + column(x)] : walls;
    for (const b of nearby) if (x >= b.left && x <= b.right && z >= b.back && z <= b.front) return false;
    return true;
  }

  if (!graph) return { canEnter };
  // Segment vs AABB separating axes. The two coordinate axes are cheap
  // early-outs. The third axis is the normal of the proposed segment.
  function visible(a, b) {
    const minX = Math.min(a.x, b.x),
      maxX = Math.max(a.x, b.x);
    const minZ = Math.min(a.z, b.z),
      maxZ = Math.max(a.z, b.z);
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const ax = Math.abs(dx),
      az = Math.abs(dz);
    for (const r of walls) {
      if (minX > r.right || maxX < r.left || minZ > r.front || maxZ < r.back) continue;
      const side = dz * (r.left + r.right - 2 * a.x) - dx * (r.front + r.back - 2 * a.z);
      if (Math.abs(side) <= az * (r.right - r.left) + ax * (r.front - r.back) + 1e-9) return false;
    }
    return true;
  }

  // Only convex corners of the obstacle union can bend a shortest path.
  // Leave a small positive margin so roundoff never places a turn on a wall.
  const vertices = [];
  for (const r of walls) {
    for (const x of [r.left - 0.028, r.right + 0.028]) {
      for (const z of [r.back - 0.028, r.front + 0.028]) {
        if (canEnter(x, z)) vertices.push({ x, z });
      }
    }
  }
  const n = vertices.length;
  const edges = vertices.map(() => []);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  for (let i = 0; i < n; ++i) {
    for (let j = 0; j < i; ++j) {
      if (!visible(vertices[i], vertices[j])) continue;
      const length = dist(vertices[i], vertices[j]);
      edges[i].push({ to: j, length });
      edges[j].push({ to: i, length });
    }
  }
  // Reuse scratch storage between queries. The start and destination are
  // temporary, so visitors can move freely without rebuilding the graph.
  const cost = new Float64Array(n),
    estimate = new Float64Array(n);
  const previous = new Int32Array(n),
    visited = new Uint8Array(n);
  function path(from, to) {
    const start = { x: from.x, z: from.z },
      end = { x: to.x, z: to.z };
    if (!canEnter(start.x, start.z) || !canEnter(end.x, end.z)) return [];
    if (start.x === end.x && start.z === end.z) return [start];
    if (visible(start, end)) return [start, end];
    for (let i = 0; i < n; ++i) {
      visited[i] = 0;
      previous[i] = -1;
      estimate[i] = dist(vertices[i], end);
      cost[i] = visible(start, vertices[i]) ? dist(start, vertices[i]) : Infinity;
    }
    for (;;) {
      let nearest = -1,
        best = Infinity;
      for (let i = 0; i < n; ++i) {
        if (!visited[i] && cost[i] + estimate[i] < best) {
          best = cost[i] + estimate[i];
          nearest = i;
        }
      }
      if (nearest < 0) return [];
      if (visible(vertices[nearest], end)) {
        const chain = [end];
        for (let i = nearest; i !== -1; i = previous[i]) chain.push(vertices[i]);
        chain.push(start);
        // Walk the predecessor chain from the start, pruning any intermediate
        // corner skipped by a direct sightline. Never expose internal vertices.
        const result = [start];
        for (let i = chain.length - 1; i > 0; ) {
          let j = 0;
          while (j < i - 1 && !visible(chain[i], chain[j])) ++j;
          result.push({ ...chain[j] });
          i = j;
        }
        return result;
      }
      visited[nearest] = 1;
      for (const edge of edges[nearest]) {
        const next = edge.to,
          candidate = cost[nearest] + edge.length;
        if (!visited[next] && candidate < cost[next]) {
          cost[next] = candidate;
          previous[next] = nearest;
        }
      }
    }
  }
  return { canEnter, path };
}
