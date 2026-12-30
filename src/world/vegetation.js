// Trees (instanced, trunks block bullets and the player) and wind-swayed grass,
// including tall-grass patches that will hide a crouched or prone player.
import * as THREE from 'three';
import { foliageTexture } from './foliage-mips.js';
import { ecoOn, ecoUniforms, ECO_READ } from './ecotope-map.js';
import { heightAt, normalAt, COMPOUND, START_HILL, roadCenterZ, inPlayArea, MAP_HALF_X, MAP_HALF_Z, PLAY_HALF_X, PLAY_HALF_Z, keepClear, activeMap, activeBiome, waterSurfaceAt, roadList, waterBodies } from './terrain.js';
import { makeKit, landHelpers } from './planting.js';
import { recipeFor } from './biomes.js';
import { areaKm2 } from './biomes.js';
import { fbm, makeRng, valueNoise, smoothstep } from './noise.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { textures } from './textures.js';
import { treeParts } from './props.js';
import { addTreeWind, treeHeight } from './tree-wind.js';
import { bakeImpostor, impostorMaterial, impostorQuad, impostorUniforms } from './impostor.js';

export const windUniforms = { uTime: { value: 0 }, uWind: { value: new THREE.Vector2(2, 0) } };

// A map can thin the grass (a forest floor is mostly needles): 0…1, read when the grass is built.
let grassDensity = null;

// A smooth, lumpy blob of leaves: a subdivided sphere pushed in and out by noise,
// shaded darker underneath and lighter on top (vertex colours).
// Detail 1–2 is plenty: the leaf cards cover the core (detail 3 cost ~2.8M triangles).
function blob(radius, sx, sy, sz, seed, bump = 0.22, detail = 1) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(radius, detail).deleteAttribute('normal').deleteAttribute('uv'));
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = valueNoise(v.x * 1.3 + seed, v.z * 1.3 + v.y * 0.7 - seed) * 0.7 + valueNoise(v.x * 3.1, v.y * 3.1 + v.z) * 0.3;
    v.multiplyScalar(1 + (n - 0.5) * 2 * bump);
    p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz);
  }
  return g;
}

// Shade a geometry from `base` at the bottom to `top` at the top (vertex colours).
function heightShade(g, base, top) {
  const p = g.attributes.position, cols = new Float32Array(p.count * 3);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox, c = new THREE.Color(), lo = new THREE.Color(base), hi = new THREE.Color(top);
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) - min.y) / Math.max(1e-3, max.y - min.y);
    c.copy(lo).lerp(hi, Math.pow(t, 0.8));
    cols.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

// A crown: a dark solid core, covered with alpha-cut leaf cards scattered over its
// surface and facing outward, so the silhouette is ragged and leafy, not a blob.
function canopy(parts, base, top, { cards = 70, cardSize = 1.1, seed = 1 } = {}) {
  const core = mergeGeometries(parts.map(([geo, x, y, z]) => geo.translate(x, y, z)));
  core.computeVertexNormals();
  heightShade(core, new THREE.Color(base).multiplyScalar(0.5), new THREE.Color(top).multiplyScalar(0.55));

  const rng = makeRng(seed * 977);
  const pos = core.attributes.position, nrm = core.attributes.normal;
  const Z = new THREE.Vector3(0, 0, 1), v = new THREE.Vector3(), n = new THREE.Vector3();
  const quads = [];
  for (let i = 0; i < cards; i++) {
    const k = Math.floor(rng() * pos.count);
    v.fromBufferAttribute(pos, k);
    n.fromBufferAttribute(nrm, k).normalize();
    const quad = new THREE.PlaneGeometry(cardSize * (0.7 + rng() * 0.6), cardSize * (0.7 + rng() * 0.6));
    const face = new THREE.Quaternion().setFromUnitVectors(Z, n);
    const twist = new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.5) * 0.9, (rng() - 0.5) * 0.9, rng() * Math.PI * 2));
    quad.applyQuaternion(face.multiply(twist));
    quad.translate(v.x + n.x * 0.1, v.y + n.y * 0.1, v.z + n.z * 0.1);
    quads.push(quad);
  }
  const leaves = heightShade(mergeGeometries(quads), base, top);
  // Light the cards like a volume (normals point out from the crown centre), not like paper.
  const c = new THREE.Vector3();
  leaves.boundingBox.getCenter(c);
  const ln = leaves.attributes.normal, lp = leaves.attributes.position;
  for (let i = 0; i < ln.count; i++) {
    v.fromBufferAttribute(lp, i).sub(c).normalize();
    v.y = v.y * 0.6 + 0.5;
    v.normalize();
    ln.setXYZ(i, v.x, v.y, v.z);
  }
  return { core, leaves };
}

