import { createTraffic } from './district/drive.js';
import * as T from '../vendor/three.module.js';
import { createLandmarks } from './district/landmarks.js';
import { createFountain } from './district/fountain.js';
import { createPalms } from './district/palms.js';
import { asset } from './asset.js';
import raw from './district/city.json' with { type: 'json' };

// Local exhibition coordinates are metres east and south of the exhibition.
// Positions in the survey are relative to the Burj Khalifa, in the same axes.
const X = 48,
  Z = 684;

const visible = (b) =>
  !b.p.some(([x, z]) => Math.abs(x - X) < 116 && z - Z > -260 && z - Z < 120) &&
  !['Burj Khalifa', 'Dubai Opera', 'The Address - Downtown Dubai', 'The Palace - Downtown Dubai'].includes(
    b.n,
  );
const city = { ...raw, buildings: raw.buildings.filter(visible) };
function random(seed = 492) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
const vtx = `
 varying vec3 point;
 void main(){
 point=(modelMatrix*vec4(position,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
 }`;
const noise = `
 float rand2(vec2 p){vec3 v=fract(vec3(p.xyx)*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
 float noise(vec2 p){vec2 f=fract(p);f=f*f*(3.-2.*f);vec2 a=floor(p);
 return mix(mix(rand2(a),rand2(a+vec2(1,0)),f.x),mix(rand2(a+vec2(0,1)),rand2(a+1.),f.x),f.y);}`;
// Load before the one-time lake capture so the reflected skyline and sky agree.
// One linear texture read replaces marching through cloud volumes every frame.
export async function sky(district, loader = new T.TextureLoader()) {
  const banks = await loader.loadAsync(asset('clouds.png'));
  banks.wrapS = T.RepeatWrapping;
  banks.colorSpace = T.NoColorSpace;
  const mat = new T.ShaderMaterial({
    uniforms: { banks: { value: banks }, clock: { value: 0 } },
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `varying vec3 d;void main(){d=position;
 gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.);
 gl_Position.z=gl_Position.w;}`,
    fragmentShader: `varying vec3 d;
 uniform sampler2D banks;
 uniform float clock;
 ${noise}
 void main(){
 vec3 v=normalize(d);
 float h=max(0.,v.y), sun=dot(v,normalize(vec3(-.411,.099,-1.)));
 vec3 c=mix(vec3(1.,.708,.466),vec3(.728,.609,.644),smoothstep(.0,.21,h));
 c=mix(c,vec3(.212,.36,.588),smoothstep(.12,.52,h));
 c=mix(c,vec3(.045,.102,.256),smoothstep(.36,.95,h));
 // Thin, wind-sheared cirrus above the denser three-dimensional cloud banks.
 vec2 uv=v.xz/(.038+max(h,.028))*vec2(1.91,4.8)+vec2(21.8,12.67);
 uv.x-=clock*.002;
 uv.y+=1.6*noise(uv*.23+vec2(7.73,.28));
 vec2 w=uv*vec2(.65,1.62);
 mat2 m=mat2(.9397,-.342,.342,.9397);
 float broad=noise(w*.4);
 vec2 q=w*.83;
 float fine=.54*noise(q);
 q=m*q*2.23;fine+=.29*noise(q);q=m*q*2.52;fine+=.17*noise(q);
 float amt=.36*broad+.64*fine;
 float cloud=smoothstep(.47,.735,amt)*smoothstep(.07,.27,h);
 float peach=smoothstep(.54,.92,sun);
 vec3 low=mix(vec3(.77,.616,.61),vec3(1.,.768,.573),peach);
 vec3 high=mix(vec3(.44,.5,.67),vec3(.91,.812,.8),fine);
 vec3 edge=mix(low,high,smoothstep(.23,.73,h));
 c=mix(c,edge,.48*cloud);
 // Equirectangular field. Wrap the gradients as well as longitude at the
 // rear seam to avoid a dark mip line when looking away from the tower.
 float bearing=h>.9999?0.:atan(v.x,-v.z);
 vec2 st=vec2(.5+(bearing-clock*.00063)/6.2831853,asin(min(h,1.))/1.37444679);
 vec2 dx=dFdx(st),dy=dFdy(st);
 dx.x-=floor(dx.x+.5);
 dy.x-=floor(dy.x+.5);
 vec3 bank=textureGrad(banks,st,dx,dy).rgb*smoothstep(.012,.17,h);
 float warm=smoothstep(.15,.94,sun);
 vec3 lit=mix(vec3(.62,.55,.47),vec3(.925,.64,.367),warm);
 vec3 light=bank.r*vec3(.315,.352,.49)+bank.b*vec3(.19,.157,.126)+bank.g*lit;
 c=c*(1.-bank.r)+light;
 c+=vec3(.92,.43,.18)*(.14*pow(max(0.,sun),16.)+.41*pow(max(0.,sun),132.))*(1.-.64*bank.r);
 c+=vec3(1.,.824,.419)*(.33*pow(max(0.,sun),577.)+1.48*smoothstep(.999911,.999945,sun))*(1.-bank.r);
 c+=vec3((rand2(gl_FragCoord.xy)-.5)/255.);
 gl_FragColor=vec4(c,1.);
 }`,
  });
  const m = new T.Mesh(new T.SphereGeometry(100, 24, 16), mat);
  m.frustumCulled = false;
  // Opaque roofs and towers can reject sky fragments before shading.
  m.renderOrder = 100;
  m.name = 'Dubai evening sky';
  district.add(m);
  return (t) => (mat.uniforms.clock.value = t);
}

