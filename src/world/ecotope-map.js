// The picture ecotope.js draws of a site, as the shaders read it: one set of uniforms for the terrain
// (terrain.js) and every wall that moss climbs (ecotope-view.js). Apart from both, so neither needs the other.
// ?noeco in the address leaves all of it off (for before-and-after pictures).
import * as THREE from 'three';

export const ecoOn = (map) => !!map.ecotope && !map.winter && !(typeof location !== 'undefined' && new URLSearchParams(location.search).has('noeco'));

const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
export const ecoUniforms = { uEco: { value: blank }, uEcoBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uEcoY: { value: 0 } };
export const ECO_READ = /* glsl */`uniform sampler2D uEco; uniform vec4 uEcoBox;
  vec4 ecoAt(vec2 p) { vec2 u = (p - uEcoBox.xy) / uEcoBox.zw; vec4 e = texture2D(uEco, u); return e * e.a * step(0.0, u.x) * step(u.x, 1.0) * step(0.0, u.y) * step(u.y, 1.0); }\n`;
