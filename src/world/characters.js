// Animated characters from the Higgsfield/Meshy models: loading, cloning, clip
// cross-fades, a rifle-holding arm layer, the two-handed rifle, and hit zones that
// ride on the skeleton's bones.
import * as THREE from 'three';
import { loadGLB } from './gltf.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { addLods, lodReady } from './lod.js';
import { normalizeModel } from './materials.js';
import { asset } from '../core/version.js';

const MODELS = { player: 'player_sniper', guard: 'guard_idle', rifle: 'rifle_toned', tank: 'tank', opel: 'opel_blitz', kubel: 'kubelwagen', plane: 'plane',
  enfield: 'enfield', g43: 'g43', p38: 'p38', luger: 'luger', m1carbine: 'm1carbine', delisle: 'delisle',
  // More Germans: a soldier in a camouflage smock, a sergeant, the colonel (the Oberst), a lieutenant.
  trenchgun: 'trenchgun', mg42: 'mg42', panzerschreck: 'panzerschreck', panzerfaust: 'panzerfaust', piat: 'piat',
  guardCamo: 'guard_camo', guardSergeant: 'guard_sergeant', officerColonel: 'officer_colonel', officerLieutenant: 'officer_lieutenant',
  // Dressed for their post: Luftwaffe ground crew, Kriegsmarine sailors, Pioniere, a tank crewman.
  guardLuftwaffe: 'guard_luftwaffe', guardSailor: 'guard_sailor', guardPionier: 'guard_pionier', guardTanker: 'guard_tanker',
  // Tripo models rigged onto our skeleton in Blender (tools/blender/tripo_rig.py).
  // Alpine trooper, military policeman, paratrooper, Italian soldier, grenadier in a greatcoat, sniper.
  guardAlpine: 'guard_alpine', guardMP: 'guard_mp', guardPara: 'guard_para', guardItalian: 'guard_italian', guardWinter: 'guard_winter', guardSniper: 'guard_sniper',
  guardFlamer: 'guard_flamer' };   // the flamethrower man (world/flamer.js)
const CLIP_FILES = {
  walk: 'anim_walk', sprint: 'anim_sprint', crouch: 'anim_crouch', crawl: 'anim_crawl',
  deathFwd: 'anim_death_fwd', deathBack: 'anim_death_back',
  takedownAtk: 'anim_takedown_atk', takedownVic: 'anim_takedown_vic', // knife takedown: you, him
  ladderClimb: 'anim_ladder_climb', climbWall: 'anim_climb_wall',          // climbing
  vault: 'anim_vault',                                                      // over a low wall on the move (Meshy Vault_with_Rifle)
  throw: 'anim_throw', throwCrouch: 'anim_throw_crouch', place: 'anim_place', // grenades, bottles; charges at your feet
  search: 'anim_search', kneelWork: 'anim_kneel_work',                     // searching a body; bandaging, repairs
  hitReact: 'anim_hit_react', lookAround: 'anim_look_around',              // a guard hit; a guard searching
  surrender: 'anim_surrender', duckCover: 'anim_duck_cover', dragBody: 'anim_drag_body',   // hands up; a blast close by; a wounded man hauled out of the open
  playerWalk: 'anim_player_walk', playerJog: 'anim_player_jog', playerRun: 'anim_player_run', playerCrouch: 'anim_player_crouch',   // the player's own, on his own skeleton (tools/mocap-gaits.mjs)
  walkFree: 'anim_walk_free', jog: 'anim_jog', run: 'anim_run',            // the player's gaits with the rifle on his back, arms swinging (Kimodo, tools/loop-gait.mjs)
};
// Arm bones driven by the "holding a rifle" layer instead of the base clip.
const HOLD_BONES = ['LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand'];

// Rifle models: which axis they lie along, which end is the muzzle (measured from the geometry:
// the muzzle is the thin end, the butt the tall one) and how long the real rifle is.
const RIFLES = {
  springfield: { key: 'rifle', axis: 'x', muzzleSign: -1, length: 1.10 },  // 2 cm at the muzzle vs 20 cm at the stock
  enfield: { key: 'enfield', axis: 'z', muzzleSign: 1, length: 1.13 },
  g43: { key: 'g43', axis: 'x', muzzleSign: 1, length: 1.12 },
  m1carbine: { key: 'm1carbine', axis: 'z', muzzleSign: 1, length: 0.90 },  // butt 14 cm tall at -z, muzzle 5 cm at +z
  delisle: { key: 'delisle', axis: 'z', muzzleSign: 1, length: 0.96 },
  // Heavy weapons (measured the same way: the stock or shoulder end is the tall one at -z).
  trenchgun: { key: 'trenchgun', axis: 'z', muzzleSign: 1, length: 1.0 },
  mg42: { key: 'mg42', axis: 'z', muzzleSign: 1, length: 1.22 },
  panzerschreck: { key: 'panzerschreck', axis: 'z', muzzleSign: 1, length: 1.64, grip: 0.16 },   // held near the back: the shield well out in front
  panzerfaust: { key: 'panzerfaust', axis: 'z', muzzleSign: 1, length: 1.04 },     // the warhead in front
  piat: { key: 'piat', axis: 'z', muzzleSign: 1, length: 0.99 },                   // the shoulder pad at the back
};
const GRIP_FROM_BUTT = 0.29;     // fraction of the length from the butt plate to the grip
// Which way the barrel points, carried in both hands (model space: left, up, forward).
const CARRY_DIRS = { port: [0.7, 0.35, 0.62], low: [0.5, -0.2, 0.8], prone: [0.04, 0.02, 1], high: [0.3, 1, 0.22], up: [0.08, 1, 0.02] };

export const assets = { models: {}, clips: {}, missed: new Set() };   // missed: looks asked for before they were loaded (a bug in a mission's `looks` list: tools/smoke.mjs reports it)
const url = (f) => asset(`models/${f}.glb`);

