// The horse and the cows, drawn with AnimaJS's sculpts and hoofed gaits (by Max Liebscher,
// github.com/maxliebscher/animaJS at 0b60c60, MIT: src/vendor/animajs, its files unchanged; the models
// are its extras/sculpts with WebP textures, through tools/compress-models.mjs). animals.js decides
// where each animal is and what it does; this only turns that into a pose: the gait for its speed,
// the stride in step with the ground it covers, each hoof held where it came down.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { heightAt } from './terrain.js';
import { asset } from '../core/version.js';
import { loadGLB } from './gltf.js';
import { normalizeModel } from './materials.js';
import { makeUngulate } from '../vendor/animajs/ungulates.js';
import { gaitTransition } from '../vendor/animajs/stride-blend.js';
import { insectLibrary } from '../vendor/animajs/catalog.js';
import { gallopLength, trotLength } from '../vendor/animajs/wildlife-gaits.js';
import { makeSurface, makeFrame, orient, smooth, clamp } from '../vendor/animajs/frame.js';

const KEYS = ['cow', 'horse'];
const lib = {};                       // kind → { model, levels: [{ geometry, material }] }
const drawn = [];                     // the animals' meshes, for the detail levels

// Above these speeds (m/s) it trots, canters (a horse), gallops.
const PACES = { cow: [1.7, Infinity, 3], horse: [2.2, 4, 6.2] };
const MIDDLE = 0.25;                  // share of the triangles kept at the middle level
const BANDS = [12, 45];               // from this distance at the normal view (m): middle, far

export async function loadAnimaJs(kinds) {
  const want = KEYS.filter(k => kinds.includes(k) && !lib[k]);
  if (!want.length) return;
  await MeshoptSimplifier.ready;
  await Promise.all(want.map(async (k) => {
    let scenes;
    try { ({ scenes } = await loadGLB(asset(`models/animajs_${k}.glb`))); }
    catch (e) { console.warn(`animal ${k} missing`, e); return; }
    for (const s of scenes) normalizeModel(s, k);
    const model = insectLibrary({ scenes: [scenes[0]] }, { scenes: [scenes[1]] }).get(k);
    const near = model.parts[0], far = model.distant.parts[0];
    lib[k] = { model, levels: [{ geometry: near.geo, material: near.mat }, { geometry: simpler(near.geo), material: near.mat }, { geometry: far.geo, material: far.mat }] };
  }));
}
export const has = (kind) => !!lib[kind];

function simpler(geo) {
  const pos = geo.attributes.position, uv = geo.attributes.uv, n = pos.count;
  const p = new Float32Array(n * 3), a = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { p.set([pos.getX(i), pos.getY(i), pos.getZ(i)], i * 3); a.set([uv.getX(i), uv.getY(i)], i * 2); }
  const idx = new Uint32Array(geo.index.array);
  const [tris] = MeshoptSimplifier.simplifyWithAttributes(idx, p, 3, a, 2, [0.5, 0.5], null, Math.floor(idx.length * MIDDLE / 3) * 3, 1, ['Permissive']);
  const g = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) g.setAttribute(name, attr);
  g.setIndex(new THREE.BufferAttribute(tris, 1));
  g.boundingSphere = geo.boundingSphere;
  return g;
}

const ground = makeSurface({ height: (x, z) => heightAt(x, z), epsilon: 0.08 });
const _inv = new THREE.Matrix4(), _m = new THREE.Matrix4(), _f = makeFrame(), _base = makeFrame();

