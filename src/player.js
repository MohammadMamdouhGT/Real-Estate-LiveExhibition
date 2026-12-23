import * as T from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { asset } from './asset.js';
import { prepareVisitorTexture } from './visitorTexture.js';

// The stable first card ID was retained when its visual changed to Delegate.
export const roster = ['adam', 'khalid', 'youssef', 'salma', 'nour', 'mariam'].map((id, index) => ({
  id,
  female: index >= 3,
  number: (index % 3) + 1,
}));
const radians = T.MathUtils.degToRad;
const { clamp, lerp, smoothstep } = T.MathUtils;
const V = T.Vector3,
  Q = T.Quaternion;
const right = new V(1, 0, 0),
  up = new V(0, 1, 0);
const tau = 2 * Math.PI;
function shadow() {
  const n = 64,
    data = new Uint8Array(n * n * 4);
  for (let x = 0; x < n; x++)
    for (let y = 0; y < n; y++) {
      const r = ((x + 0.5) / n - 0.5) ** 2 + ((y + 0.5) / n - 0.5) ** 2;
      data[4 * (n * y + x) + 3] = Math.round(255 * Math.exp(-21 * r));
    }
  const map = new T.DataTexture(data, n, n);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const floor = new T.Mesh(
    new T.PlaneGeometry(1.45, 1.85).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      opacity: 0.56,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
  );
  floor.position.y = 0.014;
  return floor;
}

// Sample lowest skinned vertices across both soles, including the heel and toe edges.
// Use a fixed subset after fitting rather than re-scanning the entire character.
function fit(body) {
  const box = new T.Box3(),
    point = new V(),
    cells = new Map();
  const count = body.geometry.attributes.position.count;
  for (let i = 0; i < count; i++)
    box.expandByPoint(body.getVertexPosition(i, point).applyMatrix4(body.matrixWorld));
  const size = box.max.y - box.min.y;
  for (let i = 0; i < count; i++) {
    body.getVertexPosition(i, point).applyMatrix4(body.matrixWorld);
    if (point.y > box.min.y + size * 0.076) continue;
    const key = Math.round(44 * point.x) + Math.round(44 * point.z) * 1000;
    if (!cells.has(key) || point.y < cells.get(key).height) cells.set(key, { i, height: point.y });
  }
  const probes = [...cells.values()].map((p) => p.i);
  if (size <= 0 || !probes.length) throw Error('Cannot fit character');
  return {
    scale: 1.9 / size,
    center: box.getCenter(new V()),
    floor() {
      let min = Infinity;
      for (const i of probes)
        min = Math.min(min, body.getVertexPosition(i, point).applyMatrix4(body.matrixWorld).y);
      return min;
    },
  };
}