// Leaf-cluster texture with alpha: many small leaves on a transparent card.
function leafTex(seed, { leaves = 70, len = 26, wid = 9 } = {}) {
  const rng = makeRng(seed);
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  for (let i = 0; i < leaves; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 100;
    const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
    const v = 150 + rng() * 105;
    g.save();
    g.translate(x, y);
    g.rotate(rng() * Math.PI * 2);
    g.fillStyle = `rgb(${v * 0.92},${v},${v * 0.8})`;
    g.beginPath();
    g.ellipse(0, 0, len * (0.7 + rng() * 0.5) / 2, wid * (0.7 + rng() * 0.5) / 2, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  const t = foliageTexture(cv);
  t.anisotropy = 4;
  return t;
}

// wanted: the kinds this map plants (the larch and the birch are only drawn up for a map that has them).
function makeTreeTypes(wanted = new Set()) {
  const T = textures();
  const bark = T.wood.map.clone();
  bark.repeat.set(1, 2);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a7258, map: bark, roughness: 1 });
  const coreMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.25 });
  // Matte leaves: no sky reflection at grazing angles (it showed as blue fringes).
  const leafMat = (tex) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.25, map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
  const broad = leafTex(1), needle = leafTex(2, { leaves: 160, len: 18, wid: 4 }), olive = leafTex(3, { leaves: 90, len: 22, wid: 6 });
  const cypressCone = mergeVertices(new THREE.ConeGeometry(1.1, 8.5, 12, 6).deleteAttribute('normal').deleteAttribute('uv'));
  {
    const p = cypressCone.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const r = Math.hypot(v.x, v.z), k = 1 + (valueNoise(v.y * 1.4, Math.atan2(v.z, v.x) * 2) - 0.5) * 0.35;
      // Rounder silhouette: bulge the lower-middle like a real cypress.
      const bulge = 1 + 0.25 * Math.sin(Math.min(1, (v.y + 4.25) / 8.5) * Math.PI);
      if (r > 1e-4) p.setXYZ(i, v.x * k * bulge, v.y, v.z * k * bulge);
    }
  }
  // A mountain fir: tiers of drooping cones up a tall bare trunk.
  // (Its lowest branches stay above a third-person camera.)
  const firTiers = [[2.5, 3.0, 6.0], [2.25, 2.8, 7.7], [1.9, 2.6, 9.3], [1.55, 2.5, 10.9], [1.15, 2.3, 12.4], [0.75, 2.3, 13.9], [0.4, 1.8, 15.3]].map(([r, h, y], i) => {
    const g = mergeVertices(new THREE.ConeGeometry(r, h, 11, 3, true).deleteAttribute('normal').deleteAttribute('uv'));
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k);
      const rr = Math.hypot(v.x, v.z), n = 1 + (valueNoise(v.y * 1.7 + i * 3, Math.atan2(v.z, v.x) * 2.3) - 0.5) * 0.4;
      if (rr > 1e-4) p.setXYZ(k, v.x * n, v.y - rr * 0.18, v.z * n);      // the branch tips droop
    }
    return [g, 0, y, 0];
  });
  const extra = [];
  if (wanted.has('larch')) extra.push({ // European larch (alpine): tall and airy, pale needles (trees.py; the fir's shape, lighter, if it isn't loaded)
    name: 'larch', count: 0, blender: 'treeLarch', shade: { trunk: 0.4, crown: [0.62, 0.68, 0.42], far: [0.62, 0.68, 0.42] }, noAO: true,
    trunk: new THREE.CylinderGeometry(0.12, 0.3, 15, 8).translate(0, 7.5, 0), trunkR: 0.3,
    crown: canopy(firTiers.map(([g, x, y, z]) => [g.clone().scale(0.8, 1, 0.8), x, y, z]), 0x55692f, 0xa9b867, { cards: 150, cardSize: 1.9, seed: 6 }),
    coreMat, leafMat: leafMat(needle), trunkMat, scale: [0.75, 1.25],
  });
  if (wanted.has('birch')) extra.push({ // silver birch (heath, field edges): slender, a light hanging crown (trees.py; drawn if it isn't loaded)
    name: 'birch', count: 0, blender: 'treeBirch', shade: { trunk: 0.8, crown: 0.7, far: 0.7 }, noAO: true,
    trunk: new THREE.CylinderGeometry(0.1, 0.2, 7, 8).translate(0, 3.5, 0), trunkR: 0.2,
    crown: canopy([
      [blob(1.9, 1.0, 1.25, 1.0, 11, 0.25), 0, 7.6, 0],
      [blob(1.3, 1.0, 1.1, 1.0, 12), 0.9, 6.2, 0.5],
    ], 0x4a6a2c, 0x9dbb5e, { cards: 150, cardSize: 1.5, seed: 7 }),
    coreMat, leafMat: leafMat(broad), trunkMat, scale: [0.8, 1.25],
  });
  return [
    ...extra,
    { // silver fir (the mountain forests; only on maps that ask for it)
      name: 'fir', count: 0, blender: 'treeFir', shade: { trunk: 0.55, crown: [0.31, 0.38, 0.36] },   // (ez-tree, photo textures: tools/eztree)
      trunk: new THREE.CylinderGeometry(0.14, 0.34, 16, 8).translate(0, 8, 0), trunkR: 0.34,
      crown: canopy(firTiers, 0x2f4a2b, 0x7a9763, { cards: 220, cardSize: 2.1, seed: 4 }),
      coreMat, leafMat: leafMat(needle), trunkMat, scale: [0.75, 1.3],
    },
    { // beech: a tall grey trunk and a broad crown
      name: 'beech', count: 0, blender: 'treeBeech', shade: { trunk: 0.8, crown: [0.4, 0.46, 0.34] },   // (ez-tree, as the fir)
      trunk: new THREE.CylinderGeometry(0.2, 0.32, 8, 9).translate(0, 4, 0), trunkR: 0.32,
      crown: canopy([
        [blob(2.6, 1.2, 0.9, 1.2, 8, 0.25), 0, 9.0, 0],
        [blob(1.8, 1.1, 0.9, 1.1, 9), 1.6, 8.0, 0.9],
        [blob(1.8, 1.1, 0.9, 1.1, 10), -1.5, 8.2, -1.1],
      ], 0x34512a, 0x84a55c, { cards: 200, cardSize: 1.8, seed: 5 }),
      coreMat, leafMat: leafMat(broad), trunkMat, scale: [0.85, 1.25],
    },
    { // Italian cypress (grown in Blender, trees.py; the drawn one if it isn't loaded)
      name: 'cypress', count: 380, blender: 'treeCypress', shade: { trunk: 0.5, crown: [0.6, 0.62, 0.46], far: [0.6, 0.62, 0.46] }, noAO: true,
      trunk: new THREE.CylinderGeometry(0.16, 0.22, 2, 10).translate(0, 1, 0), trunkR: 0.25,
      crown: canopy([[cypressCone, 0, 5.6, 0]], 0x2a4421, 0x5c7f48, { cards: 260, cardSize: 1.25, seed: 1 }),
      coreMat, leafMat: leafMat(needle), trunkMat, scale: [0.75, 1.15],   // (11.4 m at 1)
    },
    { // umbrella (stone) pine: a wide flat crown of overlapping clumps (grown in Blender, or drawn)
      name: 'pine', count: 160, blender: 'treePine', shade: { trunk: 0.5, crown: [0.38, 0.42, 0.26], far: [0.38, 0.42, 0.26] }, noAO: true,
      trunk: new THREE.CylinderGeometry(0.2, 0.32, 7, 10).translate(0, 3.5, 0), trunkR: 0.32,
      crown: canopy([
        [blob(2.4, 1.3, 0.45, 1.3, 1, 0.22, 2), 0, 7.6, 0],
        [blob(1.6, 1.2, 0.5, 1.2, 2), 1.9, 7.2, 0.8],
        [blob(1.6, 1.2, 0.5, 1.2, 3), -1.7, 7.3, -1.0],
        [blob(1.4, 1.2, 0.5, 1.2, 4), 0.3, 7.1, -2.1],
      ], 0x2c4220, 0x6f9050, { cards: 160, cardSize: 1.8, seed: 2 }),
      coreMat, leafMat: leafMat(broad), trunkMat, scale: [0.65, 0.95],   // (13 m at 1: 8.5–12 m, the old 7–11 m a little grown)
    },
    { // olive: silvery, clumpy and low
      name: 'olive', count: 520, blender: 'treeOlive', shade: { trunk: 0.45, crown: 0.75, far: 0.75 },
      trunk: new THREE.CylinderGeometry(0.18, 0.28, 1.8, 10).translate(0, 0.9, 0), trunkR: 0.3,
      crown: canopy([
        [blob(1.3, 1.2, 0.85, 1.2, 5, 0.3), 0, 2.6, 0],
        [blob(0.95, 1.1, 0.8, 1.1, 6, 0.3), 0.9, 2.3, 0.4],
        [blob(0.9, 1.1, 0.8, 1.1, 7, 0.3), -0.8, 2.4, -0.5],
      ], 0x56653b, 0xa9b78a, { cards: 90, cardSize: 1.15, seed: 3 }),
      coreMat, leafMat: leafMat(olive), trunkMat, scale: [0.8, 1.25],
    },
  ];
}

