import { canEnter, ground } from './walk.js';

// The walkable point is always the visitor's feet. A separate boom follows
// the visitor and shortens smoothly at counters, kiosk bodies and walls.
export function followCamera(player) {
  let distance = 0,
    x = 0,
    z = 0,
    yaw = 0,
    initialized = false;
  return function follow(p, camera, dt, active, visible) {
    const dx = p.x - x,
      dz = p.z - z;
    const step = Math.hypot(dx, dz);
    const cut = !initialized || step > Math.max(1, dt * 9);
    initialized = true;
    x = p.x;
    z = p.z;
    if (!visible) {
      distance = 0;
      player.setVisible(false);
      return;
    }
    const speed = cut ? 0 : step / Math.max(0.001, dt);
    const heading = speed > 0.07 ? Math.atan2(dx, -dz) : p.yaw;
    const delta = heading - yaw;
    yaw = cut ? heading : yaw + Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 12));
    const close = active >= 0;
    const len = close ? 2.36 : 3.42;
    const shoulder = camera.aspect < 0.85 ? 0.08 : 0.17;
    const sin = Math.sin(p.yaw),
      cos = Math.cos(p.yaw);
    const ax = -sin + cos * shoulder,
      az = cos + sin * shoulder;
    let safe = len;
    for (let t = 0.14; t <= len + 0.1; t += 0.093) {
      if (!canEnter(x + ax * t, z + az * t)) {
        safe = Math.max(0, t - 0.14);
        break;
      }
    }
    distance =
      cut || !distance ? safe : Math.min(safe, distance + (safe - distance) * (1 - Math.exp(-dt * 7)));
    // When a wall closes in, move to the visitor's eyes and hide the head.
    if (distance < 1.18) {
      player.setVisible(false);
      return;
    }
    const feet = ground(p);
    player.setVisible(true);
    player.update({ x, y: feet, z, yaw, speed: Math.min(speed, 2.44) }, dt);
    const high = Math.min(1.15, Math.max(-0.18, 0.86 - distance * Math.sin(p.pitch) * 0.78));
    camera.position.set(x + ax * distance, feet + 1.69 + high, z + az * distance);
    const elevation = Math.atan2(high + 0.14, distance + 1.2);
    camera.rotation.set(0.57 * p.pitch - elevation, -p.yaw, 0, 'YXZ');
  };
}