// One of the MODELS, loaded once (a second call gets the same promise). Used at boot for what the
// mission needs and later for what turns up: a weapon found in a crate, the workbench's pictures.
const pending = new Map();
export function loadModel(key) {
  if (assets.models[key]) return Promise.resolve(assets.models[key]);
  if (!MODELS[key]) return Promise.resolve(null);
  if (!pending.has(key)) pending.set(key, loadGLB(url(MODELS[key])).then((gltf) => {
    normalizeModel(gltf.scene, key);                 // (the one material step: materials.js)
    return (assets.models[key] = gltf);
  }).catch((e) => { console.warn(`model ${MODELS[key]} missing`, e); return null; }));
  return pending.get(key);
}
// The model file a weapon kind is drawn from (a rifle or heavy weapon by its RIFLES entry, a pistol by name).
export const weaponModelKey = (kind) => RIFLES[kind]?.key ?? (MODELS[kind] ? kind : null);
export const WEAPON_MODELS = ['rifle', 'enfield', 'g43', 'm1carbine', 'delisle', 'p38', 'luger', 'trenchgun', 'mg42', 'panzerschreck', 'panzerfaust', 'piat'];

// Boot: the models this mission needs to start (`want`: keys of MODELS; main.js works the list
// out from the mission's looks, the loadout and its vehicles) and every clip (0.7 MB in all, and
// any character may need any of them). Everything else is fetched when it is needed (loadModel).
export async function loadAssets(onProgress = () => {}, want = Object.keys(MODELS)) {
  const jobs = [
    ...[...new Set(want)].filter(k => MODELS[k]).map(k => () => loadModel(k)),
    ...Object.entries(CLIP_FILES).map(([key, file]) => () => loadGLB(url(file)).then((gltf) => { assets.clips[key] = gltf.animations[0]; }).catch((e) => console.warn(`clip ${file} missing`, e))),
  ];
  let done = 0;
  await Promise.all(jobs.map(job => job().then(() => onProgress(++done / jobs.length))));
  await lodReady;
  assets.clips.idle = assets.models.guard?.animations[0] ?? assets.models.player?.animations[0];
  buildDerivedClips();
}

const boneOf = (track) => track.name.split('.')[0];

// Remove the twist around the vertical axis from a quaternion track (swing-twist split),
// keeping the tilt. Meshy's idle stands side-on (hips and spine twisted); this squares
// the body up to the way the character faces.
function removeYaw(track) {
  const q = new THREE.Quaternion(), twist = new THREE.Quaternion();
  const v = track.values;
  for (let i = 0; i < v.length; i += 4) {
    q.fromArray(v, i);
    twist.set(0, q.y, 0, q.w).normalize();
    q.multiply(twist.invert()).toArray(v, i);
  }
}

// Square up the stance of a clip that swings the hips round on planted feet (Meshy's idle turns
// the hips through some 90 degrees while the feet stay put, shuffling the right one). Taking the
// twist out of the hips alone left the legs' counter-twist in, so the legs swung round under a
// still body and the feet slid and pivoted. Standing square, the legs have nothing to do: the
// lower body holds the clip's first pose, turned to face forward (each leg kept as it was in the
// world, under the squared hips), and the spine and arms above it go on breathing.
function squareStance(clip) {
  const find = n => clip.tracks.find(t => t.name === n);
  const hipQ = find('Hips.quaternion');
  if (!hipQ) return;
  const at0 = t => t.createInterpolant().evaluate(0).slice();
  const twistOf = q => new THREE.Quaternion(0, q.y, 0, q.w).normalize();
  const raw = new THREE.Quaternion().fromArray(at0(hipQ));
  const turn = twistOf(raw).invert();                     // the one turn that squares the stance
  const swing = raw.clone().multiply(turn);               // the hips without their twist
  const hold = (t, values) => { clip.tracks[clip.tracks.indexOf(t)] = new t.constructor(t.name, [0, clip.duration], [...values, ...values]); };
  hold(hipQ, swing.toArray());
  const hipP = find('Hips.position');
  if (hipP) hold(hipP, new THREE.Vector3().fromArray(at0(hipP)).applyQuaternion(turn).toArray());
  for (const side of ['Left', 'Right']) {
    const up = find(side + 'UpLeg.quaternion');
    if (up) hold(up, swing.clone().invert().multiply(turn).multiply(raw).multiply(new THREE.Quaternion().fromArray(at0(up))).toArray());
    for (const b of ['Leg', 'Foot', 'ToeBase']) { const t = find(side + b + '.quaternion'); if (t) hold(t, at0(t)); }
  }
}

// Take the travel out of a clip (the game moves the body itself): the hips' net drift over the
// clip, along these axes, is removed, keeping the sway within it. The clips are in centimetres.
function inPlace(clip, axes) {
  const t = clip?.tracks.find(tr => tr.name === 'Hips.position');
  if (!t) return;
  const v = t.values, n = v.length / 3, T = t.times[t.times.length - 1] || 1;
  for (const a of axes) {
    const i = 'xyz'.indexOf(a), drift = v[(n - 1) * 3 + i] - v[i];
    for (let k = 0; k < n; k++) v[k * 3 + i] -= drift * t.times[k] / T;
  }
}

