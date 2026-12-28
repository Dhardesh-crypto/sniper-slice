// Octahedral impostors: a tree drawn far off as one camera-facing quad, but painted from 64 pictures
// of the real tree, baked when the map loads, taken from all round and above it (a hemi-octahedron:
// 8 × 8 views spread evenly over the upper half of a sphere). Each frame the quad shows the three
// views nearest the way you look at it, blended, so it turns as you walk round it and looks down
// into it from a hill, which two crossed cards never did. A second set of pictures holds the
// tree's normals, so the sun and the sky light the impostor as they light the tree up close.
// Instanced like the trees (one mesh per type per map chunk); a tree whose cell is drawn whole
// (vegetation.js, cullTreeChunks) collapses its quad to nothing in the shader, so the two never
// show at once. Shadows: the same quad, facing the sun's camera. Wind: the tree's sway (tree-wind.js).
import * as THREE from 'three';
import { windUniforms } from './vegetation.js';
import { WIND } from './tree-wind.js';
import { leafLight } from './props.js';

const N = 8;            // views a side (64 in all)
const RES = 256;        // pixels a view

// Hemi-octahedral mapping: a direction on the upper hemisphere ↔ a point in [−1, 1]².
const GLSL = /* glsl */`
  vec2 hemiOct(vec3 d) {
    d.y = max(d.y, 0.0);
    vec2 p = d.xz / (abs(d.x) + abs(d.y) + abs(d.z));
    return vec2(p.x + p.y, p.x - p.y);
  }
  vec3 hemiDir(vec2 uv) {
    vec2 p = vec2(uv.x + uv.y, uv.x - uv.y) * 0.5;
    return normalize(vec3(p.x, 1.0 - abs(p.x) - abs(p.y), p.y));
  }
  // A view's basis (tree space): the way it looks from, its right, its up.
  void frameBasis(vec2 cell, out vec3 d, out vec3 r, out vec3 u) {
    d = hemiDir(cell / ${(N - 1).toFixed(1)} * 2.0 - 1.0);
    vec3 up = abs(d.y) > 0.999 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
    r = normalize(cross(up, d)); u = cross(d, r);
  }`;
const hemiDirJS = (u, v) => {
  const px = (u + v) / 2, pz = (u - v) / 2;
  return new THREE.Vector3(px, 1 - Math.abs(px) - Math.abs(pz), pz).normalize();
};

// Bake one tree: parts { trunk, crown } ({ geometry, material } at the tree's own size, its foot at
// the origin). Returns { albedo, normal, center, radius } (two N·RES square textures).
export function bakeImpostor(renderer, parts) {
  const box = new THREE.Box3();
  for (const p of Object.values(parts)) { p.geometry.computeBoundingBox(); box.union(p.geometry.boundingBox); }
  const center = box.getCenter(new THREE.Vector3()), radius = box.getSize(new THREE.Vector3()).length() / 2 * 1.02;
  const size = N * RES;
  const target = (srgb) => {
    const t = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 4 });
    t.texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.texture.anisotropy = 4;
    return t;
  };
  const albedo = target(true), normal = target(false);
  // What each picture records: the colour as the material has it, unlit (map × colour), and the
  // normal in the tree's own space; both cut out by the map's alpha. All 64 views in one draw: 64
  // copies of the tree, each turned so that its view looks down −z, set out on the atlas's grid
  // under one camera (one render, one resolve and one set of mips per pass, not 64: in a software
  // renderer, the smoke test's, the 64 took minutes).
  const scene = new THREE.Scene(), meshes = [];
  const M = new THREE.Matrix4(), T = new THREE.Matrix4(), d = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3();
  const place = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    d.copy(hemiDirJS(i / (N - 1) * 2 - 1, j / (N - 1) * 2 - 1));
    const up = Math.abs(d.y) > 0.999 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
    r.crossVectors(up, d).normalize(); u.crossVectors(d, r);
    M.set(r.x, r.y, r.z, 0, u.x, u.y, u.z, 0, d.x, d.y, d.z, 0, 0, 0, 0, 1);
    T.makeTranslation((2 * i + 1 - N) * radius, (2 * j + 1 - N) * radius, 0);
    place.push(T.clone().multiply(M).multiply(new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z)));
  }
  for (const p of Object.values(parts)) {
    const m = p.material;
    const flat = new THREE.MeshBasicMaterial({ map: m.map, color: m.color, alphaTest: m.alphaTest || 0, side: m.side });
    const nrm = new THREE.ShaderMaterial({
      uniforms: { map: { value: m.map }, alphaTest: { value: m.alphaTest || 0 } },
      vertexShader: `varying vec3 vN; varying vec2 vUv;
        void main() { vN = normal; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D map; uniform float alphaTest; varying vec3 vN; varying vec2 vUv;
        void main() { float a = ${m.map ? 'texture2D(map, vUv).a' : '1.0'}; if (a < alphaTest) discard;
          gl_FragColor = vec4(normalize(vN) * 0.5 + 0.5, 1.0); }`,
      side: m.side,
    });
    const mesh = new THREE.InstancedMesh(p.geometry, flat, place.length);
    place.forEach((x, k) => mesh.setMatrixAt(k, x));
    mesh.frustumCulled = false;
    mesh.userData.passes = [flat, nrm];
    scene.add(mesh); meshes.push(mesh);
  }
  const cam = new THREE.OrthographicCamera(-N * radius, N * radius, N * radius, -N * radius, 0.01, radius * 8);
  cam.position.set(0, 0, radius * 4); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  const prev = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(),
    auto: renderer.autoClear, shadow: renderer.shadowMap.autoUpdate, tone: renderer.toneMapping };
  renderer.shadowMap.autoUpdate = false; renderer.autoClear = true; renderer.toneMapping = THREE.NoToneMapping;
  [albedo, normal].forEach((rt, pass) => {
    for (const m of meshes) m.material = m.userData.passes[pass];
    renderer.setRenderTarget(rt);
    renderer.setClearColor(pass ? 0x8080ff : 0x2a3320, 0);     // (the edges' colour where alpha fades: the leaves' own, not black)
    renderer.render(scene, cam);
  });
  renderer.setRenderTarget(prev.target); renderer.setClearColor(prev.color, prev.alpha);
  renderer.autoClear = prev.auto; renderer.shadowMap.autoUpdate = prev.shadow; renderer.toneMapping = prev.tone;
  for (const m of meshes) { for (const p of m.userData.passes) p.dispose(); m.dispose(); }
  return { albedo: albedo.texture, normal: normal.texture, center, radius };
}