const CHUNK = 125;
const CELL = CHUNK / 4;  // m: the trees near the viewer are drawn whole by cells this size (finer than the chunks)
const HIDDEN = new THREE.MeshBasicMaterial({ visible: false });
// m at the usual view (a scope: times its zoom, so it goes by how big the trees are on screen):
// nearer cells draw a built tree whole, the rest its impostor (impostor.js).
const LOD_NEAR = 55;
const baked = new Map();   // a built tree's kind → its impostor material (baked once per load)

const _tilt = new THREE.Quaternion(), _ax = new THREE.Vector3();
// Run a recipe and keep what can stand: { kind → [{ x, y, z, s, lean }] }.
function plantRecipe(recipe, rng) {
  const HX = MAP_HALF_X - 10, HZ = MAP_HALF_Z - 10, map = activeMap();
  // The woods keep off the target area and the line from the start to it (the long look in).
  const F = COMPOUND, S = START_HILL, lx = F.x - S.x, lz = F.z - S.z, L2 = lx * lx + lz * lz || 1;
  const open = (x, z) => {
    const t = Math.max(0, Math.min(1, ((x - S.x) * lx + (z - S.z) * lz) / L2)), dl = Math.hypot(x - S.x - lx * t, z - S.z - lz * t);
    return Math.min(smoothstep(F.r + 50, F.r + 140, Math.hypot(x - F.x, z - F.z)), smoothstep(16, 38, dl));
  };
  const kit = makeKit({ rng, HX, HZ, open });
  const ctx = { rng, at: biomeAt, map, roads: roadList(), hedges: map.hedges ?? [], waters: waterBodies(), sea: map.waterLevel ?? null,
    height: heightAt, ...landHelpers(heightAt), start: START_HILL, focus: COMPOUND, HX, HZ, o: activeBiome()?.o ?? {} };
  map.planting?.(kit, ctx);            // the map's own first (an avenue to its villa, the trees by its houses)
  recipe(kit, ctx);
  const wet = map.waters?.length ? waterSurfaceAt : null, sea = map.waterLevel;
  // Nothing on the guards' beats (map.routes: metres from the focus, each a loop).
  const beats = [];
  for (const R of Object.values(map.routes ?? {})) for (let i = 0; i < R.length; i++) {
    const a = R[i], b = R[(i + 1) % R.length];
    beats.push([COMPOUND.x + a[0], COMPOUND.z + a[1], COMPOUND.x + b[0], COMPOUND.z + b[1]]);
  }
  const onBeat = (x, z) => beats.some(([ax, az, bx, bz]) => {
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < 1.6;
  });
  const C = 6, taken = new Map(), byKind = new Map();
  for (const t of kit.out) {
    if (Math.abs(t.x) > HX || Math.abs(t.z) > HZ) continue;
    if (keepClear(t.x, t.z, 1.5) || Math.hypot(t.x - START_HILL.x, t.z - START_HILL.z) < 14 || onBeat(t.x, t.z)) continue;
    const y = heightAt(t.x, t.z);
    if (sea != null && y < sea + 0.6) continue;
    if (wet) { const w = wet(t.x, t.z); if (w != null && y < w + 0.3) continue; }
    const sp = t.sp ?? 3, cx = Math.floor(t.x / C), cz = Math.floor(t.z / C), k = Math.ceil(sp / C);
    let close = false;
    for (let i = -k; i <= k && !close; i++) for (let j = -k; j <= k && !close; j++) {
      for (const o of taken.get(`${cx + i},${cz + j}`) ?? []) if ((o.x - t.x) ** 2 + (o.z - t.z) ** 2 < sp * sp) { close = true; break; }
    }
    if (close) continue;
    const key = `${cx},${cz}`;
    if (!taken.has(key)) taken.set(key, []);
    taken.get(key).push(t);
    t.y = y;
    if (!byKind.has(t.name)) byKind.set(t.name, []);
    byKind.get(t.name).push(t);
  }
  return byKind;
}

