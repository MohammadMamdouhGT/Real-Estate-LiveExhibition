import * as T from '../vendor/three.module.js';

// The clothing patterns are tightly packed into a single atlas. At a distance,
// coarser mipmaps mix the fabric with unrelated light areas along its seams.
export function prepareVisitorTexture(map, gl) {
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
  map.anisotropy = 1;
  map.minFilter = T.LinearMipmapLinearFilter;
  // Three calls onUpdate with this texture bound after each WebGL upload,
  // including after context recovery. Allow up to a 50/50 blend with the
  // first downsample to soften fine detail without washing out dark seams.
  map.onUpdate = () => gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 0.5);
}