// Shared by every impostor: where the viewer is and how far round it trees are drawn whole (set
// each frame by cullTreeChunks), so an instance in a cell drawn whole hides itself.
export const impostorUniforms = { uViewer: { value: new THREE.Vector2() }, uNear: { value: 55 }, uCell: { value: 31.25 } };

// The vertex half, shared by the lit material and the shadow's: the quad, its three views, and the
// test that hides it where the whole tree is drawn.
const VERTEX = /* glsl */`
  attribute vec2 aCell;
  uniform sampler2D tAlbedo; uniform vec4 uBound; uniform vec2 uViewer; uniform float uNear, uCell;
  uniform float uTime; uniform vec2 uWind;
  varying vec2 vUvA, vUvB, vUvC; varying vec3 vW; varying vec3 vRX, vRY, vRZ;
  vec3 impWorld;
  ${GLSL}
`;
const PLACE = /* glsl */`
  {
    // Hidden where its cell is drawn whole (the same test as cullTreeChunks makes on the CPU).
    vec2 dc = max(abs(aCell - uViewer) - 0.5 * uCell, 0.0);
    bool whole = dot(dc, dc) < uNear * uNear;
    mat3 R = mat3(instanceMatrix);
    float s = length(R[1]);
    R /= s;
    vec3 C = (instanceMatrix * vec4(uBound.xyz, 1.0)).xyz;
    vec3 V = normalize(cameraPosition - C);
    vec3 Vl = transpose(R) * V;                                   // (the view in the tree's own space)
    vec2 g = (hemiOct(Vl) * 0.5 + 0.5) * ${(N - 1).toFixed(1)};
    vec2 b = floor(g), f = g - b;
    vec2 cA, cB, cC;
    if (f.x + f.y < 1.0) { cA = b; cB = b + vec2(1.0, 0.0); cC = b + vec2(0.0, 1.0); vW = vec3(1.0 - f.x - f.y, f.x, f.y); }
    else { cA = b + vec2(1.0); cB = b + vec2(1.0, 0.0); cC = b + vec2(0.0, 1.0); vW = vec3(f.x + f.y - 1.0, 1.0 - f.y, 1.0 - f.x); }
    cA = min(cA, vec2(${(N - 1).toFixed(1)})); cB = min(cB, vec2(${(N - 1).toFixed(1)})); cC = min(cC, vec2(${(N - 1).toFixed(1)}));
    // The quad, square to the line from the tree to the eye, as big as the tree's sphere.
    vec3 up = abs(V.y) > 0.999 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0);
    vec3 qr = normalize(cross(up, V)), qu = cross(V, qr);
    vec3 off = (qr * position.x + qu * position.y) * uBound.w * s;
    // Each view's picture coordinates for this corner: the corner seen in that view's own frame.
    vec3 Pl = transpose(R) * off / s;
    vec3 d, r, u;
    frameBasis(cA, d, r, u); vUvA = (cA + vec2(dot(Pl, r), dot(Pl, u)) / (2.0 * uBound.w) + 0.5) / ${N.toFixed(1)};
    frameBasis(cB, d, r, u); vUvB = (cB + vec2(dot(Pl, r), dot(Pl, u)) / (2.0 * uBound.w) + 0.5) / ${N.toFixed(1)};
    frameBasis(cC, d, r, u); vUvC = (cC + vec2(dot(Pl, r), dot(Pl, u)) / (2.0 * uBound.w) + 0.5) / ${N.toFixed(1)};
    vRX = R[0]; vRY = R[1]; vRZ = R[2];
    // The wind's lean and sway (tree-wind.js, the same numbers), by the height of the corner.
    vec3 root = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 wp = C + off;
    float k = clamp((wp.y - root.y) / (uBound.y * 2.0 * s), 0.0, 1.4); k *= k;
    float ws = length(uWind);
    vec2 dir = ws > 0.01 ? uWind / ws : vec2(1.0, 0.0);
    float ph = uTime * 2.0 / sqrt(max(0.5, uBound.y * 2.0 * s / 8.0)) + root.x * 0.071 + root.z * 0.053;
    float gust = 0.6 + 0.4 * sin(uTime * 0.31 - root.x * 0.012 - root.z * 0.009);
    float h = uBound.y * 2.0 * s * k * ws;
    wp.xz += dir * h * (${WIND.LEAN.toFixed(4)} * gust + ${WIND.SWING.toFixed(4)} * gust * sin(ph)) + vec2(-dir.y, dir.x) * h * ${WIND.CROSS.toFixed(4)} * sin(ph * 0.73 + 1.3);
    #ifndef IMP_SHADOW
    if (whole) wp = C;                                              // (collapsed: nothing drawn)
    #endif
    impWorld = wp;
    mvPosition = viewMatrix * vec4(wp, 1.0);
    gl_Position = projectionMatrix * mvPosition;
  }`;