function buildDerivedClips() {
  const c = assets.clips;
  for (const k of ['throw', 'throwCrouch', 'place', 'search', 'kneelWork', 'hitReact', 'lookAround']) inPlace(c[k], 'xz');
  // The wall climb's own rise, kept before it's taken out (hands up, a hang, then the pull up and
  // over): player.js lifts you along this curve, so the body goes up as the clip says, not on a
  // smooth ramp with the clip sliding over it. The clip itself then holds the hips' height still.
  const cw = c.climbWall?.tracks.find(t => t.name === 'Hips.position');
  if (cw) {
    const v = cw.values, n = v.length / 3, y0 = v[1], top = Math.max(...Array.from({ length: n }, (_, k) => v[k * 3 + 1]));
    assets.climbRise = { times: Array.from(cw.times, t => t / c.climbWall.duration), rise: Array.from({ length: n }, (_, k) => Math.min(1, (v[k * 3 + 1] - y0) / (top - y0))) };
    for (let k = 0; k < n; k++) v[k * 3 + 1] = y0;
  }
  // The vault's own path (2.27 m forward, the hips up 33 cm over the wall and down again), kept
  // the same way and then taken out of the clip: player.js carries you along it (vaultPath).
  const vt = c.vault?.tracks.find(t => t.name === 'Hips.position');
  if (vt) {
    const v = vt.values, n = v.length / 3, z0 = v[2], zN = v[(n - 1) * 3 + 2], y0 = v[1];
    assets.vaultPath = {
      times: Array.from(vt.times, t => t / c.vault.duration),
      along: Array.from({ length: n }, (_, k) => (v[k * 3 + 2] - z0) / (zN - z0)),
      lift: Array.from({ length: n }, (_, k) => (v[k * 3 + 1] - y0) / 100),     // metres (the clip is in cm)
      length: (zN - z0) / 100,
    };
    for (let k = 0; k < n; k++) { v[k * 3 + 1] = y0; v[k * 3 + 2] = z0; }
  }
  for (const k of ['ladderClimb', 'climbWall']) inPlace(c[k], 'xyz');
  for (const k of ['surrender', 'duckCover']) inPlace(c[k], 'xz');
  // One stride of the backward shuffle, cut where it meets itself, so it loops.
  if (c.dragBody) {
    c.dragBody = THREE.AnimationUtils.subclip(c.dragBody, 'dragBody', 109, 133, 30);
    inPlace(c.dragBody, 'xz');
    const v = c.dragBody.tracks.find(t => t.name === 'Hips.position').values, x = v[0], z = v[2];   // (cut from mid-walk: back over his feet)
    for (let i = 0; i < v.length; i += 3) { v[i] -= x; v[i + 2] -= z; }
  }
  if (c.idle) {
    c.idle = c.idle.clone();
    const SQUARE = ['Spine02', 'Spine01', 'Spine', 'neck'];
    for (const t of c.idle.tracks) if (t.name.endsWith('.quaternion') && SQUARE.includes(boneOf(t))) removeYaw(t);
    squareStance(c.idle);
  }
  // Lower-body versions of the stand/walk/crouch clips (the arms come from the hold layer).
  for (const k of ['idle', 'walk', 'walkFree', 'crouch', 'lookAround']) {   // (walkFreeLegs: a guard's alert walk, the arms on his rifle)
    if (c[k]) c[k + 'Legs'] = new THREE.AnimationClip(k + 'Legs', c[k].duration, c[k].tracks.filter(t => !HOLD_BONES.includes(boneOf(t))));
  }
  // A frozen arm pose from the rifle sprint: both hands on the rifle.
  if (c.sprint) {
    const t = c.sprint.duration * 0.3;
    const tracks = c.sprint.tracks.filter(tr => HOLD_BONES.includes(boneOf(tr))).map((tr) => {
      const v = tr.createInterpolant().evaluate(t).slice();
      return new tr.constructor(tr.name, [0, 1], [...v, ...v]);
    });
    c.hold = new THREE.AnimationClip('hold', 1, tracks);
  }
}

// How far up the wall the climb clip has the body at `t` (0 to 1 through the clip): 0 at the foot,
// 1 at the top (assets.climbRise; a smooth ramp before the clips are in).
export function climbRise(t) {
  const r = assets.climbRise;
  if (!r) return t * t * (3 - 2 * t);
  const { times, rise } = r;
  if (t <= times[0]) return rise[0];
  for (let i = 1; i < times.length; i++) {
    if (t <= times[i]) { const k = (t - times[i - 1]) / (times[i] - times[i - 1]); return rise[i - 1] + (rise[i] - rise[i - 1]) * k; }
  }
  return 1;
}

// Where the vault clip has the body at `t` (0 to 1 through it): `along` 0 to 1 of the way over,
// `lift` how far the hips are above where they started (m).
export function vaultAt(t) {
  const p = assets.vaultPath;
  if (!p) return { along: t, lift: 0.33 * Math.sin(Math.PI * t) };
  const { times } = p;
  let i = 1;
  while (i < times.length - 1 && t > times[i]) i++;
  const k = THREE.MathUtils.clamp((t - times[i - 1]) / (times[i] - times[i - 1]), 0, 1);
  return { along: p.along[i - 1] + (p.along[i] - p.along[i - 1]) * k, lift: p.lift[i - 1] + (p.lift[i] - p.lift[i - 1]) * k };
}

// ---------------------------------------------------------------------------------

export function rifleModel(kind = 'springfield') {
  const spec = RIFLES[kind] ?? RIFLES.springfield;
  const src = assets.models[spec.key]?.scene ?? assets.models.rifle?.scene;
  const outer = new THREE.Group();   // origin at the grip, +z toward the muzzle
  if (!src) return outer;
  const m = src.clone(true);
  m.traverse(o => { if (o.isMesh && !o.geometry.attributes.normal) o.geometry.computeVertexNormals(); if (o.isMesh && o.material.map) o.material.map.colorSpace = THREE.SRGBColorSpace; });
  const box = new THREE.Box3().setFromObject(m);
  const a = spec.axis, len = box.max[a] - box.min[a];
  const butt = spec.muzzleSign > 0 ? box.min[a] : box.max[a];
  const c = box.getCenter(new THREE.Vector3());
  m.position.copy(c).negate();
  const grip = spec.grip ?? GRIP_FROM_BUTT;
  m.position[a] = -(butt + spec.muzzleSign * grip * len);
  m.position.y = -(box.min.y + box.max.y) / 2 * 0.6;
  const inner = new THREE.Group();
  inner.add(m);
  inner.scale.setScalar(spec.length / len);
  // Turn the muzzle end to +z.
  inner.rotation.y = a === 'x' ? (spec.muzzleSign > 0 ? -Math.PI / 2 : Math.PI / 2) : (spec.muzzleSign > 0 ? 0 : Math.PI);
  outer.add(inner);
  outer.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  // Muzzle in the outer group's frame: the end of the barrel, measured off the model.
  outer.userData.muzzle = barrelEnd(outer, 1, kind);
  outer.userData.buttToGrip = grip * spec.length; // metres from butt plate to grip
  outer.userData.kind = kind;
  return outer;
}

