import * as T from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { clone } from '../vendor/SkeletonUtils.js';
import { asset } from './asset.js';
import { createCrowd } from './crowd.js';
import { isCompact } from './quality.js';

const sizes = [1.83, 1.8, 1.69, 1.66, 1.78, 1.7, 1.855, 1.72, 1.82, 1.7, 1.78, 1.73];
// Average planted-foot translation sampled from the original Walking clips, in m/s.
const strides = [1.587, 1.558, 1.528, 1.494, 1.564, 1.52, 1.566, 1.513, 1.546, 1.447, 1.49, 1.507];
const foot = new T.Vector3(),
  hip = new T.Vector3();
function shadowMaterial() {
  const n = 48,
    a = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const r2 = ((x + 0.5) / n - 0.5) ** 2 + ((y + 0.5) / n - 0.5) ** 2;
      a[(x + y * n) * 4 + 3] = Math.round(255 * Math.exp(-23 * r2));
    }
  const map = new T.DataTexture(a, n, n);
  map.needsUpdate = true;
  map.magFilter = map.minFilter = T.LinearFilter;
  return new T.MeshBasicMaterial({
    transparent: true,
    map,
    opacity: 0.54,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -3,
  });
}

// Cache representative contact points from the soles instead of rescanning
// the entire skinned mesh as the visitor shifts weight.
function shoeProbes(mesh) {
  const pos = mesh.geometry.attributes.position;
  const cells = new Map();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > 0.1) continue;
    const cell = Math.round(pos.getX(i) * 15) + 100 * Math.round(pos.getZ(i) * 15);
    if (!cells.has(cell) || y < pos.getY(cells.get(cell))) cells.set(cell, i);
  }
  return [...cells.values()];
}
const feet = new WeakMap();
const heights = new WeakMap();

// Three asks for a bone palette on every draw. With detached binding, a
// visitor can move around the hall without changing that palette until the
// next sampled pose. Skip the redundant matrix multiplies and texture upload.
class VisitorSkeleton extends T.Skeleton {
  poseChanged = true;
  update() {
    if (!this.poseChanged) return;
    super.update();
    this.poseChanged = false;
  }
}

function visitor(source, p, i, groundShadow) {
  const root = new T.Group(),
    rig = clone(source.scene);
  root.name = p.staff ? 'Receptionist ' + p.staff.number : 'Visitor ' + (i + 1);
  root.userData.walking = !!p.walk;
  let body;
  rig.traverse((m) => {
    if (m.isSkinnedMesh) {
      body = m;
      // The GLB armatures are scaled by 0.01. A mesh-local fixed sphere
      // can shrink to centimetres at the feet and clip a visible torso.
      m.frustumCulled = false;
      m.castShadow = false;
      m.receiveShadow = true;
    }
  });
  if (!feet.has(body.geometry)) feet.set(body.geometry, shoeProbes(body));
  const probes = feet.get(body.geometry);
  const mixer = new T.AnimationMixer(rig);
  const clip = source.animations.find(
    (a) => a.name === (p.walk ? 'Walking' : p.chat ? 'Stand_and_Chat' : 'Short_Breathe_and_Look_Around'),
  );
  const action = mixer.clipAction(clip).play();
  const idleClip = p.walk && source.animations.find((c) => c.name === 'Short_Breathe_and_Look_Around');
  const idle = idleClip && mixer.clipAction(idleClip).setEffectiveWeight(0).play();
  const offset = (i * 0.618 + 0.19) % 1;
  mixer.setTime(0);
  rig.updateMatrixWorld(true);
  const hips = rig.getObjectByName('Hips');
  hips.getWorldPosition(hip);
  // The chat clip was captured off-centre. Keep only the actor's live sway.
  const dx = -hip.x,
    dz = -hip.z;
  rig.position.set(dx, 0, dz);
  rig.updateMatrixWorld(true);
  // All clones of a given model start the same clip in the same pose.
  if (!heights.has(clip)) {
    const extent = new T.Box3().setFromObject(body, true);
    heights.set(clip, extent.max.y - extent.min.y);
  }
  const scale = (p.height || sizes[p.style] || 1.75) / heights.get(clip);
  root.scale.setScalar(scale);
  // These GLBs have one skin, bound at identity. Keep bones in rig space
  // so the renderer moves the mesh without traversing the full armature a
  // second time, including for visitors behind the camera. The mixer owns
  // the rig and the skin continues to use the exact same bones and material.
  body.bindMode = T.DetachedBindMode;
  body.skeleton = new VisitorSkeleton(body.skeleton.bones, body.skeleton.boneInverses);
  // Sorting needs a centre even when frustumCulled is off. Avoid skinning
  // every vertex to obtain it the first time each person comes into view.
  body.boundingSphere = new T.Sphere(new T.Vector3(0, 0.95, 0), 1.72);
  root.add(body);
  body.updateMatrixWorld(true);
  action.time = offset * clip.duration;
  if (idle) idle.time = offset * idleClip.duration;
  const sh = new T.Mesh(groundShadow.geo, groundShadow.mat);
  sh.position.y = 0.018;
  root.add(sh);
  let heading = p.angle || 0,
    gap = 0,
    travelled = 0,
    greeting = false,
    onScreen = false,
    blend = 1;
  function update(dt, time, player, view) {
    const r2 = player ? (p.x - player.x) ** 2 + (p.z - player.z) ** 2 : 4;
    root.position.set(p.x, p.walk && p.z > 12 ? 0.024 : p.y || 0, p.z);
    if (p.staff && player && r2 < 28 * 28) {
      const s = p.staff,
        x = player.x - s.x,
        z = player.z - s.z;
      const front = x * s.nx + z * s.nz,
        side = x * s.nz - z * s.nx;
      const margin = greeting ? 0.78 : 0;
      greeting =
        front < 3.9 + margin && front > -s.depth - margin && Math.abs(side) < s.width * 0.5 + 1.17 + margin;
      const target = greeting ? Math.atan2(player.x - p.x, player.z - p.z) : p.angle;
      const turn = Math.atan2(Math.sin(target - heading), Math.cos(target - heading));
      heading += turn * (1 - Math.exp(-5 * dt));
    }
    root.rotation.y = (p.walk ? p.angle : heading) + (p.chat ? 0.52 : 0);
    gap += dt;
    travelled += p.travel || 0;
    if (view) view.body.center.set(p.x, root.position.y + 0.95, p.z);
    // Keep the entire silhouette drawn regardless of distance and proximity.
    // Only pose evaluation is staggered in distant rows, never movement.
    const entering = !onScreen;
    root.visible = onScreen = !view || view.frustum.intersectsSphere(view.body);
    if (!onScreen) return;
    const interval = r2 > 45 * 45 ? 0.18 : r2 > 24 * 24 ? 0.09 : r2 > 15 * 15 ? 0.055 : 0;
    // Spread distant poses over frames instead of updating a whole row at
    // once. A newly visible visitor always catches up immediately.
    if (!entering && interval && dt !== 0 &&
        Math.floor(time / interval + offset) === Math.floor((time - gap) / interval + offset)) return;
    if (p.walk) {
      // Use distance actually covered, so foot motion follows avoidance and braking.
      action.timeScale = travelled / Math.max(0.00001, gap * strides[p.style] * scale);
      if (idle) {
        const moving = gap > 0 ? Math.min(1, travelled / (gap * 0.55)) : 1;
        blend += (moving - blend) * (1 - Math.exp(-8 * gap));
        action.setEffectiveWeight(blend);
        idle.setEffectiveWeight(1 - blend);
      }
    } else action.timeScale = 0.83 + 0.26 * offset;
    mixer.update(gap);
    travelled = gap = 0;
    rig.updateMatrixWorld(true);
    body.skeleton.poseChanged = true;
    let low = Infinity;
    for (let idx of probes) {
      body.getVertexPosition(idx, foot);
      low = Math.min(low, foot.y);
    }
    if (Number.isFinite(low)) body.position.y = 0.002 / scale - low;
  }
  update(0, 0, null);
  return { root, update };
}

