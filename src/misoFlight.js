import { canEnter, ground } from './walk.js';

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

// Keep the companion out of the visitor's face and away from booth furniture.
// When a wall is close, bring Miso forward only as far as the free floor allows.
export function companionSlot(p, aspect, clear = canEnter) {
  const side = clamp(aspect * 1.25, 0.47, 1.04);
  const sn = Math.sin(p.yaw), cs = Math.cos(p.yaw);
  let best;
  for (const offset of [side, -side]) {
    const dx = 2.32 * sn + offset * cs;
    const dz = -2.32 * cs + offset * sn;
    let i = 1;
    while (i <= 12 && clear(p.x + dx * i / 12, p.z + dz * i / 12)) i++;
    const reach = (i - 1) / 12;
    if (!best || reach > best.reach)
      best = { x: p.x + dx * reach, z: p.z + dz * reach, reach };
    if (reach >= 0.85) break;
  }
  return best;
}

export function createMisoFlight(root, parts) {
  let age = 0, speed = 0, bank = 0, heading = 0;
  const pos = root.position;
  const desired = pos.clone();
  return function update(dt, t, slot, eye, wave, scale = 1) {
    if (!slot || scale <= 0) {
      root.visible = false;
      return;
    }
    const base = ground(slot);
    const hover = 0.052 * Math.sin(2.7 * t) + 0.016 * Math.sin(4.9 * t + 0.6);
    desired.set(slot.x, base + 1.48 + hover + speed * 0.085, slot.z);
    const reset = !root.visible || pos.distanceToSquared(desired) > 36;
    if (reset) {
      root.visible = true;
      age = speed = bank = 0;
      pos.copy(desired);
      pos.y -= 0.22;
      heading = Math.atan2(eye.x - pos.x, eye.z - pos.z);
    }
    age += dt;
    const x = pos.x, z = pos.z;
    pos.x = damp(x, desired.x, 9, dt);
    pos.z = damp(z, desired.z, 9, dt);
    pos.y = damp(pos.y, desired.y, 7, dt);
    if (!canEnter(pos.x, pos.z) && canEnter(slot.x, slot.z)) {
      pos.x = slot.x;
      pos.z = slot.z;
    }
    const vx = (pos.x - x) / Math.max(0.001, dt);
    const vz = (pos.z - z) / Math.max(0.001, dt);
    speed = damp(speed, Math.min(1, Math.hypot(vx, vz) / 3.6), 5.4, dt);
    // Shortest-arc turns keep the face toward the visitor through ±180°.
    const angle = Math.atan2(eye.x - pos.x, eye.z - pos.z) - heading;
    const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
    heading += turn * (1 - Math.exp(-9.5 * dt));
    const lateral = vx * Math.cos(heading) - vz * Math.sin(heading);
    bank = damp(bank, clamp(-0.065 * lateral - turn * 0.18, -0.34, 0.34), 6.4, dt);
    root.rotation.set(-speed * 0.15 + 0.021 * Math.sin(t * 2.7), heading, bank, 'YXZ');
    root.scale.setScalar(scale * (1 - Math.exp(-10 * age)));

    const greeting = wave ? 1 : clamp((1.8 - age) * 2, 0, 1);
    const nod = Math.sin(t * 3.5);
    const blink = (t + 0.09 * Math.sin(t)) % 3.68;
    parts.Head.rotation.set(
      -Math.atan2(eye.y - pos.y, Math.max(1, Math.hypot(eye.x - pos.x, eye.z - pos.z))) * 0.42 +
        speed * 0.1 + nod * (0.026 + 0.047 * greeting),
      clamp(turn * 0.55, -0.32, 0.32) + Math.sin(t * 1.6) * 0.11,
      -bank * 0.65 + 0.065 * Math.sin(t * 1.3),
    );
    parts.Eye_R.scale.y = parts.Eye_L.scale.y = clamp(Math.abs(blink - 1.94) / 0.092, 0.08, 1);
    parts.Paw_L.rotation.z = 0.13 + speed * 0.22 + greeting * (0.82 + 0.43 * Math.sin(8.7 * age));
    parts.Paw_R.rotation.z = -0.16 - 0.27 * speed - 0.08 * nod;
    parts.Ear_R.rotation.z = -0.07 * Math.sin(t * 3.1) + 0.34 * bank;
    parts.Ear_L.rotation.z = 0.07 * Math.sin(t * 3.1 + 0.48) + 0.34 * bank;
    parts.Boot_L.rotation.x = -0.38 * speed + 0.11 * nod;
    parts.Boot_R.rotation.x = -0.38 * speed - 0.11 * nod;
    parts.Ribbon.rotation.x = -0.49 * speed + 0.09 * Math.sin(t * 4.7);
    parts.Ribbon.rotation.z = -bank * 0.65;
    parts.Tail.rotation.y = Math.sin(t * 2.8) * (0.32 + 0.14 * speed) + bank;
    parts.Tail.rotation.x = 0.17 * Math.sin(t * 2.7 - 0.9) - 0.19 * speed;
  };
}