// Pistol models: the axis they lie along (the muzzle at its + end for both, measured: the thin
// barrel end, away from the grip that reaches down), the real length, where the hand holds it
// (from the back) and how high (from the bottom).
const PISTOLS = {
  p38: { axis: 'z', length: 0.22, grip: 0.3, gripY: 0.62 },
  luger: { axis: 'x', length: 0.222, grip: 0.2, gripY: 0.72 },
};

// A pistol model for the hand: origin at the grip, muzzle toward -z (the body's forward).
export function pistolModelFor(kind) {
  const spec = PISTOLS[kind];
  if (!spec || !assets.models[kind]) return null;
  const m = assets.models[kind].scene.clone(true);
  m.traverse(o => { if (o.isMesh) { if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); if (o.material.map) o.material.map.colorSpace = THREE.SRGBColorSpace; o.castShadow = true; } });
  const a = spec.axis, box = new THREE.Box3().setFromObject(m), len = box.max[a] - box.min[a];
  const c = box.getCenter(new THREE.Vector3());
  m.position.set(-c.x, -(box.min.y + (box.max.y - box.min.y) * spec.gripY), -c.z);
  m.position[a] = -(box.min[a] + len * spec.grip);
  const inner = new THREE.Group();
  inner.add(m);
  inner.scale.setScalar(spec.length / len);
  inner.rotation.y = a === 'x' ? Math.PI / 2 : Math.PI;   // muzzle to -z
  const outer = new THREE.Group();
  outer.add(inner);
  outer.userData.muzzle = barrelEnd(outer, -1, `pistol:${kind}`);
  return outer;
}

// Where the barrel ends on a gun model (origin at the grip, the muzzle toward `dir` z): the middle
// of its foremost centimetre, so a suppressor or a muzzle flash sits on the bore, not where a
// generic rifle's would. Once per model.
const barrelEnds = {};
function barrelEnd(gun, dir, key) {
  if (barrelEnds[key]) return barrelEnds[key].clone();
  gun.updateMatrixWorld(true);
  const pts = [], v = new THREE.Vector3();
  gun.traverse(o => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) pts.push(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).clone());
  });
  if (!pts.length) return new THREE.Vector3();
  const tip = Math.max(...pts.map(p => dir * p.z));
  const end = new THREE.Box3().setFromPoints(pts.filter(p => dir * p.z > tip - 0.01)).getCenter(new THREE.Vector3());
  end.z = dir * tip;
  return (barrelEnds[key] = end).clone();
}

// Fitted parts you can see: a suppressor or a muzzle brake on the muzzle (a bayonet: fitBayonet).
export function fitMuzzle(gun, kind, forward = 1) {
  gun.userData.device?.removeFromParent();
  gun.userData.device = null;
  const base = gun.userData.baseMuzzle ?? (gun.userData.baseMuzzle = gun.userData.muzzle.clone());
  gun.userData.muzzle = base.clone();
  if (!kind) return;
  const steel = new THREE.MeshStandardMaterial({ color: 0x1e1f1c, roughness: 0.45, metalness: 0.6 });
  const len = kind === 'suppressor' ? (forward > 0 ? 0.2 : 0.12) : 0.06, r = kind === 'suppressor' ? (forward > 0 ? 0.021 : 0.016) : 0.017;
  const dev = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 14).rotateX(Math.PI / 2), steel);
  dev.position.copy(base).add(new THREE.Vector3(0, 0, forward * len / 2));
  dev.castShadow = true;
  gun.add(dev);
  gun.userData.device = dev;
  gun.userData.muzzle = base.clone().add(new THREE.Vector3(0, 0, forward * len));
}

// A bayonet under the muzzle: its ring round the barrel, a slim blade out in front (lower when a
// suppressor's fitted, so they clear each other).
export function fitBayonet(gun, on, forward = 1) {
  gun.userData.bayonet?.removeFromParent();
  gun.userData.bayonet = null;
  if (!on) return;
  const base = gun.userData.baseMuzzle ?? (gun.userData.baseMuzzle = gun.userData.muzzle.clone());
  const steel = new THREE.MeshStandardMaterial({ color: 0x1e1f1c, roughness: 0.45, metalness: 0.6 });
  const drop = gun.userData.device ? 0.03 : 0.016;
  const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0085, 0.25, 4).rotateX(forward * Math.PI / 2).scale(0.55, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8a8e94, roughness: 0.3, metalness: 0.9 }));   // (a slim blade tapering to its point)
  blade.position.copy(base).add(new THREE.Vector3(0, -drop, forward * 0.1));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.003, 6, 12), steel);
  ring.position.copy(base).add(new THREE.Vector3(0, -0.002, -forward * 0.025));
  const dev = new THREE.Group();
  dev.add(blade, ring);
  dev.traverse(o => { if (o.isMesh) o.castShadow = true; });
  gun.add(dev);
  gun.userData.bayonet = dev;
}

