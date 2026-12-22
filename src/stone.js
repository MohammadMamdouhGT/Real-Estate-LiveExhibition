import * as T from '../vendor/three.module.js';
import { buildings } from './sites.js';
import { asset } from './asset.js';
const loader = new T.TextureLoader();
function tile(id, kind, repeat = 1) {
  const map = loader.load(asset('surfaces/' + id + '_' + kind + '.jpg'));
  if (kind === 'Diffuse') map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(repeat, 1);
  map.anisotropy = 4;
  return map;
}
export function surface(id, repeat) {
  return new T.MeshStandardMaterial({
    map: tile(id, 'Diffuse', repeat),
    normalMap: tile(id, 'nor_gl', repeat),
    roughnessMap: tile(id, 'Rough', repeat),
    normalScale: new T.Vector2(0.55, 0.55),
    roughness: 0.86,
    metalness: 0.06,
  });
}

// Soft ambient occlusion, skylight pools and the LED wash from the display edges.
// The atlas and path planner use the same footprints, including the rotated units.
function lightmap() {
  const c = document.createElement('canvas'),
    u = 12;
  c.width = 110 * u;
  c.height = 168 * u;
  const g = c.getContext('2d');
  g.scale(u, u);
  g.translate(55, 156);
  g.fillStyle = '#b2aaa2';
  g.fillRect(-55, -156, 110, 168);
  function pool(x, z, w, d, color) {
    g.save();
    g.translate(x, z);
    g.scale(w, d);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(255,240,203,0)');
    g.fillStyle = grad;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  for (let z = -151; z < 12; z += 7)
    for (let x of [-48, -33, -17, 0, 17, 33, 48]) pool(x, z, 4.9, 5.5, '#fff7dd88');
  for (const s of buildings) {
    const { x, z, w, d } = s.rect;
    for (const r of [3.2, 1.32, 0.38]) {
      g.fillStyle = '#241a19';
      g.shadowColor = 'rgba(24,18,15,.75)';
      g.shadowBlur = r * u;
      g.fillRect(x - w / 2, z - d / 2, w, d);
    }
    g.shadowColor = 'transparent';
    const glow = s.front(0.24);
    pool(glow.x, glow.z, s.nx ? 1.5 : s.width * 0.78, s.nx ? s.width * 0.78 : 1.5, '#ffca72bb');
    if (s.n !== 20) pool(s.kiosk.x, s.kiosk.z, s.kiosk.w * 1.15, s.kiosk.d * 1.35, '#150d08f5');
  }
  const map = new T.CanvasTexture(c);
  map.anisotropy = 4;
  return map;
}
export function tileFloor(scene) {
  // Honed stone has a diffuse finish. Bake the light falloff into the floor
  // and keep the actual reflections on glass and metal, off the aisle.
  const floor = new T.Mesh(
    new T.PlaneGeometry(110, 168),
    new T.ShaderMaterial({
      uniforms: {},
      vertexShader: `varying vec2 tile;
    void main(){tile=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
  varying vec2 tile;
  uniform sampler2D marble,normals,rough,pools;
  float hash(vec2 p){vec3 v=fract(vec3(p.xyx)*.1031);v+=dot(v,v.zxy+31.32);return fract((v.x+v.y)*v.z);}
  void main(){
   vec2 cell=tile/1.75;float f=hash(floor(cell));
   vec2 st=tile*.179+vec2(f,f*f);
   vec2 dd=fwidth(cell);
   vec2 line=(.5-abs(fract(cell)-.5))/max(dd,vec2(.001));
   float seam=1.-smoothstep(.03,.70,min(line.x,line.y));
   vec3 stone=texture2D(marble,st).rgb;
   float r=texture2D(rough,st).r;
   vec2 n=texture2D(normals,st).rg-.50;
   vec3 light=texture2D(pools,tile/vec2(110.,168.)+.5).rgb;
   vec3 base=mix(stone,vec3(.42,.39,.36),.28)*(.64+.098*f);
   float border=abs(abs(tile.x)-17.);
   float brass=abs(border-2.87);
   vec3 stripe=tile.y<0.?vec3(.026,.092,.10):vec3(.039,.053,.075);
   if(brass<.147)base=stripe;
   if(abs(brass-.141)<.023)base=vec3(.74,.45,.18);
   vec3 lit=base*light*light*1.52*(.99+.08*dot(n,vec2(.4,.86))+.055*r);
   gl_FragColor=vec4(lit*(1.-.22*seam),1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
  }`,
    }),
  );
  const u = floor.material.uniforms;
  for (const [name, kind] of [
    ['marble', 'Diffuse'],
    ['rough', 'Rough'],
    ['normals', 'nor_gl'],
  ])
    u[name] = { value: tile('marble_01', kind) };
  u.pools = { value: lightmap() };
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -0.008, -72);
  scene.add(floor);
  return floor;
}
