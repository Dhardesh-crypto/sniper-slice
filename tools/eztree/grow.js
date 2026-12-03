// The silver fir and the beech of the game's woods, grown with ez-tree (github.com/dgreenheck/ez-tree,
// MIT; a dev dependency, never shipped) from its presets with our own numbers, scaled to the height of
// the Blender trees they replace (so the planting, the wind and the collision stay as they were).
// After the Scots pine of Log Cabin (its tools/eztree/, 3 Dec 2026).
//   window.exportAll()  each type as a GLB (base64): 'trunk' and 'crown', geometry only, UVs in glTF's
//                       way up; the textures and materials go on in Node (export.mjs)
//   window.stats()      triangles per part and height
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Tree, TreePreset } from '@dgreenheck/ez-tree';

// o: ez-tree options over the preset. old: the Blender tree it replaces (its height is kept).
export const TYPES = {
  // Silver fir: a straight grey trunk to the top, level tiers of branches all the way up from a
  // third of its height, longest at the foot of the crown, drooping a little at the tips; flat
  // sprays of needles along every branchlet. A narrow cone, not a pine's open crown.
  // (ez-tree's own units: the trunk's length 60 comes out at the old tree's 17 m, so a unit is ~0.29 m)
  // (one level of branches: the leaf cards are whole sprays with their own twig drawn on, so the
  // branchlets cost no geometry)
  fir: { old: 'tree_fir', base: 'Pine Large', o: { seed: 4, bark: { textureScale: { x: 1, y: 4 } },
    branch: { levels: 1, children: { 0: 100 }, angle: { 1: 94 }, start: { 1: 0.26 },
      length: { 0: 60, 1: 21 }, radius: { 0: 1.1, 1: 0.2 }, taper: { 0: 0.9, 1: 0.8 },
      gnarliness: { 0: 0, 1: 0.1 }, sections: { 0: 10, 1: 3 }, segments: { 0: 7, 1: 3 },
      force: { strength: 0.004 } },
    leaves: { billboard: 'single', count: 16, angle: 58, start: 0.06, size: 4.2, sizeVariance: 0.25, alphaTest: 0.5 } },
    // A fir's outline: a cone from `base` (share of the height) to a point, `R` m wide at its foot;
    // the cards that stick out of it are drawn back toward their branch (ez-tree's are a round mass).
    cone: { base: 0.24, R: 4.0, pow: 1.35 },
    // A silver fir grows its branches in whorls, a tier a year, a gap between: the branches' places
    // up the trunk are drawn to `whorls` levels (ez-tree spreads them evenly), and its fronds lie
    // flat (`flat`: their height squeezed about where they grow, so the tiers show).
    whorls: 21, flat: 0.4 },
  // Beech: a smooth grey bole, a broad high dome of fanned branches, the leaves in layers.
  beech: { old: 'tree_beech', base: 'Oak Large', o: { seed: 7, bark: { textureScale: { x: 1, y: 3 } },
    branch: { levels: 2, children: { 0: 11, 1: 9 }, angle: { 1: 50, 2: 48 }, start: { 1: 0.42, 2: 0.25 },
      length: { 0: 34, 1: 23, 2: 12 }, radius: { 0: 1.5, 1: 0.55, 2: 0.6 }, taper: { 0: 0.7, 1: 0.6, 2: 0.7 },
      gnarliness: { 0: 0.02, 1: 0.12, 2: 0.18 }, twist: { 0: 0, 1: 0.2, 2: 0 },
      sections: { 0: 8, 1: 5, 2: 3 }, segments: { 0: 7, 1: 4, 2: 3 }, force: { strength: 0.012 } },
    leaves: { billboard: 'single', count: 11, angle: 45, start: 0.15, size: 6.0, sizeVariance: 0.3, alphaTest: 0.5 } } },
};

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function oldTree(name) {
  const gl = await loader.loadAsync(`/models/${name}.glb`), sc = gl.scene;
  sc.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (o.name === 'far') o.visible = false; if (o.material.map) { o.material.alphaTest = 0.5; o.material.side = THREE.DoubleSide; } } });
  const bb = new THREE.Box3().setFromObject(sc);
  return { scene: sc, H: bb.max.y - bb.min.y };
}