export function buildTrees(scene, renderer) {
  const rng = makeRng(1944);
  const trees = [];      // {x, z, r} for player collision
  const trunks = [];     // instanced meshes for bullet raycasts
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  // A map can ask for its own forest: { counts: { fir: 3000, ... }, density(x, z, name): 0…1, spacing };
  // failing that its biome plants one (biomes.js: counts per km², where each kind grows from the
  // height, the slope and the water). A map with neither gets the Tuscan groves, below.
  const forest = activeMap().forest ?? biomeForest();
  const wet = activeMap().waters?.length ? waterSurfaceAt : null;   // (no trees standing in a pond)
  const chunks = new Map();
  const spacing = forest?.spacing ?? 3, cell = (x, z) => `${Math.floor(x / spacing)},${Math.floor(z / spacing)}`;
  const taken = new Map();          // grid of placed trees, for the spacing check
  const near = (x, z) => {
    const cx = Math.floor(x / spacing), cz = Math.floor(z / spacing);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const t = taken.get(`${cx + i},${cz + j}`);
      if (t && Math.abs(t.x - x) < spacing && Math.abs(t.z - z) < spacing) return true;
    }
    return false;
  };
  // A recipe (planting.js): woods, rows, orchards and clumps, planted in the order the recipe gives
  // them, each kept only if it's clear of the roads, the clearings, the water and its neighbours.
  const recipe = recipeFor(activeMap())?.plant ?? null;
  const planted = recipe ? plantRecipe(recipe, rng) : null;
  const wantKinds = planted ? new Set(planted.keys()) : new Set(Object.keys(forest?.counts ?? {}));
  for (const type of makeTreeTypes(wantKinds)) {
    if (planted) type.count = planted.get(type.name)?.length ?? 0;
    else if (forest) type.count = forest.counts[type.name] ?? 0;
    if (!type.count) continue;
    const placed = [];
    if (planted) for (const t of planted.get(type.name)) {
      const sc = type.scale[0] + t.s * (type.scale[1] - type.scale[0]);
      q.setFromAxisAngle(up, rng() * Math.PI * 2);
      if (t.lean) { const a = Math.hypot(t.lean[0], t.lean[1]); if (a > 1e-4) q.premultiply(_tilt.setFromAxisAngle(_ax.set(t.lean[1] / a, 0, -t.lean[0] / a), a)); }
      placed.push({ x: t.x, z: t.z, m: m.compose(p.set(t.x, t.y - 0.1, t.z), q, s.set(sc, sc, sc)).clone() });
      trees.push({ x: t.x, z: t.z, r: type.trunkR * sc });
    }
    let tries = planted ? Infinity : 0;
    while (placed.length < type.count && tries++ < type.count * 60) {
      const x = (rng() * 2 - 1) * (MAP_HALF_X - 10), z = (rng() * 2 - 1) * (MAP_HALF_Z - 10);
      // Groves: density follows noise; olives cluster, cypresses line up along the road.
      const grove = fbm(x * 0.012 + type.name.length * 5, z * 0.012, 3);
      if (forest) { if (rng() > forest.density(x, z, type.name)) continue; }
      else if (type.name === 'cypress') {
        const nearRoad = x < COMPOUND.x - 30 && Math.abs(Math.abs(z - roadCenterZ(x)) - 7) < 1.5;
        if (!(nearRoad && rng() < 0.5) && grove < 0.62) continue;
      } else if (grove < (type.name === 'olive' ? 0.58 : 0.64)) continue;
      if (keepClear(x, z, 4)) continue;
      if (Math.hypot(x - START_HILL.x, z - START_HILL.z) < 14) continue;
      if (near(x, z)) continue;
      const y = heightAt(x, z);
      if (wet) { const w = wet(x, z); if (w != null && y < w + 0.3) continue; }
      const sc = type.scale[0] + rng() * (type.scale[1] - type.scale[0]);
      q.setFromAxisAngle(up, rng() * Math.PI * 2);
      placed.push({ x, z, m: m.compose(p.set(x, y - 0.1, z), q, s.set(sc, sc, sc)).clone() });
      trees.push({ x, z, r: type.trunkR * sc });
      taken.set(cell(x, z), trees.at(-1));
    }
    // One set of instanced meshes per map chunk, so the ones out of view (or lost in the mist)
    // aren't drawn, and a ray only tests the trees in the chunks it passes.
    const byChunk = new Map();
    for (const t of placed) {
      const k = `${Math.floor(t.x / CHUNK)},${Math.floor(t.z / CHUNK)}`;
      if (!byChunk.has(k)) byChunk.set(k, []);
      byChunk.get(k).push(t);
    }
    // A tree built in Blender or grown with ez-tree: the whole tree near by, by cells, and its
    // impostor beyond (see cullTreeChunks), baked from it here.
    const built = type.blender && treeParts(type.blender, { ...type.shade, ...activeMap().look?.trees?.[type.name] });
    // How tall this kind of tree is in its own units: the wind bends it by the share of that (tree-wind.js).
    const tall = built ? treeHeight(built.trunk.geometry, built.crown.geometry) : treeHeight(type.trunk, type.crown.core, type.crown.leaves);
    const imp = built && renderer ? (baked.get(type.blender) ?? baked.set(type.blender, impostorMaterial(bakeImpostor(renderer, { trunk: built.trunk, crown: built.crown }))).get(type.blender)) : null;
    const instanced = (geo, mat, list, parent = scene) => {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((t, j) => im.setMatrixAt(j, t.m));
      im.castShadow = im.receiveShadow = true;
      im.computeBoundingSphere();
      parent.add(im);
      return im;
    };
    for (const [k, list] of byChunk) {
      // A built tree draws itself (below); its trunk stays, undrawn, for bullets.
      const parts = built ? [[type.trunk, HIDDEN]]
        : [[type.trunk, type.trunkMat], [type.crown.core, type.coreMat], [type.crown.leaves, type.leafMat]];
      const meshes = parts.map(([g, m]) => instanced(g, m, list));
      trunks.push(meshes[0]);
      if (!built) { addTreeWind(meshes[0], tall, false); addTreeWind(meshes[1], tall, false); addTreeWind(meshes[2], tall, true); }   // (trunk and core sway, the cards flutter too)
      const [cx, cz] = k.split(',').map(Number);
      // (a chunk's whole trees hang under one group, hidden as one where none of its cells is near:
      // every render walks the scene, and two thousand hidden meshes in it cost half a millisecond)
      if (!chunks.has(k)) { const group = new THREE.Group(); scene.add(group); chunks.set(k, { x: (cx + 0.5) * CHUNK, z: (cz + 0.5) * CHUNK, meshes: [], far: [], cells: new Map(), group }); }
      const c = chunks.get(k);
      c.meshes.push(...meshes);
      if (!built) continue;
      // The whole trees, by cell: what cullTreeChunks shows near the viewer.
      const byCell = new Map();
      for (const t of list) {
        const ck = `${Math.floor(t.x / CELL)},${Math.floor(t.z / CELL)}`;
        if (!byCell.has(ck)) byCell.set(ck, []);
        byCell.get(ck).push(t);
      }
      for (const [ck, cl] of byCell) {
        const [i, j] = ck.split(',').map(Number);
        if (!c.cells.has(ck)) c.cells.set(ck, { x: (i + 0.5) * CELL, z: (j + 0.5) * CELL, meshes: [] });
        const crown = instanced(built.crown.geometry, built.crown.material, cl, c.group), trunk = instanced(built.trunk.geometry, built.trunk.material, cl, c.group);
        // noAO: kept out of the AO's normal pass (post.js), which draws every mesh with one material
        // that knows nothing of alpha: each card counted as a solid quad, and the big cards of
        // a crown seen against the sky left dark rectangles round its edges.
        crown.userData.noAO = true;
        // (their shadows come from the impostors, which cast for every tree: below)
        if (imp) crown.castShadow = trunk.castShadow = false;
        addTreeWind(trunk, tall, false); addTreeWind(crown, tall, true);   // (in the wind: tree-wind.js)
        c.cells.get(ck).meshes.push(trunk, crown);
      }
      // The impostors of the chunk: each knows its cell (to hide where the whole tree is drawn).
      if (imp) {
        const im = new THREE.InstancedMesh(impostorQuad, imp.material, list.length);
        const cells = new Float32Array(list.length * 2);
        list.forEach((t, j) => { im.setMatrixAt(j, t.m); cells[j * 2] = (Math.floor(t.x / CELL) + 0.5) * CELL; cells[j * 2 + 1] = (Math.floor(t.z / CELL) + 0.5) * CELL; });
        im.geometry = impostorQuad.clone();
        im.geometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
        im.customDepthMaterial = imp.depth;
        im.castShadow = im.receiveShadow = true;
        im.userData.noAO = true;
        im.boundingSphere = new THREE.Sphere(new THREE.Vector3(c.x, list[0].m.elements[13], c.z), CHUNK * 0.75 + 30);
        scene.add(im);
        c.far.push(im);
      }
    }
  }
  for (const c of chunks.values()) c.cells = [...c.cells.values()];
  return { trees, trunks, chunks: [...chunks.values()] };
}

