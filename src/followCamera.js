import { canEnter, ground } from './walk.js';
import { fastCharacterSpeed } from './tourControls.js';
import { Euler, Quaternion } from '../vendor/three.module.js';

export const gate = Object.freeze({ x: 0, y: 1.68, z: 22, yaw: 0, pitch: 0.061 });
const boom = 3.42;
const shoulderOffset = (aspect) => aspect < 0.85 ? 0.08 : 0.17;
const height = (pitch, distance) => Math.min(1.15, Math.max(-0.18, 0.86 - distance * Math.sin(pitch) * 0.78));
const tilt = (pitch, high, distance) => 0.57 * pitch - Math.atan2(high + 0.14, distance + 1.2);
const high = height(gate.pitch, boom);
const soloAngle = new Quaternion().setFromEuler(new Euler(gate.pitch, 0, 0));
const chaseAngle = new Quaternion().setFromEuler(new Euler(tilt(gate.pitch, high, boom), 0, 0));

// Ease directly into the chosen camera. No second dolly through the entrance.
export function landCamera(camera, t, withCharacter) {
  const u = Math.min(1, Math.max(0, (t - 0.76) / 0.24));
  if (!u) return;
  const k = u * u * (3 - 2 * u);
  const pos = camera.position;
  pos.x += ((withCharacter ? boom * shoulderOffset(camera.aspect) : 0) - pos.x) * k;
  pos.y += ((withCharacter ? 1.69 + high : gate.y) - pos.y) * k;
  pos.z += (gate.z + (withCharacter ? boom : 0) - pos.z) * k;
  camera.quaternion.slerp(withCharacter ? chaseAngle : soloAngle, k);
}

// The walkable point is always the visitor's feet. A separate boom follows
// the visitor and shortens smoothly at counters, kiosk bodies and walls.
export function followCamera(player, canPass = () => true) {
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
    const len = close ? 2.36 : boom;
    const shoulder = shoulderOffset(camera.aspect);
    const sin = Math.sin(p.yaw),
      cos = Math.cos(p.yaw);
    const ax = -sin + cos * shoulder,
      az = cos + sin * shoulder;
    let safe = len, visitorLimit = len;
    for (let t = 0.14; t <= len + 0.1; t += 0.093) {
      if (!canEnter(x + ax * t, z + az * t)) {
        safe = Math.max(0, t - 0.14);
        break;
      }
      // People can pass beneath the boom. Only walls should force first person.
      if (visitorLimit === len && !canPass(x, z, x + ax * t, z + az * t, 0.34))
        visitorLimit = Math.max(1.65, t - 0.14);
    }
    safe = Math.min(safe, visitorLimit);
    distance =
      cut || !distance ? safe : Math.min(safe, distance + (safe - distance) * (1 - Math.exp(-dt * 7)));
    // When a wall closes in, move to the visitor's eyes and hide the head.
    if (distance < 1.18) {
      player.setVisible(false);
      return;
    }
    const feet = ground(p);
    player.setVisible(true);
    player.update({ x, y: feet, z, yaw, speed: Math.min(speed, fastCharacterSpeed) }, dt);
    const high = height(p.pitch, distance);
    camera.position.set(x + ax * distance, feet + 1.69 + high, z + az * distance);
    camera.rotation.set(tilt(p.pitch, high, distance), -p.yaw, 0, 'YXZ');
  };
}
