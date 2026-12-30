// Draws what ecotope.js worked out for a map that asks for it (`ecotope: { box, soil, trails, stay }`):
// the ground's share is handed to the terrain's shader, the plants stand in chunks beside ground.js's
// own, and the feet of the walls that never dry go green. Built once, when the mission's site stands.
// None of it hides anybody: it is all below the knee.
import * as THREE from 'three';
import { survey, plants, groundImage } from './ecotope.js';
import { heightAt, activeMap, roadList } from './terrain.js';
import { tuftGeometry, grassMaterial, tellGround } from './vegetation.js';
import { makeRng } from './noise.js';
import { ecoOn, ecoUniforms, ECO_READ } from './ecotope-map.js';

const CHUNK = 40, EAVES = 0.6;    // (an ordinary eave keeps no rain off: it drips at the wall's foot)
const SORTS = 3;
const RANGE = { tuft: 75, tall: 120, fern: 90, poppy: 85, anemone: 65, bush: 170 };

// models: ground.js's own plants, already shaded for this country (a model's cards can be made ready only once).
// Every wall standing on the site: the kit's own plaster, stone and boards (their materials know their
// tile), the houses' baked skins, and the plinths under them. Once all of it is dressed (main.js).
export function mossWalls(scene) {
  if (!ecoOn(activeMap())) return;
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial && (m.userData.tile || /^skin_/.test(m.userData.look?.key ?? '') || (m.vertexColors && !m.map && (o.userData.decor || o.parent === scene) && o !== scene.getObjectByName('terrain')))) mossy(m);
  });
}

export function growEcotope(world, scene, models) {
  const map = activeMap();
  if (!ecoOn(map)) return null;
  const t0 = performance.now();
  const E = map.ecotope, [x0, z0, x1, z1] = E.box, L = map.light ?? {};
  const inBox = (b) => b.max.x > x0 && b.min.x < x1 && b.max.z > z0 && b.min.z < z1;
  const flat = (b) => { const g = heightAt((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2); return { x0: b.min.x, z0: b.min.z, x1: b.max.x, z1: b.max.z, low: b.min.y - g, top: b.max.y - g }; };
  // What stands on the ground, from the boxes you walk into; what hangs over it, from the meshes.
  const solids = world.boxes.filter(inBox).map(flat).filter(b => b.low < 0.6 && b.top > 0.15);
  const roofs = [], bb = new THREE.Box3(), train = world.site.train?.group;
  const look = (o) => {
    if (o === train || o === world.terrain || o.isInstancedMesh || o.isSkinnedMesh) return;
    if (o.isMesh && o.parent !== scene && o.material.visible !== false) {
      bb.setFromObject(o, true);
      const w = bb.max.x - bb.min.x, d = bb.max.z - bb.min.z;
      if (inBox(bb) && w > 1.5 && d > 1.5 && w < 120 && d < 60) { const f = flat(bb); if (f.low > 1.8 && f.low < 30) roofs.push({ ...f, x0: f.x0 + EAVES, z0: f.z0 + EAVES, x1: f.x1 - EAVES, z1: f.z1 - EAVES }); }
    }
    for (const c of o.children) look(c);
  };
  look(scene);
  // The sun over the day: as high as the mission's own at its hour, lower toward morning and evening.
  const suns = [-60, -35, -12, 12, 35, 60].map(a => new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(Math.min(84, (L.zenith ?? 60) - 8 + Math.abs(a) * 0.45)), THREE.MathUtils.degToRad((L.azimuth ?? 200) + a)).toArray());
  const F = map.focus, lines = Object.values(map.routes ?? {}).map(r => ({ pts: r.map(([x, z]) => [F.x + x, F.z + z]), w: 0.45, k: 1 }));
  lines.push(...(E.trails ?? []).map(t => (Array.isArray(t) ? { pts: t, w: 0.5, k: 1 } : t)));
  for (const r of roadList()) lines.push({ pts: r.path.pts.map(p => [p[0], p[1]]), w: r.width / 3, k: 0.8 });
  const posts = world.soldiers.filter(s => Math.abs(s.root.position.y - heightAt(s.root.position.x, s.root.position.z)) < 0.3).map(s => [s.root.position.x, s.root.position.z, 1.1]);
  // (the supplies set out in the yard, so none lies lost in the grass: men have been at them)
  const set = map.pickups?.({ world, on: (x, z) => new THREE.Vector3(x, 0, z) });
  for (const { at } of [...(set?.boxes ?? []), ...(set?.benches ?? [])]) posts.push([at.x, at.z, 1]);
  const S = survey({ box: E.box, solids, roofs, suns, lines, posts, doors: (world.site.doors ?? []).map(d => [d.centre.x, d.centre.z]), soil: E.soil, stay: E.stay });

  const tex = new THREE.DataTexture(groundImage(S), S.nx, S.nz);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  ecoUniforms.uEco.value = tex; ecoUniforms.uEcoBox.value.set(x0, z0, x1 - x0, z1 - z0); ecoUniforms.uEcoY.value = heightAt((x0 + x1) / 2, (z0 + z1) / 2);

  // The plants, a mesh per kind and 40 m chunk, drawn near you (farther through a scope: ground.js cullGround).
  const parts = { ...models };
  const rng = makeRng(311), grass = grassMaterial(); grass.userData.ecotope = true;
  for (let i = 0; i < SORTS; i++) {     // (a few sorts of each: a tuft is lit for the sun's own side, so it can't be turned)
    parts[`tuft${i}`] = { geometry: tuftGeometry(rng, 9, 0.32), material: grass };
    parts[`tall${i}`] = { geometry: tuftGeometry(rng, 11, 0.58), material: grass };
  }
  const list = plants(S, { seed: 5 }), by = new Map(), chunks = new Map();
  for (const p of list) {
    if (p.kind === 'tuft' || p.kind === 'tall') { p.kind += Math.floor(p.a * 100) % SORTS; p.a = 0; }
    if (!parts[p.kind]) continue;
    const k = `${p.kind},${Math.floor(p.x / CHUNK)},${Math.floor(p.z / CHUNK)}`; if (!by.has(k)) by.set(k, []); by.get(k).push(p); }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), at = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (const [k, ps] of by) {
    const [kind, cx, cz] = k.split(','), part = parts[kind], im = new THREE.InstancedMesh(part.geometry, part.material, ps.length);
    ps.forEach((p, i) => im.setMatrixAt(i, m.compose(at.set(p.x, heightAt(p.x, p.z) - 0.03, p.z), q.setFromAxisAngle(up, p.a), s.setScalar(p.s))));
    im.castShadow = kind === 'bush'; im.receiveShadow = true;
    if (/^t/.test(kind)) { im.userData.noAO = true; tellGround(im); }     // (blades thinner than a pixel from afar: vegetation.js)
    im.computeBoundingSphere();
    scene.add(im);
    const c = `${cx},${cz}`;
    if (!chunks.has(c)) chunks.set(c, { x: (+cx + 0.5) * CHUNK, z: (+cz + 0.5) * CHUNK, half: CHUNK / 2, meshes: [] });
    chunks.get(c).meshes.push({ mesh: im, range: RANGE[kind.replace(/\d/, '')] });
  }
  return { survey: S, ms: performance.now() - t0, chunks: [...chunks.values()], count: list.length };
}