function trace(ctx, p) {
  ctx.beginPath();
  for (const [x, z] of p) ctx.lineTo(x, z);
}
function ground(cityGroup) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.translate(1024, 1024);
  ctx.scale(2048 / 3000, 2048 / 3000);
  ctx.fillStyle = '#837378';
  ctx.fillRect(-1500, -1500, 3000, 3000);
  for (const p of city.parks) {
    trace(ctx, p);
    ctx.fillStyle = '#454e40';
    ctx.fill();
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++)
    for (const r of city.roads) {
      const w =
        r.w ||
        {
          motorway: 13,
          primary: 10,
          trunk: 11,
          secondary: 8,
          tertiary: 7,
          service: 5,
          footway: 2,
          cycleway: 3,
          pedestrian: 4,
        }[r.t] ||
        6;
      trace(ctx, r.p);
      ctx.lineWidth = pass === 0 ? w + 2.3 : w;
      ctx.strokeStyle = pass === 0 ? '#d09e7a' : w < 5 ? '#887478' : '#3b3840';
      ctx.stroke();
    }
  for (const p of city.water) {
    trace(ctx, p);
    ctx.fillStyle = '#28394c';
    ctx.fill();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  const m = new T.Mesh(new T.PlaneGeometry(3000, 3000), new T.MeshBasicMaterial({ map: tex }));
  m.renderOrder = 15;
  m.rotation.x = -Math.PI / 2;
  m.position.y = -0.38;
  cityGroup.add(m);
}