// A biome's trees as a `forest`: its counts for this map's size, and where each kind grows.
const _at = { x: 0, z: 0, y: 0, up: 1, slope: 0, water: null, sea: null, o: null }, _n = new THREE.Vector3();
export function biomeAt(x, z, B = activeBiome()) {
  _at.x = x; _at.z = z; _at.y = heightAt(x, z); _at.up = normalAt(x, z, _n).y; _at.slope = 1 - _at.up;
  _at.water = waterSurfaceAt(x, z); _at.sea = activeMap().waterLevel ?? null; _at.o = B?.o ?? null;
  return _at;
}
function biomeForest() {
  const B = activeBiome();
  if (!B?.trees) return null;
  const k = areaKm2(activeMap());
  return {
    // (a map can thin or thicken its biome's woods: biome: { kind, density: 0.3 })
    counts: Object.fromEntries(Object.entries(B.trees.counts).map(([name, n]) => [name, Math.round(n * k * (B.o.density ?? 1))])),
    spacing: B.trees.spacing, density: (x, z, name) => B.trees.density(name, biomeAt(x, z, B)),
  };
}

// Hide the tree chunks beyond `far` metres of the viewer (a misty map can't see them anyway), and
// pick the detail by cell: the whole trees within `near` m (more through a scope: `zoom`, so by how
// big they are on screen), their impostors beyond (each impostor hides itself, in its shader, where
// its cell is drawn whole: the same test, on the same numbers).
export function cullTreeChunks(chunks, viewer, far = Infinity, zoom = 1) {
  const r = far + CHUNK * 0.71, near = LOD_NEAR * zoom;
  impostorUniforms.uViewer.value.set(viewer.x, viewer.z);
  impostorUniforms.uNear.value = near; impostorUniforms.uCell.value = CELL;
  for (const c of chunks) {
    const v = (c.x - viewer.x) ** 2 + (c.z - viewer.z) ** 2 < r * r;
    for (const m of c.meshes) m.visible = v;
    for (const m of c.far) m.visible = v;
    let any = false;
    for (const cell of c.cells) {
      const dx = Math.max(0, Math.abs(cell.x - viewer.x) - CELL / 2), dz = Math.max(0, Math.abs(cell.z - viewer.z) - CELL / 2);
      const close = v && dx * dx + dz * dz < near * near;
      any ||= close;
      for (const m of cell.meshes) m.visible = close;
    }
    c.group.visible = any;
  }
}