// Adjust the sampled pose in the unrotated actor frame. Keep each limb's
// authored world swing and bend while lifting its shoulder or narrowing stance.
function poseAdjustments(rig, person) {
  const bone = (name) => rig.getObjectByName(name);
  const chest = bone('Chest');
  const limbs = ['Left', 'Right'].map((side) => {
    const shoulder = bone(side + 'Shoulder'),
      arm = bone(side + 'UpperArm');
    return {
      shoulder,
      arm,
      socket: arm.position.clone(),
      neutral: arm.quaternion.clone(),
      thigh: bone(side + 'UpperLeg'),
      shin: bone(side + 'LowerLeg'),
      foot: bone(side + 'Foot'),
    };
  });
  const modified = [chest, ...limbs.flatMap((l) => [l.arm, l.shoulder, l.thigh, l.shin, l.foot])];
  const original = modified.map((b) => b.quaternion.clone());
  const a = new V(),
    b = new V(),
    axis = new V(),
    direction = new V();
  const delta = new Q(),
    parent = new Q(),
    held = new Q(),
    temp = new Q();
  const angles = new T.Euler();
  const position = (bone, v) => v.setFromMatrixPosition(bone.matrixWorld);
  const segment = (from, to) => position(to, a).sub(position(from, b));
  const leg = limbs[0];
  const stride = 2.05 * (segment(leg.thigh, leg.shin).length() + segment(leg.shin, leg.foot).length());
  const restoreRotation = (bone, q) => {
    parent.setFromRotationMatrix(tempMatrix.extractRotation(bone.parent.matrixWorld)).invert();
    bone.quaternion.multiplyQuaternions(parent, q);
    bone.updateMatrixWorld(true);
  };
  const tempMatrix = new T.Matrix4();
  const orientation = (node, q) => q.setFromRotationMatrix(tempMatrix.extractRotation(node.matrixWorld));
  const rotate = (node, change) => {
    orientation(node, temp).premultiply(change);
    restoreRotation(node, temp);
  };
  function adjustSegment(joint, end, offset) {
    const source = segment(joint, end),
      radius = Math.hypot(source.x, source.y);
    if (radius < 0.0001) return;
    const x = clamp(source.x + offset, -radius, radius);
    direction.set(x, Math.sign(source.y) * Math.sqrt(Math.max(0, radius * radius - x * x)), source.z);
    orientation(end, held);
    rotate(joint, delta.setFromUnitVectors(source.normalize(), direction.normalize()));
    restoreRotation(end, held);
  }
  const xOf = (node) => node.matrixWorld.elements[12];
  return {
    stride,
    restore() {
      for (let i = 0; i < modified.length; i++) modified[i].quaternion.copy(original[i]);
      for (const leg of limbs) leg.arm.position.copy(leg.socket);
    },
    adjust(phase, weight, pace, turn) {
      for (let i = 0; i < modified.length; i++) original[i].copy(modified[i].quaternion);
      if (!weight) return;
      const brisk = clamp((pace - 0.8) / 0.55, 0, 1);
      const amplitude = lerp(1, (person.female ? 0.74 : 0.9) + 0.12 * brisk, weight);
      const twist = -((person.female ? 2.1 : 1) + brisk) * Math.sin(tau * phase + 0.22) + 3 * turn;
      const roll = ((person.female ? 1.1 : 0.35) + 0.45) * Math.sin(tau * phase - 1.14) - 2.5 * turn;
      // Convert Unity rotation axes (X-reflected model) to glTF.
      angles.set(radians(3 * brisk * weight), radians(-twist * weight), radians(-roll * weight), 'YZX');
      rotate(chest, delta.setFromEuler(angles));
      const knee = (xOf(limbs[1].shin) - xOf(limbs[0].shin)) * 0.125 * weight;
      const ankle = (xOf(limbs[1].foot) - xOf(limbs[0].foot)) * 0.125 * weight;
      for (let i = 0; i < 2; i++) {
        const { shoulder, arm, neutral, thigh, shin, foot } = limbs[i];
        arm.quaternion.slerp(neutral, 1 - amplitude);
        arm.updateMatrixWorld(true);
        orientation(arm, held);
        axis.crossVectors(segment(shoulder, arm), up).normalize();
        rotate(shoulder, delta.setFromAxisAngle(axis, radians(17 * weight)));
        restoreRotation(arm, held);
        const reach = xOf(arm) - xOf(shoulder);
        const socket = position(arm, a);
        socket.x -= reach * 0.12 * weight;
        arm.position.copy(socket.applyMatrix4(tempMatrix.copy(shoulder.matrixWorld).invert()));
        arm.updateMatrixWorld(true);
        const oldX = xOf(foot),
          sign = i === 0 ? 1 : -1;
        adjustSegment(thigh, shin, sign * knee);
        adjustSegment(shin, foot, sign * ankle - (xOf(foot) - oldX));
      }
      if (person.id === 'khalid') {
        const left = phase < 0.5;
        const start = left ? 0.0625 : 0.5625,
          peak = left ? 0.21875 : 0.69,
          end = left ? 0.32 : 0.81;
        const roll = (left ? 29 : 23) * (smoothstep(phase, start, peak) - smoothstep(phase, peak, end));
        if (roll > 0) rotate(limbs[left ? 0 : 1].foot, delta.setFromAxisAngle(right, radians(roll * weight)));
      }
    },
  };
}

function fitPass(body, pass) {
  const skeleton = body.skeleton;
  const chest = skeleton.bones.findIndex((bone) => bone.name === 'UpperChest');
  if (chest < 0) return;
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pass.pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(pass.uv, 2));
  geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(pass.joint, 4));
  geo.setAttribute('skinWeight', new T.Float32BufferAttribute(pass.weight, 4));
  geo.setIndex(pass.index);
  geo.applyMatrix4(skeleton.boneInverses[chest].clone().invert());
  geo.computeVertexNormals();
  const map = new T.TextureLoader().load('data:image/png;base64,' + pass.print);
  map.flipY = false;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  const badge = new T.SkinnedMesh(
    geo,
    new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: 0.85 }),
  );
  badge.name = 'Visitor pass';
  badge.frustumCulled = false;
  badge.bind(skeleton, body.bindMatrix);
  body.add(badge);
}