// Strip of skyline luminance as viewed from the boardwalk. Sampled along reflected
// rays so a wave breaks the silhouette, without a second render of the entire hall.
function reflection() {
  const W = 2048,
    H = 384,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d'),
    rng = random(509);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#425b8c');
  bg.addColorStop(0.7, '#c09ca1');
  bg.addColorStop(1, '#ffd592');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const caps = city.buildings.map(({ p, h }) => {
    const a = p[0],
      dx = a[0] - X,
      dz = a[1] - Z + 170;
    return {
      x: dx,
      z: dz,
      l: Math.hypot(dx, dz),
      h: (h || 8) * 0.84,
      w: Math.max(5, Math.min(102, Math.max(...p.map((q) => Math.hypot(q[0] - a[0], q[1] - a[1]))))),
    };
  });
  caps.push({ x: -70, z: -516, l: 520, h: 428, w: 46, burj: true });
  caps.sort((a, b) => b.l - a.l);
  for (const b of caps) {
    if (b.l < 28) continue;
    const x = W / 2 + (Math.atan2(b.x, -b.z) * W) / (2 * Math.PI);
    const width = Math.max(1, (Math.atan(b.w / b.l) * W) / (2 * Math.PI));
    const h = Math.atan(b.h / b.l) * H * 1.25;
    const color = ['#5b6078', '#3d4a62', '#35435f', '#525e72'][Math.floor(rng() * 4)];
    ctx.fillStyle = color;
    if (b.burj) {
      for (let j = 0; j < 11; j++) {
        const u = width * (1 - j * 0.086);
        ctx.fillRect(x - u / 2, H - (h * (j + 1)) / 11, u, h / 11 + 2);
      }
    } else ctx.fillRect(x - width / 2, H - h, width, h);
    for (let i = 0; i < (width * h) / 32; i++) {
      ctx.fillStyle = rng() > 0.55 ? '#daa883' : '#ffedba';
      ctx.fillRect(x - width * 0.5 + rng() * width, H - rng() * h, 1, 2);
    }
  }
  const tex = new T.CanvasTexture(c);
  tex.wrapS = T.RepeatWrapping;
  return tex;
}
function lake(group, probe) {
  const points = [],
    index = [];
  // A widened basin gives the exhibition terrace unbroken frontage.
  const rings = [
    ...city.water,
    [
      [X - 142, Z - 175],
      [X - 140, Z - 274],
      [X + 160, Z - 276],
      [X + 157, Z - 175],
    ],
  ];
  for (const p of rings) {
    const start = points.length / 3;
    for (const [x, z] of p) points.push(x, -0.19, z);
    for (const t of T.ShapeUtils.triangulateShape(
      p.map((q) => new T.Vector2(...q)),
      [],
    ))
      index.push(...t.map((v) => v + start));
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(index);
  const water = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      clock: { value: 0 },
      strip: { value: probe?.texture || reflection() },
      captured: { value: probe ? 1 : 0 },
    },
    vertexShader: vtx,
    fragmentShader: `varying vec3 point;uniform float clock; uniform sampler2D strip; uniform float captured;
 ${noise}
 void main(){
 vec3 dir=normalize(point-cameraPosition);
 vec2 p=point.xz*vec2(1.34,3.31);
 float t=clock*.47;
 float q=noise(p*.61+vec2(.16,t))-.5;
 float r=noise(p*1.67+vec2(t,-t))-.5;
 float w=noise(p*5.2+vec2(t*.91,t*.41))-.5;
 float wave=.062*q+.042*r+.038*w+.008*sin(p.y*4.+q*4.+t*4.);
 wave*=mix(1.1,.31,smoothstep(1.3,6.1,length(fwidth(p))));
 float theta=.5+atan(dir.x,-dir.z)/6.2831853;
 float slope=abs(dir.y+wave*(.63+1.5*abs(dir.y)));
 vec3 reflected;
 if(captured>.5){
 vec3 ray=reflect(dir,normalize(vec3(.025*(w+r),1.,wave*2.27)));
 // 270° horizon cubemap strip captured from the exhibition's north edge.
 float scale=max(.01,1.0-ray.y*ray.y);
 float longitude=atan(ray.x,-ray.z);
 float azimuth=clamp(floor(longitude/1.570796+.5),-1.,1.);
 float angle=longitude-azimuth*1.570796;
 vec2 uv=vec2(.5+.5*tan(angle),.08+.86*abs(ray.y)/(cos(angle)*sqrt(scale)));
 uv.x=(clamp(uv.x,.001,.999)+azimuth+1.)/3.;
 reflected=texture2D(strip,clamp(uv,.002,.997)).rgb;
 }else reflected=texture2D(strip,vec2(theta+wave*.065+q*.001,slope*1.33)).rgb;
 vec3 base=mix(vec3(.025,.11,.155),vec3(.012,.27,.296),.38+.46*q);
 vec3 c=mix(base,reflected,.37+.57*pow(1.-clamp(slope,0.,1.),2.6));
 c+=vec3(1.,.62,.29)*pow(max(0.,dot(dir.xz,normalize(vec2(-.58,-1.)))),76.)*(.12+smoothstep(.02,.068,wave));
 c+=vec3(.76,.91,1.)*.37*smoothstep(.05,.077,wave);
 gl_FragColor=vec4(c,1.);
 }`,
  });
  const m = new T.Mesh(g, water);
  m.renderOrder = 14;
  m.name = 'Burj Lake';
  group.add(m);
  return (t) => (water.uniforms.clock.value = t);
}