export function tuftGeometry(rng, blades, height) {
  const look = activeMap().winter ? null : activeMap().look?.grass;
  if (look) return dryTuft(rng, blades, height, look);
  const positions = [], colors = [];
  const winter = activeMap().winter;   // (dead straw, frosted, poking through the snow)
  const own = activeBiome()?.grassColor;   // (a biome's own green: paler on the dunes, browner on the heath)
  const base = new THREE.Color(winter ? 0x6a604c : own?.base ?? 0x3f5a22), tip = new THREE.Color(winter ? 0xd2c8a8 : own?.tip ?? 0xa9b25c);
  for (let i = 0; i < blades; i++) {
    const a = rng() * Math.PI * 2, r = rng() * 0.18;
    const bx = Math.cos(a) * r, bz = Math.sin(a) * r;
    const w = 0.035 + rng() * 0.03, h = height * (0.6 + rng() * 0.5);
    const lean = 0.15 + rng() * 0.2;
    const px = Math.cos(a + Math.PI / 2) * w, pz = Math.sin(a + Math.PI / 2) * w;
    positions.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, bx + Math.cos(a) * lean, h, bz + Math.sin(a) * lean);
    const t = tip.clone().lerp(base, rng() * 0.3);
    colors.push(base.r, base.g, base.b, base.r, base.g, base.b, t.r, t.g, t.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  // Grass lit from above reads better than with per-blade normals.
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}

// A tuft of dry grass (a map's `look.grass`): thin blades that arch over, from green at the foot to
// straw, a few broken; twice as many as the plain tuft's. `lit`: how far the blades lean to the sun
// for their light (a low sun shines on standing grass, not on the ground's upward face).
function dryTuft(rng, blades, height, look) {
  const pos = [], col = [], nor = [], base = new THREE.Color(look.base), tip = new THREE.Color(look.tip), dead = new THREE.Color(look.dead ?? look.tip), a1 = new THREE.Color(), a2 = new THREE.Color();
  const L = activeMap().light ?? {}, az = THREE.MathUtils.degToRad(L.azimuth ?? 215), lit = new THREE.Vector3(Math.sin(az), 0.75, Math.cos(az)).normalize();
  for (let i = 0; i < blades * 2; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 0.2, w = 0.007 + rng() * 0.009, h = height * (0.45 + rng() * 0.75), lean = 0.08 + rng() * 0.26;
    const bx = Math.cos(a) * r, bz = Math.sin(a) * r, d = a + (rng() - 0.5) * 2, cx = Math.cos(d), cz = Math.sin(d), t = rng() * Math.PI, px = Math.cos(t) * w, pz = Math.sin(t) * w;
    const mx = bx + cx * lean * 0.35, mz = bz + cz * lean * 0.35, mh = h * 0.6;
    a2.copy(tip).lerp(dead, rng()); a1.copy(base).lerp(a2, 0.55);
    const V = [[bx - px, 0, bz - pz, base], [bx + px, 0, bz + pz, base], [mx + px * 0.8, mh, mz + pz * 0.8, a1], [mx - px * 0.8, mh, mz - pz * 0.8, a1], [bx + cx * lean, h, bz + cz * lean, a2]];
    for (const k of [0, 1, 2, 0, 2, 3, 3, 2, 4]) { const v = V[k]; pos.push(v[0], v[1], v[2]); const s = v[3] === base ? 0.55 : 1; col.push(v[3].r * s, v[3].g * s, v[3].b * s); nor.push(lit.x, lit.y, lit.z); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

// Dry grass isn't one colour: greener in the hollows' patches, greyer and paler in others, tuft by tuft.
const patchy = (at) => `
      #ifdef USE_COLOR
      { vec2 gp = ${at}; float g1 = sin(gp.x * 0.071 + 1.7 * sin(gp.y * 0.043)) * sin(gp.y * 0.083 + 1.3 * sin(gp.x * 0.037)), g2 = fract(sin(dot(floor(gp * 3.0), vec2(12.99, 78.23))) * 43758.5);
        vColor.rgb *= mix(vec3(1.0), g1 > 0.0 ? vec3(0.7, 0.86, 0.62) : vec3(1.12, 1.06, 1.12), abs(g1)) * (0.78 + 0.44 * g2); }
      #endif`;
// (a dry blade lets the sun through: the same light whichever face you see)
const litBothSides = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };

// With the sun nearly down, blades leaning to it (dryTuft) would shine sixteen times brighter than
// the ground they stand in (three times by day), on slopes turned from it too: grass glowing in the
// shade. So as the sun sinks a blade takes most of its light from the lie of its own ground (30 Dec 2026).
const lowSun = { uLowSun: { value: 0 } };
export function grassSun(zenith) { lowSun.uLowSun.value = 0.82 * THREE.MathUtils.smoothstep(zenith, 80, 87); }
const groundLit = (shader, decl, ground) => {
  shader.uniforms.uLowSun = lowSun.uLowSun;
  shader.vertexShader = `uniform float uLowSun;\n${decl}` + shader.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      { ${ground} objectNormal = normalize(mix(objectNormal, gN, uLowSun)); }`);
};

// The lie of the ground under each tuft of a mesh, for groundLit (its geometry shares the tuft's buffers).
export function tellGround(im) {
  const own = new THREE.BufferGeometry(), a = im.instanceMatrix.array, lie = new Float32Array(im.count * 2), n = new THREE.Vector3();
  for (const [k, v] of Object.entries(im.geometry.attributes)) own.setAttribute(k, v);
  for (let i = 0; i < im.count; i++) { normalAt(a[i * 16 + 12], a[i * 16 + 14], n); lie[i * 2] = n.x; lie[i * 2 + 1] = n.z; }
  own.setAttribute('aGround', new THREE.InstancedBufferAttribute(lie, 2));
  im.geometry = own;
}

export function grassMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    if (activeMap().look?.grass) { litBothSides(shader); groundLit(shader, 'attribute vec2 aGround;\n', 'vec3 gN = vec3(aGround.x, sqrt(max(0.0, 1.0 - dot(aGround, aGround))), aGround.y);'); }
    shader.uniforms.uTime = windUniforms.uTime;
    shader.uniforms.uWind = windUniforms.uWind;
    shader.vertexShader = 'uniform float uTime;\nuniform vec2 uWind;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec4 rootW = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float hN = clamp(position.y / 0.55, 0.0, 2.0);
      float phase = uTime * 2.4 + rootW.x * 0.23 + rootW.z * 0.19;
      float gust = 0.65 + 0.35 * sin(uTime * 0.6 + rootW.x * 0.02 + rootW.z * 0.015);
      vec2 bend = uWind * 0.045 * gust * (0.7 + 0.3 * sin(phase));
      transformed.xz += bend * hN * hN;` + (activeMap().look?.grass ? patchy('rootW.xz') : ''));
  };
  return mat;
}

// Grass is chunked on a grid so each chunk can be frustum-culled on its own.
export function buildGrass(scene) {
  grassDensity = activeMap().grassDensity ?? null;
  // (a biome thins its grass by where it is: none on scree or sand; the map's own setting wins)
  const B = activeBiome();
  if (!grassDensity && B?.grass) grassDensity = (x, z) => B.grass(biomeAt(x, z, B));
  const rng = makeRng(77);
  const shortGeo = tuftGeometry(rng, 9, 0.5);
  const tallGeo = tuftGeometry(rng, 12, 0.55);
  const mat = grassMaterial();
  const CH = 8, CELLX = (MAP_HALF_X * 2) / CH, CELLZ = (MAP_HALF_Z * 2) / CH;
  const cells = Array.from({ length: CH * CH }, () => ({ short: [], tall: [] }));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const cellOf = (x, z) => cells[Math.min(CH - 1, Math.floor((z + MAP_HALF_Z) / CELLZ)) * CH + Math.min(CH - 1, Math.floor((x + MAP_HALF_X) / CELLX))];

  // Short grass everywhere that isn't yard, road, lane or cliff.
  for (let i = 0; i < 70000; i++) {
    const x = (rng() * 2 - 1) * PLAY_HALF_X, z = (rng() * 2 - 1) * PLAY_HALF_Z;
    if (keepClear(x, z)) continue;
    if (normalAt(x, z, nrm).y < 0.85) continue;
    if (fbm(x * 0.02, z * 0.02, 2) < 0.38) continue;
    if (grassDensity && rng() > grassDensity(x, z)) continue;
    if (activeMap().winter && rng() < 0.8) continue;   // (most of it under the snow)
    const sc = 0.6 + rng() * 0.7;
    m.compose(p.set(x, heightAt(x, z) - 0.05, z), q.identity(), s.set(sc, sc, sc));
    cellOf(x, z).short.push(m.clone());
  }

  // Tall-grass patches: real cover for the stealth phase.
  const patches = [];
  const rngP = makeRng(4242);
  let attempts = 0;
  // (46 on the old square maps; a map with a `size` or a biome gets them by its area, 82 to the
  // square kilometre of playable ground as the old ones had, times the biome's `cover`: open
  // country with few trees needs more places to lie up)
  const kit = activeMap().size || B;
  const want = kit ? Math.round(82 * (4 * PLAY_HALF_X * PLAY_HALF_Z / 1e6) * (B?.cover ?? 1)) : 46;
  brush.clear();                                  // (the bushes that hide you are added by ground.js, after this)
  while (patches.length < want && attempts++ < (kit ? want * 45 : 2000)) {
    const x = (rngP() * 2 - 1) * (PLAY_HALF_X - 30), z = (rngP() * 2 - 1) * (PLAY_HALF_Z - 30);
    if (keepClear(x, z, 8) && Math.hypot(x - COMPOUND.x, z - COMPOUND.z) < 58) continue;
    if (keepClear(x, z, 4)) continue;
    if (normalAt(x, z, nrm).y < 0.88) continue;
    patches.push({ x, z, r: 6 + rngP() * 9 });
  }
  // Guaranteed cover on the way in, where the map asks for it.
  patches.push(...(activeMap().coverPatches ?? []), ...(activeMap().cover?.grass ?? []));   // (and the map's `cover.grass`: cover.js)
  for (const pt of patches) {
    const n = Math.floor(pt.r * pt.r * 3.2);
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * pt.r;
      const x = pt.x + Math.cos(a) * r, z = pt.z + Math.sin(a) * r;
      if (keepClear(x, z)) continue;
      const sc = 1.7 + rng() * 0.8;
      m.compose(p.set(x, heightAt(x, z) - 0.05, z), q.identity(), s.set(sc, sc * (1.0 + rng() * 0.3), sc));
      cellOf(x, z).tall.push(m.clone());
    }
  }

  let total = 0;
  for (const cell of cells) {
    for (const [list, geo] of [[cell.short, shortGeo], [cell.tall, tallGeo]]) {
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((mm, i) => im.setMatrixAt(i, mm));
      tellGround(im);
      im.receiveShadow = true;
      // (dry grass has blades thinner than a pixel from afar: the AO made black blots of its patches,
      // drawn even over the trees in front of them, 28 Dec 2026)
      if (!activeMap().winter && activeMap().look?.grass) im.userData.noAO = true;
      im.computeBoundingSphere();
      scene.add(im);
      total += list.length;
    }
  }
  return { patches, tuftCount: total };
}