function avatar(person, gltf, gl) {
  const rig = gltf.scene;
  const mixer = new T.AnimationMixer(rig);
  const action = (name) => mixer.clipAction(T.AnimationClip.findByName(gltf.animations, name)).play();
  const idle = action('Short_Breathe_and_Look_Around');
  const walk = action('Walking').setEffectiveWeight(0);
  mixer.update(0);
  let body;
  rig.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    body = mesh;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    prepareVisitorTexture(mesh.material.map, gl);
    mesh.material.envMapIntensity = 0.52;
    mesh.material.roughness = 0.78;
  });
  rig.updateMatrixWorld(true);
  const fitment = fit(body);
  if (gltf.userData.visitorPass) fitPass(body, gltf.userData.visitorPass);
  rig.scale.setScalar(fitment.scale);
  rig.position.copy(fitment.center).multiplyScalar(-fitment.scale);
  rig.position.y = 0;
  rig.updateMatrixWorld(true);
  const pose = poseAdjustments(rig, person);
  const duration = walk.getClip().duration,
    fullSpeed = pose.stride / duration;
  let blend = 0,
    pace = 0,
    lastYaw,
    turn = 0;
  const move = (from, to, amount) => from + clamp(to - from, -amount, amount);
  function update(speed, yaw, dt) {
    const ratio = speed > 0.04 ? Math.min(speed, 3.2) / fullSpeed : 0;
    const target = Math.sqrt(Math.min(1, ratio));
    blend = move(blend, target, dt * (target > blend ? 6.5 : 6));
    pace = move(pace, Math.min(1.5, ratio), dt * 5);
    const angle = yaw - (lastYaw ?? yaw);
    lastYaw = yaw;
    turn = lerp(
      turn,
      dt ? clamp(Math.atan2(Math.sin(angle), Math.cos(angle)) / (dt * 2.8), -1, 1) : 0,
      1 - Math.exp(-9 * dt),
    );
    pose.restore();
    idle.setEffectiveWeight(1 - blend);
    walk.setEffectiveWeight(blend).setEffectiveTimeScale(target ? ratio / target : 0);
    mixer.update(dt);
    rig.position.y = 0;
    rig.updateMatrixWorld(true);
    pose.adjust(walk.time / duration, blend, pace, turn);
    rig.position.y = 0.003 - fitment.floor();
  }
  return { rig, update };
}

export async function createPlayer(scene, gl) {
  const root = new T.Group(),
    loader = new GLTFLoader(),
    models = new Map();
  root.name = 'Tour character';
  root.visible = false;
  root.add(shadow());
  scene.add(root);
  let chosen = null,
    revision = 0,
    visible = true;
  return {
    root,
    async select(id) {
      const token = ++revision;
      let next = null;
      if (id && id !== 'solo') {
        const person = roster.find((r) => r.id === id);
        if (!person) throw Error('Unknown visitor');
        if (!models.has(id)) {
          const pending = loader
            .loadAsync(asset('players/' + id + '.glb'))
            .then((file) => avatar(person, file, gl))
            .catch((e) => {
              models.delete(id);
              throw e;
            });
          models.set(id, pending);
        }
        next = await models.get(id);
      }
      if (token !== revision) return false;
      if (chosen) root.remove(chosen.rig);
      chosen = next;
      if (chosen) root.add(chosen.rig);
      root.visible = visible && !!chosen;
      return true;
    },
    setVisible(value) {
      visible = !!value;
      root.visible = visible && !!chosen;
    },
    update({ x, y, z, yaw, speed = 0 }, dt) {
      if (!chosen || !visible) return;
      // Pose in a neutral frame, then place the grounded actor on the deck.
      root.matrixWorld.identity();
      chosen.update(Math.abs(speed), yaw, clamp(dt, 0, 0.12));
      root.position.set(x, y, z);
      root.rotation.y = Math.PI - yaw;
      root.updateMatrixWorld(true);
    },
  };
}