// Moss and rising damp at the foot of a wall, as high as the ground beside it is damp: read half a
// metre out from the wall, broken up by the wall's own light and dark.
function mossy(m) {
  if (m.userData.mossy) return;
  m.userData.mossy = true;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    Object.assign(sh.uniforms, ecoUniforms);
    sh.vertexShader = 'varying vec3 vEcoP, vEcoN;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vEcoP = (modelMatrix * vec4(transformed, 1.0)).xyz; vEcoN = mat3(modelMatrix) * objectNormal;`);
    sh.fragmentShader = `varying vec3 vEcoP, vEcoN; uniform float uEcoY;\n${ECO_READ}` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float up = vEcoP.y - uEcoY;
        if (up < 2.4) {
          vec3 en = normalize(vEcoN); vec4 e = 1.35 * ecoAt(vEcoP.xz + en.xz * 0.35);
          float l = dot(diffuseColor.rgb, vec3(0.333)), a = vEcoP.x + vEcoP.z;
          float wob = 0.5 + 0.28 * sin(a * 1.9 + 1.4 * sin(a * 0.7)) + 0.22 * sin(a * 5.3 + 2.0 * sin(a * 2.1));
          vec3 q = floor(vEcoP * 34.0); float speck = fract(sin(dot(q, vec3(12.99, 78.23, 37.72))) * 43758.5) - 0.5;   // (cushions, not paint)
          speck *= 1.0 - smoothstep(4.0, 16.0, length(vViewPosition));
          float wet = e.b * (1.0 - smoothstep(0.3, 1.5 + wob, up));
          float moss = e.b * smoothstep(0.38, 0.62, 1.15 - up / (0.5 + 0.9 * wob) - l * 0.5 + 0.25 * sin(vEcoP.y * 23.0 + a * 11.0) * wob + 0.5 * speck);
          diffuseColor.rgb *= 1.0 - 0.3 * wet;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.145, 0.16, 0.07) * (0.7 + 1.6 * l) * (1.0 + 0.5 * speck), clamp(moss, 0.0, 1.0) * 0.7);
        } }`);
  };
  m.customProgramCacheKey = () => (key?.() ?? '') + '|moss';
  m.needsUpdate = true;
}
