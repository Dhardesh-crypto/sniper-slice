// Ivy on a ruined wall (one house, Operation Black Pine). Grown over that house's own walls
// with tree.js and frozen (tools/ivy), so it belongs to one ruin: move or reseed the ruin and it has to
// be grown again. Two meshes, 'stems' and 'leaves'; the leaves stir in the game's wind (the same gusts
// as tree-wind.js), held where they cling: each card shivers about its stalk. No collision.
// ?noivy in the address leaves it off (for before-and-after pictures).
import * as THREE from 'three';
import { crownShading, modelParts } from './props.js';
import { windUniforms } from './vegetation.js';

const STIR = 0.007;      // m a leaf's tip moves per m/s of wind
const OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).has('noivy');

function stir(m) {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    Object.assign(sh.uniforms, { uTime: windUniforms.uTime, uWind: windUniforms.uWind });
    sh.vertexShader = 'uniform float uTime;\nuniform vec2 uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
      {
        float tip = clamp(1.0 - uv.y, 0.0, 1.0), ws = length(uWind);       // 0 at the stalk
        float gust = 0.6 + 0.4 * sin(uTime * 0.31 - position.x * 0.4 - position.z * 0.3);
        float a = uTime * 3.1 + position.x * 1.7 + position.y * 1.3 + position.z * 1.9;
        // Out from the wall a little, and along it with the wind.
        vec3 away = normal * (0.5 + 0.5 * sin(a)) + vec3(uWind.x, 0.0, uWind.y) / max(ws, 0.01) * (0.4 + sin(a * 0.8 + 1.0) + 0.4 * sin(a * 2.3));
        transformed += away * tip * ws * gust * ${STIR.toFixed(4)};
      }`);
  };
  m.customProgramCacheKey = () => (prevKey?.() ?? '') + '|ivy';
}

// x, y, z: the ruin's centre on its floor, as given to ruin() (cover.js).
export function ivy(b, key, { x, y, z }) {
  const parts = !OFF && modelParts(key, { leaves: [2.15, 1.8, 1.75] });   // (the card is drawn dark: in the woods' shade it went black)
  if (!parts) return;
  for (const [name, { geometry, material }] of Object.entries(parts)) {
    if (name === 'leaves') {
      // Lit as one mass, leaning to the sky (as the trees' crowns are), not card by card.
      const n = geometry.attributes.normal, v = new THREE.Vector3();
      for (let i = 0; i < n.count; i++) { v.fromBufferAttribute(n, i); v.y = Math.abs(v.y) + 0.8; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); }
      // Snow lies on some of the leaves, not all of them (winter.js; by the way they face, every one leans to the sky).
      const snow = new Float32Array(n.count), p = geometry.attributes.position;
      for (let i = 0; i < n.count; i++) snow[i] = Math.max(0, Math.sin(p.getX(i) * 5.1 + p.getZ(i) * 4.3) * Math.sin(p.getY(i) * 3.7 + p.getX(i) * 2.0)) * 0.6 + 0.12;
      geometry.setAttribute('snowCover', new THREE.BufferAttribute(snow, 1)); material.userData.snowCover = true;
      crownShading(material); stir(material);
    } else material.color.setRGB(0.13, 0.095, 0.06);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = name === 'leaves'; mesh.receiveShadow = true;
    mesh.raycast = () => {};             // (bullets and sight go by the wall behind it)
    b.group.add(mesh);
  }
}
