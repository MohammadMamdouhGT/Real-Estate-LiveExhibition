import * as THREE from '../../vendor/three.module.js';

// This arrangement is original choreography, laid out within the lake outline.
// All three passes use the same nozzles. Position and motion are evaluated on
// the GPU so that a frame update only changes one number.
export function createFountain(scene) {
  const nozzles = [];
  const rings = [
    [0, 238, 18],
    [65, 211, 14],
    [126, 178, 19],
    [190, 150, 15],
    [240, 135, 11],
  ];
  rings.forEach(([x, z, r], i) => {
    const count = Math.round((2 * Math.PI * r) / 5);
    for (let j = 0; j < count; j++) {
      const angle = (j * 2 * Math.PI) / count;
      nozzles.push(x + r * Math.cos(angle), z + r * Math.sin(angle), angle, 1);
    }
    nozzles.push(x, z, i * 2.4, 2);
    if (!i) return;
    const [a, b, s] = rings[i - 1];
    const d = Math.hypot(x - a, z - b);
    for (let m = s + 4; m < d - r - 2; m += 4) {
      const bend = 10 * Math.sin((Math.PI * (m - s)) / (d - r - s)) * (i % 2 ? 1 : -1);
      nozzles.push(a + ((x - a) * m - (z - b) * bend) / d, b + ((z - b) * m + (x - a) * bend) / d, 1.1, 0);
    }
  });
  const nozzle = new THREE.InstancedBufferAttribute(new Float32Array(nozzles), 4);
  const clock = { value: 0 };
  const header = `
    #include <fog_pars_vertex>
    uniform float t;
    attribute vec4 nozzle;
    varying vec2 coord;
    varying float opacity;
    float rise(float v){ return .5+.5*sin(v); }
    float pressure(){
      // Travelling wave and an occasional synchronized crescendo.
      float wave=rise(1.48*t-.065*nozzle.x-.021*nozzle.y+1.25);
      float swell=smoothstep(.48,.98,cos(.47*t-.5));
      float pulse=mix(wave,1.,swell*.82);
      if(nozzle.w>1.5)return 6.+45.*pulse*pulse;
      if(nozzle.w<.5)return 2.5+10.*pulse;
      float spin=rise(2.*nozzle.z+1.68*t);
      return 3.5+pulse*(8.+11.*spin);
    }
    vec3 arc(float q,float h){
      float drift=nozzle.w>1.5 ? 1.6 : (.55+.19*h)*sin(.92*t+.035*nozzle.x);
      vec2 xz=nozzle.xy+vec2(cos(nozzle.z),sin(nozzle.z))*(q*drift);
      xz.x+=.035*h*q*q;
      return vec3(xz.x, h*q*(2.-q)-.13, xz.y);
    }
  `;
  function add(name, positions, index, vertex, fragment, points = false) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('nozzle', nozzle);
    geometry.instanceCount = nozzle.count;
    if (index) geometry.setIndex(index);
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(119, 19, 186), 175);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), t: clock },
      vertexShader:
        header +
        `
        void main(){
          float h=pressure();
          ${vertex}
          gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: `
        #include <fog_pars_fragment>
        varying vec2 coord;
        varying float opacity;
        uniform float t;
        void main(){
          ${fragment}
          gl_FragColor=vec4(.91,.99,1.,alpha*opacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }
      `,
    });
    const object = points ? new THREE.Points(geometry, material) : new THREE.Mesh(geometry, material);
    object.name = 'Fountain ' + name;
    object.renderOrder = 3;
    scene.add(object);
  }
  // A thin line of foam and an expanding wavelet at the base of each jet.
  add(
    'foam',
    [-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0],
    [0, 1, 2, 2, 1, 3],
    `
    vec3 pos=arc(0.,h);
    pos.y=-.054;
    pos.xz+=position.xy*(2.2+.055*h);
    vec4 mvPosition=modelViewMatrix*vec4(pos,1.);
    coord=position.xy;
    opacity=.6;
  `,
    `
    float d=length(coord);
    float ring=sin(27.*d-4.3*t);
    float alpha=(1.-smoothstep(.05,.91,d))*(.53+.35*ring);
  `,
  );
  const strip = [],
    indices = [];
  for (let i = 0; i <= 12; i++) {
    strip.push(-1, i / 12, 0, 1, i / 12, 0);
    if (i) {
      const k = 2 * i;
      indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
  }
  // A tapering water core surrounded by translucent spray.
  add(
    'plumes',
    strip,
    indices,
    `
    float q=position.y;
    vec4 mvPosition=modelViewMatrix*vec4(arc(q,h),1.);
    float width=(.24+.01*h)+(1.05+.033*h)*q*q;
    mvPosition.x+=position.x*width;
    coord=position.xy;
    opacity=.95-.44*q;
  `,
    `
    float r=abs(coord.x);
    float alpha=(1.-smoothstep(.72,1.,coord.y))*
      (.36*(1.-smoothstep(0.,1.,r))+.58*(1.-smoothstep(.02,.38,r)));
  `,
  );
  let seed = 7087;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const drops = [];
  for (let i = 0; i < 64; i++) drops.push(random(), random(), random());
  add(
    'droplets',
    drops,
    null,
    `
    float q=2.*fract(position.x+nozzle.x*.017+t*(.185+.09*position.z));
    float a=6.2831853*position.y+nozzle.z;
    vec3 pos=arc(q,h*(.8+.22*position.z));
    pos.xz+=vec2(cos(a),sin(a))*q*(.4+.051*h)*position.x;
    vec4 mvPosition=modelViewMatrix*vec4(pos,1.);
    float diameter=.17+.4*position.z+.01*h;
    gl_PointSize=clamp(700.*diameter/max(1.,-mvPosition.z),1.,13.);
    opacity=(1.-smoothstep(1.05,2.,q))*(.38+.44*position.z);
    coord=position.xy;
  `,
    `
    float alpha=1.-smoothstep(.04,.5,length(gl_PointCoord-.5));
  `,
    true,
  );
  return (elapsedSeconds) => {
    clock.value = elapsedSeconds;
  };
}