export async function createGuests(scene, placements, onProgress, loader = new GLTFLoader()) {
  const crowd = createCrowd(placements);
  const ids = [...new Set(crowd.people.map((p) => p.style))];
  const extra = ['guests/staff-male', 'guests/staff-female', 'players/adam', 'players/gentleman'];
  const models = {};
  let next = 0, done = 0;
  // Limit simultaneous GLB parses and full-resolution texture decodes. Start
  // another request as soon as one finishes, even if an earlier one is slow.
  async function loadModels() {
    while (next < ids.length) {
      const id = ids[next++];
      const file = id < 8 ? 'guests/' + id : extra[id - 8];
      models[id] = await loader.loadAsync(asset(file + '.glb'));
      models[id].scene.traverse((node) => {
        if (!node.isSkinnedMesh) return;
        node.material.roughness = 0.83;
        node.material.metalness = 0;
        node.material.envMapIntensity = 0.44;
      });
      onProgress?.(0.8 * (++done / ids.length));
    }
  }
  await Promise.all(Array.from({ length: isCompact() ? 3 : 6 }, loadModels));
  const sh = { geo: new T.PlaneGeometry(1.54, 1.28).rotateX(-Math.PI / 2), mat: shadowMaterial() };
  // Building all the animation mixers at once can stall the loading UI.
  const people = [];
  let deadline = performance.now() + 9;
  for (const p of crowd.people) {
    people.push(visitor(models[p.style], p, people.length, sh));
    if (performance.now() >= deadline && globalThis.document?.hidden === false) {
      onProgress?.(0.8 + 0.2 * people.length / crowd.people.length);
      await new Promise((resolve) => setTimeout(resolve, 0));
      deadline = performance.now() + 9;
    }
  }
  for (const person of people) scene.add(person.root);
  onProgress?.(1);
  const view = { frustum: new T.Frustum(), body: new T.Sphere(new T.Vector3(), 1.72) };
  const matrix = new T.Matrix4();
  function animateGuests(dt, t, player, camera) {
    crowd.advance(dt, player);
    if (camera) {
      camera.updateMatrixWorld();
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      view.frustum.setFromProjectionMatrix(matrix);
    }
    for (const person of people) person.update(dt, t, player, camera ? view : null);
  }
  animateGuests.canPass = crowd.canPass;
  return animateGuests;
}