export class Character {
  // kind: 'player' | 'guard'. faceMinusZ: the game's player convention (yaw 0 faces -z).
  constructor(kind, { faceMinusZ = false } = {}) {
    this.root = new THREE.Group();
    if (!assets.models[kind]) assets.missed.add(kind);
    this.model = SkeletonUtils.clone((assets.models[kind] ?? assets.models.guard).scene);   // (a missing look falls back to the plain guard)
    this.model.updateMatrixWorld(true);
    if (faceMinusZ) this.model.rotation.y = Math.PI;
    this.root.add(this.model);
    this.bones = {};
    this.model.traverse((o) => {
      if (o.isBone) { this.bones[o.name] = o; o.userData.rest = o.quaternion.clone(); }
      if (o.isSkinnedMesh) {
        this.skinned = o;
        o.castShadow = o.receiveShadow = true;
        // Skinned bounds don't follow the animation: use a generous fixed sphere around
        // the body so off-screen characters are still culled.
        // In the mesh node's own units (Meshy exports centimetres: node scale 0.01).
        const k = 1 / o.getWorldScale(new THREE.Vector3()).x;
        o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9 * k, 0), 1.7 * k); // covers poses and falls
      }
    });
    addLods(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    this.base = null;
    this.hold = this.action('hold');
    if (this.hold) { this.hold.play(); this.hold.setEffectiveWeight(1); }
    this.rifle = rifleModel();
    this.root.add(this.rifle);
    this._initScratch();
  }

  // Swap the rifle model (a different weapon from the loadout or a workbench).
  setRifle(kind) {
    if (this.rifle.userData.kind === kind) return;
    const old = this.rifle, visible = old.visible;
    old.removeFromParent();
    this.rifle = rifleModel(kind);
    this.rifle.visible = visible;
    this.root.add(this.rifle);
  }

  _initScratch() {
    this._v = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), q: new THREE.Quaternion() };
  }

  action(name) {
    if (this.actions[name]) return this.actions[name];
    const clip = assets.clips[name];
    if (!clip) return null;
    return (this.actions[name] = this.mixer.clipAction(clip));
  }

  // Cross-fade the base (full or lower-body) layer to `name`.
  play(name, { fade = 0.25, once = false, timeScale = 1 } = {}) {
    const a = this.action(name);
    if (!a) return;
    a.timeScale = timeScale;
    if (this.base === a) return;
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = once;
    a.fadeIn(fade).play();
    if (this.base) this.base.fadeOut(fade);
    this.base = a;
  }

  setHoldWeight(w) {
    if (this.hold) this.hold.setEffectiveWeight(w);
  }

  // The arms' share of the hold layer over a base clip that has arms of its own (the mixer shares
  // by weight, so 1 against the clip's 1 would be half each).
  setHoldShare(h) {
    this.setHoldWeight(h >= 0.999 ? 1e4 : h / (1 - h));
  }

  update(dt) {
    // Undo last frame's crouch adjustment first, in case no clip drives these bones.
    if (this._lowered) { for (const [bone, pos, q] of this._lowered) { bone.position.copy(pos); bone.quaternion.copy(q); } this._lowered = null; }
    this.mixer.update(dt);
    this.model.updateMatrixWorld(true);
  }

  // A crouch on top of the animation: the hips sink and sit back, the legs re-bend (two-bone
  // IK) so the feet stay where the clip put them, and the spine leans forward. `kneel` (0..1)
  // blends that into a rifleman's kneel, as when crouched and still: the right knee on the
  // ground under the hip, the left foot planted out in front, the body fairly upright (`lean`
  // forward, less when `upright`, as when aiming). The head comes up to look ahead either way.
  // All world-space and sized from the leg bones, so it fits any rig. k: 0..1 blend.
  lowerBody(k, { drop = 0.1, sitBack = 0.04, lean = 0.18, plant = false, kneel = 0, upright = 0 } = {}) {
    const b = this.bones;
    if ((k <= 0.001 && kneel <= 0.001) || !b.Hips) return;
    const v = this._v, fwd = v.a, up = new THREE.Vector3(0, 1, 0);
    this.modelDir(0, 0, 1, fwd).applyQuaternion(this.root.getWorldQuaternion(v.q)).setY(0).normalize();
    const left = new THREE.Vector3().crossVectors(up, fwd).normalize();
    this._lowered = ['Hips', 'Spine', 'neck', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot']
      .filter(n => b[n]).map(n => [b[n], b[n].position.clone(), b[n].quaternion.clone()]);
    const at = (n) => b[n].getWorldPosition(new THREE.Vector3());
    const feet = ['Left', 'Right'].map(side => b[side + 'Foot'] && at(side + 'Foot'));
    const floor = this.root.getWorldPosition(v.c).y;
    if (plant) for (const f of feet) if (f) f.y = Math.min(f.y, floor + 0.15);   // standing still: both feet down (the paused stride holds one foot up)
    const hips = at('Hips').addScaledVector(up, -drop * k).addScaledVector(fwd, -sitBack * k);
    const toes = ['Left', 'Right'].map(side => b[side + 'ToeBase'] && at(side + 'ToeBase').sub(at(side + 'Foot')).normalize());
    const poles = feet.map(f => f && f.clone().addScaledVector(fwd, 1).addScaledVector(up, 0.4));   // knees bend forward
    if (kneel > 0.001 && b.LeftLeg && b.RightLeg) {
      const thigh = at('LeftUpLeg').distanceTo(at('LeftLeg')), shin = at('LeftLeg').distanceTo(at('LeftFoot'));
      const half = at('LeftUpLeg').distanceTo(at('RightUpLeg')) / 2, pelvis = at('Hips').y - at('LeftUpLeg').y;
      const base = this.root.getWorldPosition(new THREE.Vector3()).addScaledVector(fwd, -0.05);
      // The right knee on the ground under its hip, the shin back along the ground to a foot on its toes.
      const knee = base.clone().addScaledVector(left, -half - 0.02).addScaledVector(fwd, 0.03).setY(floor + 0.06);
      const rear = knee.clone().addScaledVector(fwd, -Math.sqrt(shin * shin - 0.09 * 0.09)).setY(floor + 0.15);
      // The left foot flat, out in front, the shin about upright.
      const front = base.clone().addScaledVector(left, half + 0.04).addScaledVector(fwd, thigh * 0.92).setY(floor + 0.34 * shin);
      hips.lerp(base.clone().setY(knee.y + thigh * 0.98 + pelvis), kneel);
      feet[0]?.lerp(front, kneel); feet[1]?.lerp(rear, kneel);
      poles[0]?.lerp(front.clone().addScaledVector(fwd, 0.5).addScaledVector(up, 0.6), kneel);
      poles[1]?.lerp(knee.clone().addScaledVector(fwd, 0.3), kneel);
      toes[0]?.lerp(fwd.clone().addScaledVector(up, -0.55), kneel).normalize();
      toes[1]?.lerp(fwd.clone().multiplyScalar(0.25).sub(up), kneel).normalize();
    }
    b.Hips.position.copy(b.Hips.parent.worldToLocal(hips));
    b.Hips.updateMatrixWorld(true);
    ['Left', 'Right'].forEach((side, i) => {
      if (!feet[i]) return;
      const foot = b[side + 'Foot'], footQ = foot.getWorldQuaternion(new THREE.Quaternion());
      solveArmIK(b[side + 'UpLeg'], b[side + 'Leg'], foot, feet[i], poles[i]);
      foot.quaternion.copy(foot.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(footQ)); // sole as it was...
      foot.updateMatrixWorld(true);
      if (toes[i] && kneel > 0.001) turnBone(foot, at(side + 'ToeBase').sub(at(side + 'Foot')), toes[i]);   // ...or set for the kneel
    });
    const bend = THREE.MathUtils.lerp(lean * k, lean * (1 - upright), kneel);
    if (b.Spine) turnBone(b.Spine, up.clone(), up.clone().applyAxisAngle(left, bend));
    // Head up: the neck takes back most of the forward tilt, so he looks where he's going.
    if (b.neck && b.Head) {
      const neck = at('Head').sub(at('neck')).normalize();
      turnBone(b.neck, neck.clone(), neck.clone().lerp(up, 0.75 * Math.max(k, kneel)));
    }
    this.model.updateMatrixWorld(true);
  }

  // Feet on uneven ground. The clips were made on a flat floor at the root's height, so on a slope
  // or a step one foot hangs in the air and the other sinks in. Each foot finds its own ground
  // (`groundAt(x, z)`), the hips drop by as much as the lower foot needs, and each leg re-bends
  // (two-bone IK, knee forward) to put its foot on its own ground, the sole kept as the clip had
  // it. `w` fades it in and out (0..1). Undone each frame with the crouch (update).
  footIK(groundAt, w = 1) {
    const b = this.bones;
    if (w <= 0.001 || !b.Hips || !b.LeftFoot || !b.RightFoot) return;
    const v = this._v, up = _UP;
    const at = (n) => b[n].getWorldPosition(new THREE.Vector3());
    const floor = this.root.getWorldPosition(v.c).y;
    const feet = [at('LeftFoot'), at('RightFoot')];
    const off = feet.map(f => THREE.MathUtils.clamp(groundAt(f.x, f.z) - floor, -0.45, 0.45) * w);
    if (Math.abs(off[0]) < 0.015 && Math.abs(off[1]) < 0.015) return;
    const saved = new Set((this._lowered ??= []).map(x => x[0]));
    for (const n of ['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot']) {
      if (b[n] && !saved.has(b[n])) this._lowered.push([b[n], b[n].position.clone(), b[n].quaternion.clone()]);
    }
    const hips = at('Hips');
    hips.y += Math.min(0, off[0], off[1]);
    b.Hips.position.copy(b.Hips.parent.worldToLocal(hips));
    b.Hips.updateMatrixWorld(true);
    const fwd = this.modelDir(0, 0, 1, v.a).applyQuaternion(this.root.getWorldQuaternion(v.q)).setY(0).normalize();
    ['Left', 'Right'].forEach((side, i) => {
      const foot = b[side + 'Foot'], footQ = foot.getWorldQuaternion(new THREE.Quaternion());
      const target = feet[i].clone();
      target.y += off[i];
      solveArmIK(b[side + 'UpLeg'], b[side + 'Leg'], foot, target, target.clone().addScaledVector(fwd, 1).addScaledVector(up, 0.4));
      foot.quaternion.copy(foot.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(footQ));
      foot.updateMatrixWorld(true);
    });
    this.model.updateMatrixWorld(true);
  }

  // Body-relative direction (model space: left = +x, up = +y, forward = +z) to root space.
  modelDir(x, y, z, out = new THREE.Vector3()) {
    return out.set(x, y, z).normalize().applyQuaternion(this.model.quaternion);
  }

  // Orient the rifle along `dir` (root space) with the scope toward `upHint`.
  aimRifle(dir, upHint) {
    const x = new THREE.Vector3().crossVectors(upHint, dir).normalize();
    const y = new THREE.Vector3().crossVectors(dir, x);
    this.rifle.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, dir));
  }

  // Rifle in both hands: grip in the right hand, the left hand pulled onto the fore-end
  // by IK. carry: 'port' (raised across the chest), 'low' (low ready), 'prone' (forward),
  // 'high' (muzzle up, close to the body: in a doorway, against a wall), 'up' (upright: hard
  // against one).
  placeRifleInHands(carry = 'port') {
    const { a } = this._v;
    const rh = this.bones.RightHand;
    if (!rh) return;
    rh.getWorldPosition(a);
    this.root.worldToLocal(a);
    this.rifle.position.copy(a);
    this.aimRifle(this.modelDir(...CARRY_DIRS[carry]), this.modelDir(0, 1, 0));
    this.root.updateMatrixWorld(true);
    this.leftHandToForeEnd();
  }

  // Shouldered, as when aiming or right after a shot: butt in the right shoulder pocket,
  // barrel along `dir` (world space, the line of sight), both hands placed by IK.
  // `kick` pulls the rifle back along the barrel (recoil, working the bolt).
  placeRifleShouldered(dir, kick = 0) {
    const R = this.bones.RightArm;
    if (!R) return;
    const toWorld = (v) => v.applyQuaternion(this.root.quaternion);
    const shoulder = R.getWorldPosition(new THREE.Vector3());
    const pocket = shoulder.clone().add(toWorld(this.modelDir(0.08, -0.03, 0.12).multiplyScalar(0.15))).addScaledVector(dir, -kick);
    const grip = pocket.clone().addScaledVector(dir, this.rifle.userData.buttToGrip ?? 0.32);
    this.rifle.position.copy(this.root.worldToLocal(grip.clone()));
    const rootInv = this.root.quaternion.clone().invert();
    this.aimRifle(dir.clone().applyQuaternion(rootInv).normalize(), this.modelDir(0, 1, 0));
    this.root.updateMatrixWorld(true);
    const pole = shoulder.clone().add(toWorld(this.modelDir(-0.8, -1, -0.3)));
    solveArmIK(R, this.bones.RightForeArm, this.bones.RightHand, grip, pole);
    this.leftHandToForeEnd();
  }

  // Left hand onto the fore-end, as far forward as the arm can actually reach.
  leftHandToForeEnd(k = 1) {
    if (k <= 0) return;
    const shoulder = this.bones.LeftArm.getWorldPosition(new THREE.Vector3());
    const reach = this.armLength ?? (this.armLength = shoulder.distanceTo(this.bones.LeftForeArm.getWorldPosition(new THREE.Vector3()))
      + this.bones.LeftForeArm.getWorldPosition(new THREE.Vector3()).distanceTo(this.bones.LeftHand.getWorldPosition(new THREE.Vector3())));
    const foreEnd = new THREE.Vector3();
    for (let t = 0.36; t >= 0.08; t -= 0.02) {
      this.rifle.localToWorld(foreEnd.set(0, -0.035, t));
      if (foreEnd.distanceTo(shoulder) < reach * 0.96) break;
    }
    const pole = shoulder.clone().add(this.modelDir(0.7, -1, -0.25).applyQuaternion(this.root.quaternion));
    if (k < 1) foreEnd.lerp(this.bones.LeftHand.getWorldPosition(new THREE.Vector3()), 1 - k);   // (on its way to it)
    solveArmIK(this.bones.LeftArm, this.bones.LeftForeArm, this.bones.LeftHand, foreEnd, pole);
  }

  // The rifle between the back and the hands. u: 0 slung, 1 in the hands; shoulder: 0 carried, 1
  // at the shoulder (along `dir`, world space). Coming round: the right hand reaches up to where
  // the rifle crosses the shoulder, swings it over and down, sliding to the grip, and the left
  // hand takes the fore-end last. Going back is the same played backward.
  carryRifle(u, { carry = 'port', dir = null, kick = 0, shoulder = 0 } = {}) {
    const { a } = this._v, b = this.bones, R = b.RightArm, rifle = this.rifle;
    if (!R || !b.RightHand) return;
    const ease = (lo, hi) => { const t = THREE.MathUtils.clamp((u - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t); };
    const C = this._carry ??= { p: new THREE.Vector3(), q: new THREE.Quaternion(), hand: new THREE.Vector3(), grip: new THREE.Vector3(), pole: new THREE.Vector3() };
    this.slingRifle();
    C.p.copy(rifle.position); C.q.copy(rifle.quaternion);
    // Where the hands would have it: carried, then at the shoulder.
    b.RightHand.getWorldPosition(C.hand);
    rifle.position.copy(this.root.worldToLocal(a.copy(C.hand)));
    this.aimRifle(this.modelDir(...CARRY_DIRS[carry]), this.modelDir(0, 1, 0));
    if (shoulder > 0 && dir) {
      const shoulderAt = R.getWorldPosition(new THREE.Vector3());
      const grip = shoulderAt.clone().add(this.modelDir(0.07, 0.03, 0.05).multiplyScalar(0.09).applyQuaternion(this.root.quaternion)).addScaledVector(dir, (rifle.userData.buttToGrip ?? 0.32) - kick);
      const q0 = rifle.quaternion.clone();
      this.aimRifle(dir.clone().applyQuaternion(this.root.quaternion.clone().invert()).normalize(), this.modelDir(0, 1, 0));
      rifle.quaternion.slerpQuaternions(q0, rifle.quaternion.clone(), shoulder);
      rifle.position.lerp(this.root.worldToLocal(grip), shoulder);
    }
    const swing = ease(0.3, 1);
    rifle.position.lerpVectors(C.p, rifle.position.clone(), swing);
    rifle.quaternion.slerpQuaternions(C.q, rifle.quaternion.clone(), swing);
    this.root.updateMatrixWorld(true);
    // The right hand: to the rifle at the shoulder, then down it to the grip.
    if (u < 0.999 || shoulder > 0) {
      rifle.localToWorld(C.grip.set(0, 0, 0.46 * (1 - swing)));
      C.hand.lerp(C.grip, ease(0, 0.3));
      const out = R.getWorldPosition(new THREE.Vector3());
      C.pole.copy(out).add(this.modelDir(-0.9, THREE.MathUtils.lerp(0.3, -1, swing), -0.3).applyQuaternion(this.root.quaternion));
      solveArmIK(R, b.RightForeArm, b.RightHand, C.hand, C.pole);
    }
    this.leftHandToForeEnd(ease(0.6, 1));
  }

  // Rifle slung on the right shoulder, muzzle up, scope facing out: guards at ease,
  // or the player with the pistol drawn.
  // Slung across the back: the muzzle up past the right shoulder, the butt at the left hip,
  // the scope facing out. The torso's own frame is taken from the bones (hips to neck, shoulder
  // to shoulder), so it stays on the back when he bends, crouches, kneels or climbs.
  slingRifle() {
    const b = this.bones;
    if (!b.Hips || !b.neck || !b.LeftArm || !b.RightArm || !b.Spine02) return;
    const S = this._sling ??= { hips: new THREE.Vector3(), neck: new THREE.Vector3(), l: new THREE.Vector3(), r: new THREE.Vector3(), chest: new THREE.Vector3(),
      up: new THREE.Vector3(), right: new THREE.Vector3(), back: new THREE.Vector3(), dir: new THREE.Vector3(), inv: new THREE.Quaternion() };
    b.Hips.getWorldPosition(S.hips); b.neck.getWorldPosition(S.neck);
    b.LeftArm.getWorldPosition(S.l); b.RightArm.getWorldPosition(S.r); b.Spine02.getWorldPosition(S.chest);
    S.up.subVectors(S.neck, S.hips).normalize();
    S.right.subVectors(S.r, S.l).normalize();
    S.back.crossVectors(S.right, S.up).normalize();
    // The grip a little left of the spine and low on the back; the rifle lies close against it.
    S.chest.addScaledVector(S.back, 0.15).addScaledVector(S.right, -0.04).addScaledVector(S.up, -0.12);
    S.dir.copy(S.up).addScaledVector(S.right, 0.55).normalize();
    this.root.getWorldQuaternion(S.inv).invert();
    this.rifle.position.copy(this.root.worldToLocal(S.chest));
    this.aimRifle(S.dir.applyQuaternion(S.inv), S.back.applyQuaternion(S.inv));
  }

  muzzleWorld(out = new THREE.Vector3()) {
    return out.copy(this.rifle.userData.muzzle ?? new THREE.Vector3()).applyMatrix4(this.rifle.matrixWorld);
  }
}

