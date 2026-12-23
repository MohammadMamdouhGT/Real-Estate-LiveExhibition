import * as T from '../vendor/three.module.js';

// One depth buffer for contact shading and a reduced-resolution glare buffer.
// Smaller GPUs can render the same scene directly, without either pass.
export function lighting(renderer, scene, camera) {
  const basic = () => renderer.render(scene, camera);
  if (
    !renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.capabilities.maxSamples < 2 ||
    navigator.deviceMemory < 4
  )
    return basic;
  const gl = renderer.getContext();
  const supported = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES);
  if (!supported?.length) return basic;
  const hdr = new T.WebGLRenderTarget(8, 8, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(8, 8),
    samples: Math.min(...supported.filter((n) => n >= 2)),
  });
  if (!Number.isFinite(hdr.samples)) return basic;
  const blur = new T.WebGLRenderTarget(2, 2, {
    depthBuffer: false,
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipMapLinearFilter,
  });
  const screen = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geo = new T.PlaneGeometry(2, 2),
    uvStep = new T.Vector2(),
    bufferSize = new T.Vector2();
  const taps = { value: 12 };
  const vertexShader = 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}';
  function pass(fragmentShader) {
    const uniforms = {
      image: { value: hdr.texture },
      depth: { value: hdr.depthTexture },
      glow: { value: blur.texture },
      stepUV: { value: uvStep },
      invProj: { value: camera.projectionMatrixInverse },
      taps,
    };
    const m = new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new T.Mesh(geo, m);
    quad.frustumCulled = false;
    return quad;
  }
  const highlights = pass(`
 varying vec2 st;uniform vec2 stepUV;uniform sampler2D image;uniform int taps;
 void main(){
   vec3 sum=vec3(0.);
   int side=taps>=10?4:2;
   for(int i=0;i<side;i++)for(int j=0;j<side;j++){
     vec2 offset=(vec2(i,j)+.5)*(4./float(side))-2.;
     vec3 v=textureLod(image,st+offset*stepUV,0.).rgb;
     float peak=max(v.r,max(v.g,v.b));
     sum+=min(v,vec3(4.))*smoothstep(.77,1.7,peak);
   }
   gl_FragColor=vec4(sum/float(side*side),1.);
 }`);
  const output = pass(`
 varying vec2 st; uniform sampler2D image,depth,glow;uniform vec2 stepUV;uniform mat4 invProj;uniform int taps;
 vec3 point(vec2 p){
   float d=textureLod(depth,p,0.).x;
   vec4 q=invProj*vec4(p*2.-1.,d*2.-1.,1.);
   return q.xyz/q.w;
 }
 float shade(){
   vec3 p=point(st);
   vec3 n=normalize(cross(dFdx(p),dFdy(p)));
   if(p.z< -46.||dot(n,n)<.1)return 1.;
   float angle=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
   vec2 dir=vec2(cos(angle),sin(angle));
   float ao=0.;
   float scale=min(48.,.31/(-p.z*invProj[1][1]*stepUV.y));
   for(int i=0;i<taps;i++){
     float t=(float(i)+.5)/float(taps);
     vec3 v=point(st+stepUV*dir*(1.6+t*t*scale))-p;
     float l=length(v);
     ao+=max(dot(n,v)/max(.001,l)-.095,0.)*(1.-smoothstep(.07,.78,l));
     dir=mat2(-.7374,.6755,-.6755,-.7374)*dir;
   }
   return 1.-min(.53,ao*1.824/float(taps))*(1.-smoothstep(25.,46.,-p.z));
 }
 void main(){
  vec3 c=texture2D(image,st).rgb;
  c*=shade();
  vec3 halo=textureLod(glow,st,1.15).rgb*.17+textureLod(glow,st,2.54).rgb*.13+textureLod(glow,st,3.86).rgb*.075;
  c+=halo*vec3(1.,.92,.84);
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 graded=gl_FragColor.rgb;
  float y=dot(graded,vec3(.299,.587,.114));
  graded=mix(vec3(y),graded,1.055);
  graded+=vec3(-.006,.003,.017)*pow(1.-clamp(y,0.,1.),2.);
  gl_FragColor.rgb=graded;
 }`);
  // The skyline shaders were authored in display space. Remap their colours
  // to linear radiance before compositing them behind the glass.
  const converted = new Set();
  scene.getObjectByName('Dubai • blue hour')?.traverse((obj) => {
    const m = obj.material;
    if (!m?.isShaderMaterial || converted.has(m) || m.fragmentShader.includes('tonemapping_fragment')) return;
    converted.add(m);
    m.fragmentShader =
      m.fragmentShader.replace(/void\s+main\s*\(/, 'void districtMain(') +
      `
    void main(){
     districtMain();
     vec3 c=max(vec3(.0),gl_FragColor.rgb);
     gl_FragColor.rgb=pow(c,vec3(1.88))*(.51+.93*pow(c,vec3(6.)));
    }`;
    m.needsUpdate = true;
  });
  // Changing a uniform keeps the grading consistent and avoids a shader
  // compilation stall if the GPU gets busy during the tour.
  const sampleCounts = [12, 9, 7, 5];
  return (level = 0) => {
    taps.value = sampleCounts[level];
    const { x: w, y: h } = renderer.getDrawingBufferSize(bufferSize);
    if (hdr.width !== w || hdr.height !== h) {
      hdr.setSize(w, h);
      blur.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
      uvStep.set(1 / w, 1 / h);
    }
    renderer.setRenderTarget(hdr);
    basic();
    renderer.setRenderTarget(blur);
    renderer.render(highlights, screen);
    renderer.setRenderTarget(null);
    renderer.render(output, screen);
  };
}