function buildings(scene) {
  const pos = [],
    uv = [],
    paint = [],
    norm = [],
    rng = random();
  // Group whole buildings by bearing from the halls. World bounds include every
  // corner, even where a footprint spans multiple sectors or crosses the seam.
  const sectors = Array.from({ length: 32 }, () => ({ indices: [], box: new T.Box3() }));
  const point = new T.Vector3();
  function vertex(x, y, z, u, v, nx, ny, nz, t, k) {
    pos.push(x, y, z);
    uv.push(u, v);
    norm.push(nx, ny, nz);
    paint.push(t, k);
  }
  for (const b of city.buildings) {
    const { p } = b;
    if (p.length < 3) continue;
    const base = b.y || -0.12,
      h = b.h || 6 + Math.floor(rng() * 5) * 3.6;
    if (h <= base) continue;
    const angle = Math.atan2(p[0][1] - Z + 72, p[0][0] - X);
    const sector = sectors[Math.floor((angle / (2 * Math.PI) + 1) * sectors.length) % sectors.length];
    const idx = sector.indices;
    for (const [x, z] of p) {
      sector.box.expandByPoint(point.set(x - X, Math.min(base, base * 0.86), z - Z));
      sector.box.expandByPoint(point.set(x - X, h * 0.86, z - Z));
    }
    const tint = rng(),
      kind = h > 60 ? 1 + Math.floor(rng() * 3) : 0;
    let perimeter = 0;
    for (let j = 0; j < p.length; j++) {
      let [x, z] = p[j],
        [X, Z] = p[(j + 1) % p.length],
        length = Math.hypot(X - x, Z - z);
      if (length < 0.01) continue;
      let i = pos.length / 3;
      const nx = (Z - z) / length,
        nz = (x - X) / length;
      for (const [xx, y, zz, u] of [
        [x, base, z, perimeter],
        [X, base, Z, perimeter + length],
        [X, h, Z, perimeter + length],
        [x, h, z, perimeter],
      ])
        vertex(xx, Math.min(y, y * 0.86), zz, u, y, nx, 0, nz, tint, kind);
      idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
      perimeter += length;
    }
    const start = pos.length / 3;
    for (const [x, z] of p) vertex(x, h * 0.86, z, 0, 0, 0, 1, 0, tint, -1);
    for (const t of T.ShapeUtils.triangulateShape(
      p.map((q) => new T.Vector2(...q)),
      [],
    ))
      idx.push(...t.map((a) => a + start));
  }
  const geom = new T.BufferGeometry();
  for (const [name, values, size] of [
    ['position', pos, 3],
    ['uv', uv, 2],
    ['normal', norm, 3],
    ['paint', paint, 2],
  ])
    geom.setAttribute(name, new T.Float32BufferAttribute(values, size));
  // Repeat the index ring once so even a view crossing the seam uses one
  // draw. Vertex attributes stay shared and stationary on the GPU.
  const total = sectors.reduce((n, s) => n + s.indices.length, 0);
  const index = pos.length / 3 >= 65535 ? new Uint32Array(2 * total) : new Uint16Array(2 * total);
  let offset = 0;
  for (const s of sectors) {
    index.set(s.indices, offset);
    s.count = s.indices.length;
    offset += s.count;
    s.end = offset;
    s.indices = null;
    s.box.expandByScalar(0.01);
  }
  index.copyWithin(total, 0, total);
  geom.setIndex(new T.BufferAttribute(index, 1));
  geom.setDrawRange(0, total);
  const facades = new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: `attribute vec2 paint;varying vec2 tint,grid;varying vec3 p,n;
 void main(){tint=paint;grid=uv;n=normal;p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec2 tint,grid;varying vec3 p,n;
 ${noise}
 float bar(float x,float w){
 float aa=max(.001,fwidth(x)),d=abs(fract(x+.5)-.5);
 return mix(min(1.,w/aa)*(1.-smoothstep(.5*abs(w-aa),.5*(w+aa),d)),w,smoothstep(.55,.95,aa));}
 void main(){
 vec3 v=normalize(p-cameraPosition),N=dot(n,v)<0.?n:-n;
 float seed=tint.x,kind=tint.y,dist=length(cameraPosition-p);
 vec3 sun=normalize(vec3(-.58,.102,-1.));
 float side=max(0.,dot(N,sun));
 vec3 stucco=mix(vec3(.56,.515,.50),vec3(.45,.395,.391),seed);
 vec3 c=stucco*.82;
 if(kind>-.5){
 vec2 g=grid/vec2(kind<.5?3.35:1.82,3.65+seed*.6);
 float f=rand2(floor(g)+seed*32.);
 float suite=rand2(floor(g*vec2(.35,1.))+seed*60.);
 vec3 reflection=reflect(v,N);
 float spotlight=pow(max(0.,dot(reflection,sun)),25.);
 float haze=.42+.58*sin(14.*reflection.x+17.*reflection.z+seed*5.);
 vec3 glass=mix(vec3(.125,.195,.285),vec3(.275,.34,.38),seed);
 glass=mix(glass,vec3(.544,.451,.432),max(0.,haze)*.47+side*.23);
 glass=mix(glass,vec3(.094,.184,.292),smoothstep(.13,.80,reflection.y)*.72);
 glass+=vec3(.574,.297,.11)*spotlight;
 float graz=pow(1.-clamp(-dot(v,N),0.,1.),3.);
 float veil=smoothstep(.09,.23,reflection.y);
 float overlap=.37+.24*sin(reflection.x*26.)+.21*sin(reflection.z*62.)+.15*cos(reflection.x*133.);
 glass*=.60+f*.395;
 glass*=.72+.31*smoothstep(.04,.085,reflection.y-.17*overlap);
 glass+=vec3(.09,.107,.138)*graz;
 glass+=vec3(.47,.237,.08)*(.15+.85*side)*exp(-1.5*abs(reflection.y-.07))*veil;
 glass+=vec3(.06,.032,.015)*noise(grid*.12)*seed;
 vec3 warm=mix(vec3(.95,.564,.258),vec3(1.,.88,.67),rand2(floor(g*.25)));
 if(seed<.26)warm=mix(warm,vec3(.85,.95,1.),.79);
 float fade=smoothstep(.6,1.24,max(fwidth(g.x),fwidth(g.y)));
 float lit=mix(smoothstep(.71,.735,suite)*(.28+.92*f),.155,fade);
 glass+=warm*lit*(1.-bar(g.y-.27,.33)*.56);
 if(kind<.5){
 vec2 q=fract(g)-.5;
 float arch=seed<.52?smoothstep(.21,.255,length(vec2(q.x,max(0.,q.y-.095)))):bar(g.x,.33);
 float frame=max(arch,bar(g.y,.37));
 c=mix(glass,stucco,frame);
 c=mix(c,stucco*1.15,max(bar(g.x,.105),bar(g.y,.145))*.7);
 c*=1.-bar(g.x-.07,.055)*.135;
 if(seed>.16&&seed<.53){
   c=mix(c,vec3(.19,.147,.119),bar(g.y-.235,.046)*.85);
   c*=1.-.26*bar(g.x*12.,.26)*bar(g.y-.156,.171);
   c+=vec3(.63,.326,.168)*bar(g.y-.055,.034);
 }
 c*=1.-bar(g.x/3.,.035)*.24;
 c*=1.-.24*bar(g.y-.19,.095);
 c=mix(c,stucco*.72,bar(g.y/4.,.055));
 }else{
 float rib=bar(g.x/4.,kind<1.5?.095:.038);
 float band=bar(g.y,kind>2.5?.24:.105);
 c=mix(glass,stucco,max(rib,band));c*=1.-bar(g.y-.135,.095)*.26;
 c=mix(c,vec3(.32,.35,.395),bar(g.x,.063)*.63);c*=1.-bar(g.x-.035,.045)*.23;
 if(kind>1.5&&kind<2.5)c=mix(c,stucco,bar(g.x/11.,.19));
 if(seed<.29)c+=bar(g.y/8.,.017)*vec3(.68,.4,.16);
 if(seed>.71)c+=bar(g.x/13.,.016)*vec3(.67,.43,.16);
 }
 c*=mix(vec3(.87,.91,1.),vec3(1.18,1.07,.96),side);
 c*=.57+.43*smoothstep(-3.,37.,p.y);
 }
 float haze=1.-exp(-(.00028+.00069*exp(-max(0.,p.y)*.015))*dist);
 vec3 horizon=mix(vec3(.91,.637,.533),vec3(.62,.574,.655),clamp(v.y*3.+.035,0.,1.));
 gl_FragColor=vec4(mix(c,horizon,haze),1.);}`,
  });
  const mesh = new T.Mesh(geom, facades);
  mesh.name = 'Downtown • map geometry';
  mesh.renderOrder = 13;
  scene.add(mesh);
  return (frustum) => {
    // Skip the largest consecutive arc wholly outside the camera. Keep all
    // other sectors, including any occluded gaps between visible regions.
    let gap = 0, longest = 0, start = 0;
    if (frustum) {
      for (const sector of sectors) sector.visible = sector.count && frustum.intersectsBox(sector.box);
      for (let i = 0; i < sectors.length * 2 && longest < total; i++) {
        const s = sectors[i % sectors.length];
        gap = s.visible ? 0 : gap + s.count;
        if (gap > longest) {
          longest = gap;
          start = s.end;
        }
      }
    }
    geom.setDrawRange(start, total - longest);
  };
}

