import * as T from '../vendor/three.module.js';
import { kioskLayout } from './kioskLayout.js';

// Frame the authored plane head-on so its film and button stay aligned.
// Both positions are local to the same tilted panel, in either hall.
export function frameKiosk(camera, site, viewportHeight) {
  const { screen, button } = kioskLayout(site);
  const rotation = new T.Euler(screen.pitch, screen.yaw, 0, 'YXZ');
  const normal = new T.Vector3(0, 0, 1).applyEuler(rotation);
  const up = new T.Vector3(0, 1, 0).applyEuler(rotation);
  const distance = 2.4;
  // Preserve a 44px touch target below the film on short landscape screens.
  const height = Math.max(Math.min(3.35, viewportHeight * 0.00855), screen.width / (0.84 * camera.aspect));
  // Leave room for the video controls below the kiosk in phone landscape.
  const shift = Math.min(0.14, Math.max(0, (450 - viewportHeight) / 1100));
  const center = new T.Vector3(screen.x, screen.y, screen.z).addScaledVector(up, -height * shift);
  camera.position.copy(center).addScaledVector(normal, distance);
  camera.lookAt(center);
  camera.zoom = 1;
  camera.fov = 2 * Math.atan(height / (2 * distance)) * 180 / Math.PI;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  const target = new T.Vector3(button.x, button.y, button.z).project(camera);
  return {
    left: 50 * (1 + target.x),
    top: 50 * (1 - target.y),
    width: 100 * button.width / (height * camera.aspect),
  };
}