export function inTallGrass(patches, x, z) {
  return patches.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < p.r * p.r) || inBrush(x, z);
}

// Brush that hides you as tall grass does: a biome's reeds, gorse, juniper, marram, the foot of a
// hedge (ground.js adds each plant as it sets it down). Thousands of them, so they are kept by 4 m
// cell and a question looks at the nine cells round it. Empty on a map without such growth.
const brush = new Map(), BR = 4;
export function addBrush(x, z, r) {
  const k = `${Math.floor(x / BR)},${Math.floor(z / BR)}`;
  if (!brush.has(k)) brush.set(k, []);
  brush.get(k).push(x, z, r);
}
export function inBrush(x, z) {
  if (!brush.size) return false;
  const cx = Math.floor(x / BR), cz = Math.floor(z / BR);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const l = brush.get(`${cx + i},${cz + j}`);
    if (l) for (let n = 0; n < l.length; n += 3) if ((l[n] - x) ** 2 + (l[n + 1] - z) ** 2 < l[n + 2] * l[n + 2]) return true;
  }
  return false;
}

// Dense grass close to the camera: one instanced field in an 80 m window that wraps
// around the player (each tuft keeps a fixed world spot while it is in the window, so
// nothing pops). The shader reads terrain height and a density mask from textures.
export function buildNearGrass(scene, patches) {
  const RES = 512, SIZE = 80, COUNT = 50000;
  const heights = new Uint16Array(RES * RES), mask = new Uint8Array(RES * RES * 4);
  const nrm = new THREE.Vector3();
  for (let j = 0; j < RES; j++) {
    for (let i = 0; i < RES; i++) {
      const x = (i + 0.5) / RES * MAP_HALF_X * 2 - MAP_HALF_X, z = (j + 0.5) / RES * MAP_HALF_Z * 2 - MAP_HALF_Z;
      const k = j * RES + i;
      heights[k] = THREE.DataUtils.toHalfFloat(heightAt(x, z));
      let d = 0.55 + 0.45 * fbm(x * 0.03, z * 0.03, 2);
      if (keepClear(x, z) || !inPlayArea(x, z)) d = 0;
      if (normalAt(x, z, nrm).y < 0.82) d = 0;
      if (inTallGrass(patches, x, z)) d *= 0.3; // the tall-grass patches already cover it
      if (grassDensity) d *= grassDensity(x, z);
      if (activeMap().winter) d *= 0.3;
      mask[k * 4] = d * 255;
      mask[k * 4 + 1] = nrm.x * 127 + 128; mask[k * 4 + 2] = nrm.z * 127 + 128;   // (the lie of the ground: groundLit)
      mask[k * 4 + 3] = 255;
    }
  }
  const heightTex = new THREE.DataTexture(heights, RES, RES, THREE.RedFormat, THREE.HalfFloatType);
  const maskTex = new THREE.DataTexture(mask, RES, RES, THREE.RGBAFormat);
  for (const t of [heightTex, maskTex]) {
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
  }

  const rng = makeRng(808);
  const geo = tuftGeometry(rng, 7, 0.45);
  const offsets = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) offsets.set([rng() * SIZE, rng() * SIZE, 0.55 + rng() * 0.8], i * 3);
  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));

  const uniforms = {
    uCenter: { value: new THREE.Vector2() }, uSize: { value: SIZE },
    uHeight: { value: heightTex }, uMask: { value: maskTex }, uHalf: { value: new THREE.Vector2(MAP_HALF_X, MAP_HALF_Z) },
  };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    if (activeMap().look?.grass) litBothSides(shader);
    Object.assign(shader.uniforms, uniforms, ecoOn(activeMap()) ? ecoUniforms : {}, { uTime: windUniforms.uTime, uWind: windUniforms.uWind });
    shader.vertexShader = `attribute vec3 aOffset;
      uniform vec2 uCenter; uniform float uSize; uniform vec2 uHalf; uniform float uTime; uniform vec2 uWind;
      uniform sampler2D uHeight; uniform sampler2D uMask;\n${ecoOn(activeMap()) ? ECO_READ : ''}` + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec2 rel = mod(aOffset.xy - uCenter + 0.5 * uSize, uSize) - 0.5 * uSize;
      vec2 wxz = uCenter + rel;
      vec2 tuv = (wxz + uHalf) / (2.0 * uHalf);
      float ground = texture2D(uHeight, tuv).r;
      float dens = texture2D(uMask, tuv).r;
      ${ecoOn(activeMap()) ? 'vec4 eco = ecoAt(wxz); dens = max(dens, smoothstep(0.25, 0.75, eco.r) * (1.0 - smoothstep(0.2, 0.45, eco.g))); float low = 1.0 - 0.38 * smoothstep(0.0, 0.3, eco.a) * (1.0 - 0.6 * smoothstep(0.6, 0.95, eco.r));   // (and on the site what ecotope.js grows there)' : ''}
      float hash = fract(sin(dot(aOffset.xy, vec2(12.9898, 78.233))) * 43758.5453);
      float edge = 1.0 - smoothstep(uSize * 0.32, uSize * 0.48, length(rel));
      float sc = aOffset.z * step(hash, dens) * edge${ecoOn(activeMap()) ? ' * low' : ''};
      float hN = clamp(position.y / 0.45, 0.0, 2.0);
      float phase = uTime * 2.4 + wxz.x * 0.23 + wxz.y * 0.19;
      float gust = 0.65 + 0.35 * sin(uTime * 0.6 + wxz.x * 0.02 + wxz.y * 0.015);
      vec2 bend = uWind * 0.045 * gust * (0.7 + 0.3 * sin(phase));
      transformed *= sc;
      transformed.xz += bend * hN * hN * sc;
      transformed += vec3(wxz.x, ground - 0.04, wxz.y);` + (activeMap().look?.grass ? patchy('wxz') : ''));
    if (activeMap().look?.grass) groundLit(shader, '', `vec2 gw = uCenter + mod(aOffset.xy - uCenter + 0.5 * uSize, uSize) - 0.5 * uSize;
        vec2 gt = texture2D(uMask, (gw + uHalf) / (2.0 * uHalf)).gb * (255.0 / 127.0) - 128.0 / 127.0;
        vec3 gN = vec3(gt.x, sqrt(max(0.0, 1.0 - dot(gt, gt))), gt.y);`);
  };
  const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.userData.noAO = true; // its positions only exist in this shader
  scene.add(mesh);
  return { mesh, update: (x, z) => uniforms.uCenter.value.set(x, z) };
}