// The drawn animal for a herd member `a` (its root and body made, nothing in them yet).
export function dress(a) {
  const { model, levels } = lib[a.kind], A = model.anchors;
  const bones = Array.from({ length: A.skin }, () => new THREE.Bone());   // (poses are set straight into their world matrices)
  const mesh = new THREE.SkinnedMesh(levels[0].geometry, levels[0].material);
  mesh.bindMode = THREE.DetachedBindMode;
  mesh.bind(new THREE.Skeleton(bones), new THREE.Matrix4());
  mesh.matrixAutoUpdate = false;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.animal = true;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), model.radius * 1.15);   // (about the body, whatever the pose)
  a.body.add(mesh);
  drawn.push({ mesh, levels, lod: 0 });

  // Where the body is at time t, carried on from now at its speed and turn; and where each hoof
  // stands: put down once, it stays there until it leaves the ground (after AnimaJS's live layer).
  const s = { now: 0, yaw: 0, v: 0, rate: 0, cycle: Math.random(), gait: 'idle' };
  const at = (dt, max) => { const turn = clamp(s.rate * dt, -max, max), h = s.yaw + turn / 2, d = s.v * dt * (1 - turn * turn / 24); return [a.root.position.x + d * Math.cos(h), a.root.position.z + d * Math.sin(h), s.yaw + turn]; };
  const path = (t, out) => { const [x, z] = at(t - s.now, 0.8); return out.set(x, z); };
  const feet = Array.from({ length: 4 }, () => ({ stamp: -Infinity }));
  path.stance = (i, u, duty, t) => {
    const f = feet[i], span = s.now - f.stamp;
    if (span < 0 || span > 0.112 || u < f.u - 0.25 || f.gait !== s.gait) {
      f.hold = u <= duty;
      if (f.hold) [f.px, f.pz, f.yaw] = at(t - s.now, 0.73);
    }
    f.u = u; f.stamp = s.now; f.gait = s.gait;
    if (!f.hold) return undefined;
    f.x = f.px; f.z = f.pz; f.heading = f.yaw;
    if (u > duty) {
      const k = smooth(duty, duty + 0.58 * (1 - duty), u);
      if (k === 1) return undefined;
      const [x, z, h] = at(t - s.now, 0.8);
      f.x += k * (x - f.px); f.z += k * (z - f.pz);
      f.heading += k * Math.atan2(Math.sin(h - f.yaw), Math.cos(h - f.yaw));
    }
    return f;
  };
  const sample = makeUngulate({ model, ground, path, phase: Math.random() * 6.28 });
  const blend = gaitTransition(model, 'hoof', { rigScale: 1, rigLength: 1 });
  const lengths = { walk: A.stride, trot: trotLength(a.kind, A.stride), canter: A.run * 0.747, gallop: gallopLength(a.kind, A.run) };
  const input = { seconds: 0 };
  let down = 0;                       // the head: 0 up, 1 in the grass

  a.anima = {
    s, feet, mesh,
    pose(dt) {
      const yaw = Math.PI / 2 - a.root.rotation.y, was = s.yaw, [trot, canter, gallop] = PACES[a.kind], slack = (g) => (s.gait === g ? 0.85 : 1);
      s.now += dt; s.yaw = yaw; s.v = a.v;
      s.rate = dt > 0 ? THREE.MathUtils.lerp(s.rate, Math.atan2(Math.sin(yaw - was), Math.cos(yaw - was)) / dt, Math.min(1, dt * 12)) : s.rate;
      // (turning on the spot moves the feet too)
      const pace = Math.max(a.v, Math.abs(s.rate) * 0.5), moving = pace > 0.05;
      if ((a.look -= dt) < -2.5) a.look = 4 + Math.random() * 10;
      const eats = a.state === 'graze' && a.look > 0;
      s.gait = !moving ? (eats ? 'graze' : a.state === 'graze' ? 'alert' : 'idle')
        : pace > gallop * slack('gallop') ? 'gallop' : pace > canter * slack('canter') && canter < gallop ? 'canter' : pace > trot * slack('trot') ? 'trot' : 'walk';
      const L = lengths[s.gait] ?? A.stride;
      if (moving) s.cycle = (s.cycle + pace * dt / L) % 1;
      down += ((eats ? 0.96 : 0) - down) * Math.min(1, dt * 3);
      input.seconds = s.now; input.heading = yaw; input.gait = s.gait;
      input.stridePhase = s.cycle;
      input.strideSeconds = moving ? clamp(L / pace, 0.132, 2.4) : undefined;
      input.strideWeight = smooth(0.001, a.spec.walk * 0.337, pace);
      input.lookDown = down;
      input.alarm = a.state === 'flee' ? 0.5 : a.state === 'graze' && a.look <= 0 ? 0.6 : 0;
      ground.sample(a.root.position.x, a.root.position.z, 0, _base);
      blend.begin(input);
      const p = sample(input);
      blend.end(p, _base);
      orient(_f, p.up, p.forward, p.bank, p.pitch);
      _m.makeBasis(_f.forward, _f.up, _f.across).setPosition(p.position);
      a.root.updateMatrixWorld(); a.body.updateMatrixWorld();
      mesh.matrix.copy(_inv.copy(a.body.matrixWorld).invert()).multiply(_m);
      mesh.matrixWorldNeedsUpdate = true;
      for (let i = 0; i < bones.length; i++) bones[i].matrixWorld.copy(p.skin[i]);
      this.last = p;
    },
  };
}

// The detail level for this camera, by size on screen (as lod.js does for the people).
const _v = new THREE.Vector3(), _c = new THREE.Vector3();
export function updateAnimaLods(camera) {
  if (!drawn.length) return;
  camera.getWorldPosition(_c);
  const k = Math.tan(THREE.MathUtils.degToRad(camera.fov ?? 68) / 2) / Math.tan(THREE.MathUtils.degToRad(34));
  for (const o of drawn) {
    const d = _v.setFromMatrixPosition(o.mesh.matrixWorld).distanceTo(_c) * k;
    while (o.lod < 2 && d > BANDS[o.lod] * 1.1) o.lod++;
    while (o.lod > 0 && d < BANDS[o.lod - 1] * 0.9) o.lod--;
    const l = o.levels[o.lod];
    if (o.mesh.geometry !== l.geometry) { o.mesh.geometry = l.geometry; o.mesh.material = l.material; }
  }
}
