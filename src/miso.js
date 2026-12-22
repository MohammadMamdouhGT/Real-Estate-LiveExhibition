import * as T from '../vendor/three.module.js';
import { asset } from './asset.js';
export async function makeMiso(scene) {
  const raw = await fetch(asset('miso.bin.gz'));
  const buf = await new Response(raw.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const view = new DataView(buf);
  const root = new T.Group(),
    parts = {};
  let offset = 0;
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `attribute vec4 paint; varying vec4 shade;varying vec3 n,p;
 void main(){shade=paint;n=normalMatrix*normal;vec4 mv=modelViewMatrix*vec4(position,1.);p=mv.xyz;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec4 shade;varying vec3 n,p;
 void main(){vec3 N=normalize(n),V=normalize(-p);
 vec3 col=pow(shade.rgb,vec3(2.2));
 vec3 L=normalize(vec3(.62,.87,.74));
 float rim=pow(1.-clamp(dot(V,N),0.,1.),3.);
 vec3 finalColor=col*mix(vec3(.33,.45,.59),vec3(1.21,1.14,1.07),clamp(.46+dot(N,L)*.65,0.,1.))+.37*pow(max(0.,dot(N,normalize(L+V))),48.)+rim*vec3(.12,.28,.4);
 if(shade.a>.8)finalColor=col*1.55;
 if(shade.a>.95)finalColor=vec3(.03,2.,2.1);
 gl_FragColor=vec4(finalColor,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  while (offset < buf.byteLength) {
    const name = new TextDecoder().decode(new Uint8Array(buf, offset, 8)).replaceAll('\x00', '');
    const p = [8, 12, 16].map((i) => view.getFloat32(offset + i, true));
    const size = view.getUint32(offset + 20, true),
      indexBytes = view.getUint32(offset + 24, true);
    offset += 28;
    let xyz = [],
      norm = [],
      color = [];
    for (let i = offset; i < offset + size; i += 28) {
      for (let j of [0, 4, 8]) {
        xyz.push(view.getFloat32(i + j, true));
        norm.push(view.getFloat32(i + j + 12, true));
      }
      for (let j = 24; j < 28; j++) color.push(view.getUint8(i + j) / 255);
    }
    offset += size;
    const idx = [];
    for (let i = offset; i < offset + indexBytes; i += 2) idx.push(view.getUint16(i, true));
    offset += indexBytes;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
    g.setAttribute('paint', new T.Float32BufferAttribute(color, 4));
    g.setIndex(idx);
    const m = new T.Mesh(g, mat);
    m.position.set(...p);
    m.name = name;
    parts[name] = m;
  }
  for (const [name, m] of Object.entries(parts)) (/Eye|Smile|Ear/.test(name) ? parts.Head : root).add(m);
  scene.add(root);
  root.visible = false;
  return {
    root,
    update(t) {
      parts.Head.rotation.y = Math.sin(t * 1.6) * 0.22;
      parts.Head.rotation.z = 0.11 * Math.sin(t * 1.3);
      parts.Paw_L.rotation.z = 0.5 + 0.52 * Math.sin(5 * t);
      parts.Paw_R.rotation.z = -0.1 - 0.14 * Math.sin(4 * t);
      parts.Eye_R.scale.y = parts.Eye_L.scale.y = Math.max(
        0.08,
        Math.min(1, Math.abs(Math.sin(t * 1.13)) * 16),
      );
      parts.Ear_R.rotation.z = -0.17 * Math.sin(3 * t);
      parts.Tail.rotation.y = Math.sin(t * 3) * 0.48;
    },
  };
}
