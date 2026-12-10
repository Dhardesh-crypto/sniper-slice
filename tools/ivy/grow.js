// Ivy over the walls in walls.json (house-local metres), grown with tree.js (github.com/Casmo/tree.js,
// MIT, v1.0.0) and frozen. Run by grow.mjs in a headless browser; never shipped. The game gets only
// the geometry; the leaf card is ours (leaf.py).
import * as THREE from 'three';
import { createPlant, bakePlant, loadStyle } from '@casmo/tree.js';
import { commonIvy } from '@casmo/tree.js/species';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) ? merge(a[k] ?? {}, b[k]) : b[k]; return o; };
window.grow = async ({ positions, origin, plants, species, strands = {}, season = 0.45 }) => {
  const g = new THREE.BufferGeometry(), P = new Float32Array(positions);
  for (let i = 0; i < P.length; i += 3) { P[i] -= origin[0]; P[i + 1] -= origin[1]; P[i + 2] -= origin[2]; }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.computeVertexNormals();
  const wall = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide })); wall.updateMatrixWorld(true);
  const style = await loadStyle('realistic');
  const parts = {}, log = [];
  for (const p of plants) {
    const def = style.apply(merge(merge(commonIvy, species), { climber: p.climber ?? {} }));
    Object.assign(def.climber, strands);          // (how round and how finely cut the stems are: after the style, which sets its own)
    wall.position.set(-p.at[0], -p.at[1], -p.at[2]); wall.updateMatrixWorld(true);   // (a climber roots at its own origin)
    const ivy = createPlant(def, { seed: p.seed, host: { objects: [wall] }, reach: p.reach });
    const baked = bakePlant(ivy, { growth: p.growth ?? 1, season }); baked.position.set(...p.at); baked.updateMatrixWorld(true);
    baked.traverse(o => {
      if (!o.isMesh) return;
      const q = o.geometry.clone().applyMatrix4(o.matrixWorld), k = o.userData.plantPart ?? o.name;
      (parts[k] ??= []).push(q.index ? q.toNonIndexed() : q);
      q.computeBoundingBox();
      log.push([p.seed, o.name, k, (q.index ? q.index.count : q.attributes.position.count) / 3, q.boundingBox.min.toArray().map(v => +v.toFixed(2)), q.boundingBox.max.toArray().map(v => +v.toFixed(2)), Object.keys(q.attributes)]);
    });
  }
  // One mesh a part: position, normal, uv, colour; plain floats.
  const out = {};
  for (const [k, list] of Object.entries(parts)) {
    const r = {};
    for (const [a, n] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) {
      r[a] = [];
      for (const q of list) { const t = q.attributes[a]; for (let i = 0; i < q.attributes.position.count; i++) for (let c = 0; c < n; c++) r[a].push(t ? +t.getComponent(i, c).toFixed(4) : 1); }
    }
    out[k] = r;
  }
  return { log, parts: out };
};
window.ready = true;