// A canopy is four crossed, alpha-cut sprays of individual leaves. The light
// painted on the upper leaflets reads from the entry walk as well as overhead.
function canopy() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d'),
    rng = random(195);
  for (let n = 0; n < 96; n++) {
    const a = n * 2.39996,
      r = Math.sqrt(rng()) * 94;
    const x = 128 + Math.sin(a) * r,
      y = 130 + Math.cos(a) * r;
    const hue = 100 + 75 * rng() + (128 - y) * 0.39;
    for (let j = 0; j < 64; j++) {
      const theta = rng() * 6.28318,
        d = Math.sqrt(rng()) * 31;
      const light = Math.round(hue + rng() * 45 - d * Math.sin(theta) * 1.4);
      ctx.fillStyle = 'rgb(' + light + ',' + light + ',' + Math.round(light * 0.79) + ')';
      ctx.beginPath();
      ctx.ellipse(x + d * Math.cos(theta), y + d * Math.sin(theta), 5.2, 2.1, theta + 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const verts = [],
    uv = [],
    indices = [];
  for (let i = 0; i < 4; i++) {
    const x = Math.cos((Math.PI * i) / 4),
      z = Math.sin((Math.PI * i) / 4),
      k = i * 4;
    for (const [s, t] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      verts.push(s * x + t * 0.35 * z, t, s * z - t * 0.35 * x);
      uv.push(0.5 + s * 0.5, 0.5 + t * 0.5);
    }
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const geom = new T.BufferGeometry();
  geom.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geom.setIndex(indices);
  return [geom, new T.MeshBasicMaterial({ map: tex, alphaTest: 0.42, side: T.DoubleSide })];
}

function grounds(group) {
  const palmData = [];
  const rand = random(205);
  const plate = new T.Mesh(
    new T.BoxGeometry(208, 0.37, 238),
    new T.MeshStandardMaterial({ color: 0x927d72, roughness: 0.61 }),
  );
  plate.position.set(0, -0.25, -57);
  plate.name = 'District platform';
  group.add(plate);
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const pen = c.getContext('2d');
  pen.fillStyle = '#554947';
  pen.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 8; j++) {
      const x = i * 128 + 0.9,
        y = j * 64 + 0.9;
      pen.fillStyle = ['#c6b9ab', '#c8b9ab', '#cabbaa', '#ccbeaf'][Math.floor(rand() * 4)];
      pen.fillRect(x, y, 126.5, 62.5);
    }
  const pixels = pen.getImageData(0, 0, 512, 512);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const n = (rand() + rand() - 1) * 12;
    for (let j = 0; j < 3; j++) pixels.data[i + j] += n;
  }
  pen.putImageData(pixels, 0, 0);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(26, 30);
  tex.anisotropy = 4;
  const paving = new T.Mesh(
    new T.PlaneGeometry(208, 238),
    new T.MeshStandardMaterial({ map: tex, roughness: 0.57 }),
  );
  paving.position.set(0, -0.063, -57);
  paving.rotation.x = -Math.PI / 2;
  group.add(paving);
  const rows = [],
    plant = [],
    crowns = [];
  const obj = new T.Object3D();
  function box(bank, x, y, z, w, h, d, col) {
    obj.position.set(x, y, z);
    obj.scale.set(w, h, d);
    obj.updateMatrix();
    bank.push([obj.matrix.clone(), col]);
  }
  for (const side of [-1, 1]) {
    for (let z = -145; z < 38; z += 12) {
      const x = 63.0 * side,
        h = 6.15 + rand() * 2.1;
      palmData.push([x, z, h]);
      box(plant, x, 0.18, z, 2.6, 0.49, 7, 0x554640);
      box(plant, x, 0.49, z, 2.43, 0.24, 6.8, 0x373d1c);
      box(rows, x, 0.39, z, 2.62, 0.05, 7.02, 0xf7c478);
    }

    for (let z = 78; z < 104; z += 10) palmData.push([side * 17, z, 6.4 + rand() * 1.8]);
  }
  // Greenspace, garden paths and terrace beacons at the water's edge.
  for (const side of [-1, 1]) {
    const x = side * 91;
    box(plant, x, -0.22, -57, 26, 0.3, 234, 0x62544e);
    box(plant, x, -0.17, -57, 24, 0.28, 232, 0x354627);
    for (let row = -166; row < 57; row += 14) {
      box(plant, x, 0.015, row + 8, 24, 0.09, 2.6, 0x938779);
      for (let j = 0; j < 6; j++) {
        const a = x - 10.7 + j * 4.1 + rand(),
          z = row + rand() * 8 - 4;
        const h = 2.6 + rand() * 2.1;
        box(plant, a, h * 0.42, z, 0.28, h * 0.84, 0.28, 0x382c26);
        box(crowns, a, h, z, h * 0.58, h * 0.62, h * 0.58, [0x34411a, 0x454c23, 0x6e712b, 0x233423][j % 4]);
        box(crowns, a - 0.8, h + 0.72, z + 0.6, h * 0.49, h * 0.53, h * 0.48, j % 3 ? 0x465326 : 0x606422);
      }
      box(rows, x, 0.13, row + 7.2, 23, 0.13, 0.09, 0xffbc68);
    }
  }
  // A stepped retaining wall, lawn and lamps follow the little planted spit.
  const spit = new T.InstancedMesh(
    new T.CylinderGeometry(1, 1, 1, 48),
    new T.MeshStandardMaterial({ roughness: 0.75 }),
    3,
  );
  [
    [-0.01, 0.79, 44, 40, 0x826859],
    [0.48, 0.22, 43, 39, 0xc0a487],
    [0.65, 0.35, 41, 37, 0x444f2d],
  ].forEach(([y, h, x, z, tint], i) => {
    obj.position.set(-103, y, -328);
    obj.scale.set(x, h, z);
    obj.updateMatrix();
    spit.setMatrixAt(i, obj.matrix);
    spit.setColorAt(i, new T.Color(tint));
  });
  group.add(spit);
  for (let n = 0; n < 56; n++) {
    const a = (n * Math.PI) / 28;
    box(rows, -103 + 43 * Math.sin(a), 0.69, -328 + 39 * Math.cos(a), 0.69, 0.31, 0.69, 0xffcc87);
  }
  for (let i = 0; i < 110; i++) {
    const x = -145 + rand() * 86,
      z = -366 + rand() * 82;
    if ((x + 103) ** 2 / 1750 + (z + 328) ** 2 / 1400 > 1) continue;
    const y = 2.6 + rand() * 3;
    box(plant, x, 0.66 + y * 0.4, z, 0.24, y * 0.9, 0.24, 0x3b3429);
    box(crowns, x, y + 0.62, z, 2.9, 2.7, 2.9, rand() > 0.5 ? 0x2d4235 : 0x4b592e);
  }
  // Light the outer alleys and soften the edges of the planted beds.
  for (const side of [-1, 1]) {
    for (let z = -141; z < 34; z += 12) {
      const x = 77 * side;
      box(plant, x, 2.31, z, 0.084, 4.94, 0.084, 0x343643);
      box(plant, x - 0.67 * side, 4.78, z, 1.54, 0.095, 0.21, 0x393f42);
      box(rows, x - 1.08 * side, 4.72, z, 0.87, 0.073, 0.21, 0xffbc6b);
    }
    for (let z = -146; z < 33; z += 6) {
      box(plant, 59.7 * side, 0.34, z, 0.23, 0.81, 0.23, 0x3e3933);
      box(rows, 59.7 * side, 0.74, z, 0.24, 0.117, 0.24, 0xffc466);
    }
  }
  // Service entrances bookend the two approach roads, leaving a pedestrian-only deck.
  for (const s of [-1, 1]) {
    box(plant, 36 * s, 1.61, -164, 8, 3.5, 11.1, 0x343436);
    box(plant, 38 * s, 3.51, -164, 13, 0.63, 11.7, 0x725d4b);
    box(rows, 44.5 * s, 3.55, -164, 0.09, 0.1, 11.75, 0xffcc87);
    for (const z of [-169.46, -158.54]) box(plant, 42 * s, 1.52, z, 4.61, 3.49, 0.52, 0x8e7a69);
  }
  const trees = new T.InstancedMesh(...canopy(), crowns.length);
  crowns.forEach(([matrix, col], i) => {
    trees.setMatrixAt(i, matrix);
    trees.setColorAt(i, new T.Color(col).multiplyScalar(1.67));
  });
  group.add(trees);
  // Small lights on the waterfront and around the neighboring streets.
  for (let i = 0; i < city.roads.length; i += 2) {
    const r = city.roads[i];
    if (r.t === 'footway' || r.t === 'service') continue;
    for (let j = 0; j < r.p.length - 1; j += 3) {
      const [x, z] = r.p[j],
        dx = x - X,
        dz = z - Z;
      if ((Math.abs(dx) < 190 && dz > -277 && dz < 150) || dx * dx + dz * dz > 950 * 950) continue;
      box(rows, dx, 2.4, dz, 1.15, 0.53, 1.15, 0xffb665);
    }
  }
  for (let i = 0; i < city.water.length; i++) {
    const points = city.water[i];
    if (points.length < 145) continue;
    for (const [x, z] of points) {
      const dx = x - X,
        dz = z - Z;
      if ((Math.abs(dx) < 145 && dz > -280 && dz < 150) || dx * dx + dz * dz > 850 * 850) continue;
      box(rows, dx, 0.27, dz, 0.88, 0.59, 0.88, 0xffcb79);
    }
  }
  for (const [bank, mat] of [
    [rows, new T.MeshBasicMaterial({ toneMapped: false })],
    [plant, new T.MeshStandardMaterial({ roughness: 0.82 })],
  ]) {
    const b = new T.InstancedMesh(new T.BoxGeometry(), mat, bank.length);
    bank.forEach(([m, col], i) => {
      b.setMatrixAt(i, m);
      b.setColorAt(i, new T.Color(col));
    });
    group.add(b);
  }
  const palmGroup = new T.Group();
  palmGroup.position.y = -0.058;
  group.add(palmGroup);
  createPalms(palmGroup, palmData);
}

// A terrace visitor has a fixed horizon and sees the same skyline from the
// full length of the deck. Bake the three outward views once, before the
// animated fountain is added, instead of drawing the city twice per frame.
function capture(scene, renderer) {
  if (!renderer) return null;
  const target = new T.WebGLRenderTarget(3 * 768, 446, { depthBuffer: true });
  const camera = new T.PerspectiveCamera(60.36, 768 / 446, 0.2, 3300);
  camera.position.set(0, 1.74, -175.96);
  const old = renderer.getRenderTarget(),
    shadows = renderer.shadowMap.needsUpdate;
  renderer.shadowMap.needsUpdate = false;
  renderer.setRenderTarget(target);
  const auto = renderer.autoClear;
  renderer.autoClear = false;
  renderer.clear();
  for (let i = -1; i <= 1; i++) {
    camera.rotation.y = (-i * Math.PI) / 2;
    camera.setViewOffset(768, 446, 0, -0.42 * 446, 768, 446);
    target.viewport.set(768 * (i + 1), 0, 768, 446);
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  }
  renderer.setRenderTarget(old);
  renderer.autoClear = auto;
  renderer.shadowMap.needsUpdate = shadows;
  return target;
}
export async function createDistrict(scene, renderer) {
  const g = new T.Group();
  g.name = 'Dubai • blue hour';
  scene.add(g);
  const mapGroup = new T.Group();
  mapGroup.position.set(-X, 0, -Z);
  g.add(mapGroup);
  const drift = await sky(g);
  ground(mapGroup);
  const skyline = buildings(mapGroup);
  grounds(g);
  const landmarks = new T.Group();
  createLandmarks(landmarks);
  mapGroup.add(landmarks);
  // Adjust the proportions to keep the full spire in a mobile vista.
  landmarks.children[0].scale.y = 0.515;
  const reflectionView = capture(scene, renderer);
  const drive = createTraffic(g, random);
  const water = lake(mapGroup, reflectionView),
    show = createFountain(mapGroup);
  // Draw expensive distant shaders only after opaque booth and roof surfaces.
  // Transparent windows and the fountain remain in Three's transparent pass.
  g.traverse((o) => {
    if (o.isMesh && !o.material.transparent && !o.renderOrder) o.renderOrder = 10;
  });
  const frustum = new T.Frustum(), projection = new T.Matrix4();
  let firstFrame = true;
  return (t, camera) => {
    const view = camera && !firstFrame ? frustum : null;
    firstFrame = false;
    if (view) {
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projection);
    }
    skyline(view);
    drift(t);
    water(t);
    show(t);
    drive(t, view);
  };
}
const path = new T.CatmullRomCurve3(
  [
    [103, 184, 180],
    [47, 120, 146],
    [7, 65, 125],
    [-12, 29, 84],
    [-5, 9.8, 55],
    [-0.7, 2.8, 33],
    [0, 1.65, 22],
  ].map((q) => new T.Vector3(...q)),
);
const aim = new T.CatmullRomCurve3(
  [
    [-54, 132, -271],
    [-28, 56, -190],
    [-5, 14, -112],
    [0, 8, -29],
    [0, 6, 0],
    [0, 4, 3],
    [0, 3, 0],
  ].map((q) => new T.Vector3(...q)),
);
export function flight(t) {
  const u = T.MathUtils.clamp(t, 0, 1);
  const k = u + 0.63 * u * u * (1 - u);
  return { eye: path.getPoint(k).toArray(), look: aim.getPoint(k).toArray() };
}
