// The camera looks down -Z. Positive yaw turns right, positive pitch looks up.
// Use incremental deltas so reversing a drag at the pitch limit works immediately.
export function lookAround(pose, dx, dy) {
  pose.yaw += dx * 0.0043;
  pose.pitch = Math.min(1.28, Math.max(-1.12, pose.pitch - dy * 0.0035));
}

export const fastCharacterSpeed = 3.2;

export function walkSpeed(solo, inside, fast, onRoute = false, guided = false) {
  if (!solo) return fast ? fastCharacterSpeed : onRoute ? 2.44 : 1.88;
  if (inside) return fast ? 3.65 : onRoute ? 2.4 : 2.3;
  if (fast) return 7.8;
  return onRoute ? (guided ? 5.65 : 4.2) : 4.45;
}

// Normalize diagonals but retain the analog stick's slower partial deflections.
export function walkStep(pose, right, forward, distance, canEnter) {
  const stride = distance / Math.max(1, Math.hypot(right, forward));
  const sin = Math.sin(pose.yaw), cos = Math.cos(pose.yaw);
  const dx = (sin * forward + cos * right) * stride;
  const dz = (-cos * forward + sin * right) * stride;
  const slices = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.2));
  for (let j = 0; j < slices; j++) {
    if (canEnter(pose.x + dx / slices, pose.z)) pose.x += dx / slices;
    if (canEnter(pose.x, pose.z + dz / slices)) pose.z += dz / slices;
  }
}
