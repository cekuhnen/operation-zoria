import * as THREE from 'three';

/** Fixed palette: a cold evening with low sun. */
export const PALETTE = {
  fog: 0xd9b9a6, skyMid: 0x7f8fb5, skyTop: 0x2c3f73, sun: 0xffd9a0,
  sea: 0x24506b, seaLight: 0x3a6c84,
  limestone: 0xb5ae9b, pinewood: [0x3f5a40, 0x466244, 0x3a523c],
  shore: 0x6a6a66, town: [0x6b7358, 0x74765f, 0x626b52], grass: [0x5d7440, 0x687d45, 0x546b3f], heath: [0x7a6f48, 0x857650],
  rock: [0x5f6474, 0x6b7080, 0x555a6b], snow: [0xe6e9f2, 0xd3daea],
  // Carpathians, early autumn
  fields: [0x8a8a4a, 0x6f8246, 0xa3934f, 0x5f7a42, 0x7d6a45, 0x8f9a55], beech: [0x4d6238, 0x5a6a38, 0x6b6a35],
  spruce: [0x34503c, 0x3b5840, 0x2f4937], meadow: [0x8a8c58, 0x97935c, 0x7d8352], beechTree: 0x5d6331,
  pine: 0x2f4a3a, cabins: [0xa83a32, 0xc9973b, 0xd8d3c4], roof: 0x3a3a42,
};
export const SUN = new THREE.Vector3(-0.78, 0.42, -0.35).normalize();
export const CLEAR = { near: 5000, far: 62000 }, THICK = { near: 60, far: 1100 };

export const DITHER = /* glsl */`
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float banded(float v, float n) { return clamp(floor(v * n + bayer4(gl_FragCoord.xy)) / n, 0.0, 1.0); }
`;
/** A negative far distance asks for the smooth picture: the same haze without bands or dither. */
export const HAZE = 'float haze(float d) { float v = smoothstep(fogNear, abs(fogFar), d); return fogFar < 0.0 ? v : banded(v, 12.0); }';

/** Replace the usual fog with our own haze, stepped and dithered in the pixel picture, for every fogged material. */
export function installBandedFog() {
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = length(mvPosition.xyz);\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth;\n uniform float fogNear; uniform float fogFar;\n${DITHER}${HAZE}\n#endif`;
  THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze(vFogDepth));\n#endif';
}

/** sRGB components, for shaders that write display colours directly. */
export const srgb = (hex: number) =>
  new THREE.Vector3((hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255);