// ---------------------------------------------------------------------------------
// Hit zones: invisible capsules/boxes attached to bones, built in the bind pose.

const PROXY_MAT = new THREE.MeshBasicMaterial({ visible: false });

function segment(char, from, to, radius, zone, { box = null } = {}) {
  const A = char.bones[from], B = char.bones[to];
  if (!A || !B) return null;
  const a = A.getWorldPosition(new THREE.Vector3()), b = B.getWorldPosition(new THREE.Vector3());
  const len = Math.max(0.05, a.distanceTo(b));
  const geo = box ? new THREE.BoxGeometry(box[0], len, box[1]) : new THREE.CylinderGeometry(radius, radius, len, 8);
  const mesh = new THREE.Mesh(geo, PROXY_MAT);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  mesh.userData.zone = zone;
  mesh.userData.length = len;
  char.root.add(mesh);
  mesh.updateMatrixWorld(true);
  A.attach(mesh);
  return mesh;
}

// Returns { meshes, frames } where frames.head/torso/pelvis/limbs are the proxy meshes
// (their local frames: y along the bone, z forward), used by the X-ray anatomy.
export function buildHitZones(char, owner) {
  char.root.updateMatrixWorld(true);
  const frames = { limbs: {} };
  frames.pelvis = segment(char, 'Hips', 'Spine01', 0, 'pelvis', { box: [0.36, 0.24] });
  frames.torso = segment(char, 'Spine01', 'neck', 0, 'torso', { box: [0.4, 0.26] });
  frames.head = segment(char, 'neck', 'head_end', 0.115, 'head');
  for (const s of ['Left', 'Right']) {
    frames.limbs[s + 'Arm'] = segment(char, s + 'Arm', s + 'ForeArm', 0.065, 'arm');
    frames.limbs[s + 'ForeArm'] = segment(char, s + 'ForeArm', s + 'Hand', 0.055, 'arm');
    frames.limbs[s + 'UpLeg'] = segment(char, s + 'UpLeg', s + 'Leg', 0.095, 'leg');
    frames.limbs[s + 'Leg'] = segment(char, s + 'Leg', s + 'Foot', 0.07, 'leg');
    frames.limbs[s + 'Foot'] = segment(char, s + 'Foot', s + 'ToeBase', 0.06, 'leg');
  }
  const meshes = [frames.pelvis, frames.torso, frames.head, ...Object.values(frames.limbs)].filter(Boolean);
  for (const m of meshes) m.userData.soldier = owner;
  return { meshes, frames };
}