const SAMPLE = /* glsl */`
  vec4 impAlbedo() {
    vec4 a = texture2D(tAlbedo, vUvA) * vW.x + texture2D(tAlbedo, vUvB) * vW.y + texture2D(tAlbedo, vUvC) * vW.z;
    return a;
  }`;

// The material for one baked tree (bake: bakeImpostor's result). Lit like the crowns (props.js
// crownShading: matte, both sides one), its normals from the pictures.
export function impostorMaterial(bake) {
  const bound = new THREE.Vector4(bake.center.x, bake.center.y, bake.center.z, bake.radius);
  const uniforms = { tAlbedo: { value: bake.albedo }, tNormal: { value: bake.normal }, uBound: { value: bound } };
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, alphaTest: 0.35 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, impostorUniforms, { uTime: windUniforms.uTime, uWind: windUniforms.uWind });
    sh.vertexShader = VERTEX + sh.vertexShader.replace('#include <project_vertex>', 'vec4 mvPosition;\n' + PLACE)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(impWorld, 1.0);');
    sh.fragmentShader = `uniform sampler2D tAlbedo, tNormal; varying vec2 vUvA, vUvB, vUvC; varying vec3 vW; varying vec3 vRX, vRY, vRZ;
      ${SAMPLE}\n` + sh.fragmentShader
      .replace('#include <map_fragment>', 'vec4 imp = impAlbedo(); diffuseColor *= vec4(imp.rgb, smoothstep(0.1, 0.6, imp.a));')
      .replace('#include <normal_fragment_begin>', `
        vec3 nl = (texture2D(tNormal, vUvA).xyz * vW.x + texture2D(tNormal, vUvB).xyz * vW.y + texture2D(tNormal, vUvC).xyz * vW.z) * 2.0 - 1.0;
        vec3 normal = normalize((viewMatrix * vec4(mat3(vRX, vRY, vRZ) * nl, 0.0)).xyz);
        vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.specularF90 = 0.04; material.specularColorBlended = vec3(0.02);`);
  };
  mat.customProgramCacheKey = () => 'impostor';
  leafLight(mat);
  // Both faces in the shadow pass: three draws a front-sided mesh's back faces there, and this quad
  // always faces whoever looks, the sun included, so its back was never seen and no tree cast a
  // shadow at all (found 5 Dec 2026 when the shafts in the haze came out with no beams).
  mat.shadowSide = THREE.DoubleSide;
  // The shadow: the same quad and cut-out, seen from the sun; for every tree, the ones drawn whole
  // too (theirs cast none: the tree from the sun's side is what a shadow is, at a quad's cost).
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, impostorUniforms, { uTime: windUniforms.uTime, uWind: windUniforms.uWind });
    sh.vertexShader = '#define IMP_SHADOW\n' + VERTEX + sh.vertexShader.replace('#include <project_vertex>', 'vec4 mvPosition;\n' + PLACE);
    sh.fragmentShader = `uniform sampler2D tAlbedo; varying vec2 vUvA, vUvB, vUvC; varying vec3 vW;\n${SAMPLE}\n` + sh.fragmentShader
      .replace('#include <alphatest_fragment>', 'if (impAlbedo().a < 0.35) discard;');
  };
  depth.customProgramCacheKey = () => 'impostor-depth';
  return { material: mat, depth };
}

// The quad every impostor instance draws (its corners ±1; the shader sizes and turns it).
export const impostorQuad = new THREE.PlaneGeometry(2, 2);