export function grow(name, H) {
  const T = TYPES[name], t = new Tree();
  t.options.copy(JSON.parse(JSON.stringify(TreePreset[T.base])));
  t.options.copy(T.o);
  if (T.whorls) {
    // (each first-level branch's place along the trunk, rng.random(1, start) in ez-tree, snapped
    // to the nearest whorl, a little jitter left so a tier isn't a ruled line; ez-tree makes its
    // random source in generate(), so its class is patched while this one grows)
    t.generate();
    const P = t.rng.constructor.prototype, raw = P.random, start = t.options.branch.start[1];
    P.random = function (max = 1, min = 0) {
      const v = raw.call(this, max, min);
      if (max !== 1.0 || min !== start) return v;
      const k = Math.round((v - start) / (1 - start) * (T.whorls - 1)) / (T.whorls - 1);
      return Math.min(0.995, start + k * (1 - start) + (raw.call(this) - 0.5) * 0.006);
    };
    try { t.generate(); } finally { P.random = raw; }
  } else t.generate();
  const trunk = t.branchesMesh, crown = t.leavesMesh;
  for (const m of [trunk, crown]) m.geometry.computeBoundingBox();
  const top = Math.max(trunk.geometry.boundingBox.max.y, crown.geometry.boundingBox.max.y), s = H / top;
  for (const m of [trunk, crown]) { m.geometry.scale(s, s, s); m.geometry.computeBoundingSphere(); m.geometry.computeBoundingBox(); }
  if (T.cone) {
    const { base, R, pow } = T.cone, pos = crown.geometry.attributes.position, c = new THREE.Vector3(), b = new THREE.Vector3();
    for (let q = 0; q < pos.count; q += 4) {
      if (T.flat) {
        b.fromBufferAttribute(pos, q + 1).add(new THREE.Vector3().fromBufferAttribute(pos, q + 2)).multiplyScalar(0.5);
        for (let j = 0; j < 4; j++) pos.setY(q + j, b.y + (pos.getY(q + j) - b.y) * T.flat);
      }
      c.set(0, 0, 0); for (let k = 0; k < 4; k++) c.add(new THREE.Vector3().fromBufferAttribute(pos, q + k)); c.multiplyScalar(0.25);
      const h = THREE.MathUtils.clamp((c.y / H - base) / (1 - base), 0, 1), rmax = 0.1 + R * Math.pow(1 - h, pow), r = Math.hypot(c.x, c.z);
      if (r <= rmax) continue;
      // (about the card's base, the middle of its two lower corners: where it grows from the branch)
      b.fromBufferAttribute(pos, q + 1).add(new THREE.Vector3().fromBufferAttribute(pos, q + 2)).multiplyScalar(0.5);
      const k = Math.max(0.06, rmax / r);
      for (let j = 0; j < 4; j++) { const v = new THREE.Vector3().fromBufferAttribute(pos, q + j).sub(b).multiplyScalar(k).add(b); pos.setXYZ(q + j, v.x, v.y, v.z); }
    }
    crown.geometry.computeBoundingBox();
  }
  // The crown lights as one mass (props.js crownShading): each card's normal points out from the
  // trunk and up, not its own way; and it says where snow lies (_snow, winter.js): on what faces up
  // and out, the top and the outside of the crown.
  const g = crown.geometry, p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3();
  const bb = g.boundingBox, snow = new Float32Array(p.count);
  let rmax = 0; for (let i = 0; i < p.count; i++) rmax = Math.max(rmax, Math.hypot(p.getX(i), p.getZ(i)));
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i)), h = (p.getY(i) - bb.min.y) / (bb.max.y - bb.min.y);
    v.set(p.getX(i), 0, p.getZ(i)).normalize().multiplyScalar(Math.min(1, r / 1.2)); v.y = 0.35 + 0.5 * h; v.normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    snow[i] = THREE.MathUtils.clamp(0.25 + 0.5 * v.y + 0.5 * r / rmax - 0.2, 0, 1);
  }
  g.setAttribute('_snow', new THREE.BufferAttribute(snow, 1));
  trunk.name = 'trunk'; crown.name = 'crown';
  const grp = new THREE.Group(); grp.name = name; grp.add(trunk, crown);
  grp.userData.tris = { trunk: trunk.geometry.index.count / 3, crown: crown.geometry.index.count / 3, H: +H.toFixed(2) };
  return grp;
}

// --- the preview: each new tree beside the old one, on a ground, in a low sun
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#a9bccb');
const cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 500); cam.position.set(0, 9, 52);
const ctl = new OrbitControls(cam, renderer.domElement); ctl.target.set(0, 8, 0); ctl.update();
scene.add(new THREE.HemisphereLight('#cfe0ff', '#4a4030', 1.4));
const sun = new THREE.DirectionalLight('#fff1d8', 2.6); sun.position.set(-30, 40, 30); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40 }); scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#5d6a3c', roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const tex = (f, srgb = true) => new THREE.TextureLoader().loadAsync(`./tex/${f}.webp`).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });
const grown = {}; let x = -16;
for (const name of Object.keys(TYPES)) {
  const old = await oldTree(TYPES[name].old);
  old.scene.position.x = x; scene.add(old.scene);
  const g = grow(name, old.H);
  const [bark, barkN, leaf] = await Promise.all([tex(`${name}_bark`), tex(`${name}_bark_n`, false), tex(`${name}_leaf`)]);
  g.children[0].material = new THREE.MeshStandardMaterial({ map: bark, normalMap: barkN, roughness: 1 });
  g.children[1].material = new THREE.MeshStandardMaterial({ map: leaf, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
  g.position.x = x + 9; g.traverse(o => { o.castShadow = o.receiveShadow = true; }); scene.add(g);
  grown[name] = g; x += 22;
}
const loop = () => { renderer.render(scene, cam); requestAnimationFrame(loop); }; loop();
window.view = (px, py, pz, tx, ty, tz) => { cam.position.set(px, py, pz); ctl.target.set(tx, ty, tz); ctl.update(); renderer.render(scene, cam); };
window.stats = () => Object.fromEntries(Object.entries(grown).map(([k, g]) => [k, g.userData.tris]));
window.shot = () => { renderer.render(scene, cam); return renderer.domElement.toDataURL('image/jpeg', 0.88); };

// Geometry only, UVs flipped to glTF's way (v down): export.mjs puts the WebP textures on as they are.
window.exportAll = async () => {
  const out = {};
  for (const [name, src] of Object.entries(grown)) {
    const g = new THREE.Group(); g.name = name;
    for (const m of src.children) {
      const geo = m.geometry.clone();
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', '_snow'].includes(k)) geo.deleteAttribute(k);
      const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
      const c = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: m.name })); c.name = m.name; g.add(c);
    }
    const buf = await new GLTFExporter().parseAsync(g, { binary: true });
    let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    out[name] = btoa(s);
  }
  return out;
};
window.__grown = true;