// ---------------------------------------------------------------------------------
// Two-bone IK (shoulder → elbow → hand) in world space: bend the elbow toward `pole`
// so the hand reaches `target`, then turn the forearm onto it. Runs after the mixer.

const _ik = { s: new THREE.Vector3(), e: new THREE.Vector3(), h: new THREE.Vector3(), q: new THREE.Quaternion(), pq: new THREE.Quaternion(), wq: new THREE.Quaternion() };

function turnBone(bone, from, to) {
  const { q, pq, wq } = _ik;
  q.setFromUnitVectors(from.normalize(), to.normalize());      // world-space delta
  bone.getWorldQuaternion(wq);
  bone.parent.getWorldQuaternion(pq);
  bone.quaternion.copy(pq.invert().multiply(q.multiply(wq)));
  bone.updateMatrixWorld(true);
}

const _UP = new THREE.Vector3(0, 1, 0);
const SOFT = 0.05;   // the share of a limb's length over which its reach eases off
export function solveArmIK(upper, lower, hand, target, pole) {
  if (!upper || !lower || !hand) return;
  const { s, e, h } = _ik;
  upper.getWorldPosition(s);
  lower.getWorldPosition(e);
  hand.getWorldPosition(h);
  const a = s.distanceTo(e), b = e.distanceTo(h);
  const toT = target.clone().sub(s);
  // A soft limit near full stretch: a target at 95% of the limb's length or further is reached
  // less and less (never quite the whole length), instead of the limb snapping straight. Close to
  // straight, a centimetre of reach is many degrees of knee or elbow, and a hard stop there made
  // the joint pop from frame to frame (a foot finding its ground on a slope, a step down).
  const full = a + b, soft = full * SOFT, len = toT.length();
  // (Only where the limb is asked to stretch further than the clip already has it: a leg the clip
  //  holds straight stays straight, or a standing man's feet would hang 2 cm off the ground.)
  const eased = len <= full - soft ? len : full - soft * Math.exp(-(len - (full - soft)) / soft);
  const reach = Math.max(eased, Math.min(len, s.distanceTo(h)));
  const d = THREE.MathUtils.clamp(reach, Math.abs(a - b) + 1e-3, full - 1e-3);
  const dir = toT.normalize();
  // Elbow on the circle where the two bones meet, on the pole side.
  const x = (a * a - b * b + d * d) / (2 * d);
  const y = Math.sqrt(Math.max(0, a * a - x * x));
  const p = pole.clone().sub(s);
  const perp = p.sub(dir.clone().multiplyScalar(p.dot(dir))).normalize();
  const elbow = s.clone().addScaledVector(dir, x).addScaledVector(perp, y);
  turnBone(upper, e.clone().sub(s), elbow.clone().sub(s));
  lower.getWorldPosition(e);
  hand.getWorldPosition(h);
  turnBone(lower, h.clone().sub(e), target.clone().sub(e));
}
