// The player's walk, jog, sprint and crouched walk, from recordings of real people put onto his own skeleton.
// Run: node tools/mocap-gaits.mjs <folder with the takes below> [clip …]   → models-src/anim_player_<clip>.glb
//      then node tools/prepare-models.mjs anim_player_<clip>.glb
// Takes: CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), free for any use,
// and Quaternius' Universal Animation Library (CC0; UAL1.glb), whose loops stay in place: `speed` is
// what its feet do on the ground, before scaling to his legs.
// Not a copy of joint angles, which bends his feet wrong (every rig's bones rest at other angles):
// the limbs are set from where the recorded joints are, scaled to his legs, the soles from how the
// recorded feet turned since standing flat, and a foot that bears weight stays where it is.
// Prints what a stride should be judged by.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { BVHLoader } from 'three/addons/loaders/BVHLoader.js';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const RIG = 'models-src/player_sniper.glb', FPS = 60, D = Math.PI / 180;
// from/to: the part of the take (s) to find a stride in. min/max: how long a stride may be (s).
// warp: the steps made longer or shorter for the speed the game needs (the feet's reach, nothing else).
// lean: the trunk tipped this much further forward (degrees). apart: each foot this much further out (m): his hips are wider.
// low/back: the hips this much lower and further back (m), the legs bending to it; tilt: the pelvis tipped forward (degrees).
// (The crouch is the recorded walk bent low: a recorded sneak does 0.6 m/s, he does 1.8. characters.js lowerBody sinks him the last 10 cm.)
const CLIPS = {
  walk: { take: '02_01', from: 0.1, to: 2.8, min: 0.8, max: 1.4, warp: 1.2, lean: 4, apart: 0.018 },
  jog: { take: '09_01', from: 0.05, to: 1.2, min: 0.45, max: 0.85, apart: 0.01 },
  run: { take: 'UAL1.glb', loop: 'Sprint_Loop', warp: 0.8, lean: -11, apart: 0.005 },
  crouch: { take: '02_01', from: 0.1, to: 2.8, min: 0.8, max: 1.4, warp: 1.25, lean: 46, tilt: 14, low: 0.15, back: 0.07, apart: 0.055 },
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const AX = V(1, 0, 0), AY = V(0, 1, 0), SIDES = ['Left', 'Right'];      // model space: left +x, up +y, forward +z
const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const frame = (d, h) => { const y = d.clone().normalize(), z = V().crossVectors(h, y).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z)); };
const carry = (a, h, b, k) => frame(b, k).multiply(frame(a, h).invert());   // turns a limb along `a`, hinge `h`, to lie along `b`, hinge `k`
const JOINTS = ['Hips', 'LowerBack', 'Spine', 'Spine1', 'Neck', 'Head', ...SIDES.flatMap(s => ['UpLeg', 'Leg', 'Foot', 'ToeBase', 'Shoulder', 'Arm', 'ForeArm', 'Hand'].map(b => s + b))];
const BONES = ['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head', ...SIDES.flatMap(s => ['UpLeg', 'Leg', 'Foot', 'ToeBase', 'Shoulder', 'Arm', 'ForeArm', 'Hand'].map(b => s + b))];
const TRUNK = { Spine02: ['LowerBack', 0.3], Spine01: ['Spine', 0.65], Spine: ['Spine1', 1], neck: ['Neck', 0.6], Head: ['Head', 0.15] };

const [dir, ...only] = process.argv.slice(2), io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

// The take: every joint's place and turn (since the T-pose it starts with), walking toward +z.
async function record(c) {
  if (c.loop) return library(c);
  const { skeleton: sk, clip } = new BVHLoader().parse(readFileSync(`${dir}/${c.take}.bvh`, 'utf8'));
  const root = new THREE.Object3D(), by = Object.fromEntries(sk.bones.map(b => [b.name, b])), mixer = new THREE.AnimationMixer(sk.bones[0]);
  root.add(sk.bones[0]); mixer.clipAction(clip).play();
  const pose = t => { mixer.setTime(t); root.updateMatrixWorld(true); return Object.fromEntries(JOINTS.map(n => [n, { p: by[n].getWorldPosition(V()), q: by[n].getWorldQuaternion(Q()) }])); };
  const T = pose(0), fr = []; for (let t = c.from; t <= Math.min(c.to, clip.duration - 0.02); t += 1 / FPS) fr.push(pose(t));
  // The T-pose turned to face +z, and the walk with it to go that way.
  const face = q => { const l = T.LeftUpLeg.p.clone().sub(T.RightUpLeg.p); return Math.atan2(-l.z, l.x); };
  const ft = Q().setFromAxisAngle(AY, -face()), go = fr.at(-1).Hips.p.clone().sub(fr[0].Hips.p), fw = Q().setFromAxisAngle(AY, -Math.atan2(go.x, go.z));
  for (const j of Object.values(T)) { j.p.applyQuaternion(ft); j.q.premultiply(ft); }
  for (const f of fr) for (const [n, j] of Object.entries(f)) { j.p.applyQuaternion(fw); j.q.premultiply(fw).multiply(T[n].q.clone().invert()); }
  return { T, fr };
}

// The same from a loop of the library's: its own names, played twice over, its missing travel put back.
const UAL = { Hips: 'pelvis', LowerBack: 'spine_01', Spine: 'spine_02', Spine1: 'spine_03', Neck: 'neck_01', Head: 'Head', ...Object.fromEntries(SIDES.flatMap(s => Object.entries({ UpLeg: 'thigh', Leg: 'calf', Foot: 'foot', ToeBase: 'ball', Shoulder: 'clavicle', Arm: 'upperarm', ForeArm: 'lowerarm', Hand: 'hand' }).map(([a, b]) => [s + a, `${b}_${s[0].toLowerCase()}`]))) };
async function library(c) {
  const doc = await io.read(`${dir}/${c.take}`), root = new THREE.Object3D(), by = {}, of = new Map();
  const build = (n, parent) => { const o = new THREE.Object3D(); o.position.fromArray(n.getTranslation()); o.quaternion.fromArray(n.getRotation()); o.scale.fromArray(n.getScale()); parent.add(o); by[n.getName()] ??= o; of.set(n, o); n.listChildren().forEach(k => build(k, o)); };
  doc.getRoot().listScenes()[0].listChildren().forEach(n => build(n, root));
  const pose = () => { root.updateMatrixWorld(true); return Object.fromEntries(JOINTS.map(n => [n, { p: by[UAL[n]].getWorldPosition(V()), q: by[UAL[n]].getWorldQuaternion(Q()) }])); };
  const T = pose(), anim = doc.getRoot().listAnimations().find(x => x.getName() === c.loop);
  const clip = new THREE.AnimationClip('', -1, anim.listChannels().filter(x => x.getTargetPath() !== 'scale').map(x => { const q = x.getTargetPath() === 'rotation', m = x.getSampler(); return new (q ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack)(`${of.get(x.getTargetNode()).uuid}.${q ? 'quaternion' : 'position'}`, [...m.getInput().getArray()], [...m.getOutput().getArray()]); }));
  const mixer = new THREE.AnimationMixer(root); mixer.clipAction(clip).play();
  const L = Math.round(clip.duration * FPS), one = Array.from({ length: L }, (_, i) => { mixer.setTime(clip.duration * i / L); const f = pose(); for (const [n, j] of Object.entries(f)) j.q.multiply(T[n].q.clone().invert()); return f; });
  // Its speed: how fast the lowest ball of a foot goes back.
  const back = []; for (const s of SIDES) { const y = i => one[(i + L) % L][s + 'ToeBase'].p, lo = Math.min(...one.map(f => f[s + 'ToeBase'].p.y)); for (let i = 0; i < L; i++) if (y(i).y < lo + 0.03) back.push((y(i - 1).z - y(i + 1).z) * FPS / 2); }
  back.sort((x, y) => x - y); const speed = back[back.length >> 1];
  const fr = Array.from({ length: L + 3 }, (_, i) => Object.fromEntries(Object.entries(one[i % L]).map(([n, j]) => [n, { p: j.p.clone().add(V(0, 0, speed * i / FPS)), q: j.q.clone() }])));
  return { T, fr, stride: { e: 0, a: 1, L } };
}

async function make(name) {
  const c = CLIPS[name], { T, fr, stride } = await record(c), doc = await io.read(RIG), B = {}, top = new THREE.Object3D();
  const build = (n, parent) => { const o = new THREE.Object3D(); o.position.fromArray(n.getTranslation()); o.quaternion.fromArray(n.getRotation()); o.scale.fromArray(n.getScale()); parent.add(o); B[n.getName()] = o; n.listChildren().forEach(k => build(k, o)); };
  doc.getRoot().listScenes()[0].listChildren().forEach(n => build(n, top)); top.updateMatrixWorld(true);
  const rest = Object.fromEntries(Object.entries(B).map(([k, b]) => [k, { p: b.getWorldPosition(V()), q: b.getWorldQuaternion(Q()), l: b.quaternion.clone() }]));
  const leg = P => SIDES.reduce((x, s) => x + P[s + 'UpLeg'].p.distanceTo(P[s + 'Leg'].p) + P[s + 'Leg'].p.distanceTo(P[s + 'Foot'].p), 0) / 2, k = leg(rest) / leg(T);
  for (const P of [...fr, T]) for (const j of Object.values(P)) j.p.multiplyScalar(k);

  // One stride: the two moments, a stride apart, most alike in pose and in movement.
  const rel = (f, n) => f[n].p.clone().sub(f.Hips.p), W = JOINTS.filter(n => /Leg|Foot|Arm|Hand|Head/.test(n)); let best = stride ?? null;
  if (!best) for (let a = 1; a < fr.length; a++) for (let L = Math.round(c.min * FPS); L <= c.max * FPS && a + L < fr.length - 1; L++) {
    let e = 0; for (const n of W) { const p = rel(fr[a], n), q = rel(fr[a + L], n); e += p.distanceTo(q) + 0.15 * FPS * rel(fr[a + 1], n).sub(rel(fr[a - 1], n)).sub(rel(fr[a + L + 1], n)).add(rel(fr[a + L - 1], n)).length() / 2; }
    if (!best || e < best.e) best = { e, a, L };
  }
  const { a, L } = best, dur = L / FPS, warp = c.warp ?? 1, go = fr[a + L].Hips.p.clone().sub(fr[a].Hips.p), speed = Math.hypot(go.x, go.z) / dur * warp;
  // In place, straight ahead, its end joined to its start: what differs is spread over the stride.
  const mean = Array.from({ length: L }, (_, i) => fr[a + i].Hips.p.x - go.x * i / L).reduce((x, y) => x + y, 0) / L;
  const S = Array.from({ length: L }, (_, i) => Object.fromEntries(JOINTS.map(n => {
    const A = fr[a][n], Z = fr[a + L][n], u = i / L, d = A.p.clone().add(go).sub(Z.p).multiplyScalar(u), dq = A.q.clone().multiply(Z.q.clone().invert());
    const p = fr[a + i][n].p.clone().add(d); p.x -= mean + go.x * u; p.z -= fr[a].Hips.p.z + go.z * u; return [n, { p, q: Q().slerp(dq, u).multiply(fr[a + i][n].q) }]; })));

  const mid = S.reduce((x, P) => x + P.LeftUpLeg.p.z + P.RightUpLeg.p.z, 0) / 2 / L;
  for (const P of S) for (const s of SIDES) { const p = P[s + 'Foot'].p; p.z = mid + (p.z - mid) * warp; p.x += (s === 'Left' ? 1 : -1) * (c.apart ?? 0); }

  // His feet: the recorded ankle, his own sole under it. Sole points: heel and ball, from the ankle at rest.
  const sole = {}, foot = {}, ball = {};
  for (const s of SIDES) {
    const f = rest[s + 'Foot'].p, t = rest[s + 'ToeBase'].p, tf = T[s + 'Foot'].p, tt = T[s + 'ToeBase'].p;
    const yaw = Q().setFromAxisAngle(AY, Math.atan2(tt.x - tf.x, tt.z - tf.z) - Math.atan2(t.x - f.x, t.z - f.z));
    ball[s] = V(t.x - f.x, -f.y, t.z - f.z); const back = ball[s].clone().setY(0).setLength(-0.055).setY(-f.y);
    sole[s] = S.map(P => P[s + 'Foot'].q.clone().multiply(yaw));
    foot[s] = S.map((P, i) => { const q = sole[s][i], h = back.clone().applyQuaternion(q), b = ball[s].clone().applyQuaternion(q); return { p: P[s + 'Foot'].p.clone(), low: Math.min(h.y, b.y), toe: b.y <= h.y, h, b }; });
  }
  // The ground is where the soles lie longest; a sole near it, moving back with it, bears weight.
  const heights = SIDES.flatMap(s => foot[s].map(f => f.p.y + f.low)).sort((x, y) => x - y), ground = heights[Math.round(heights.length * (c.take === '02_01' ? 0.3 : 0.1))];
  const stat = {};
  for (const s of SIDES) {
    const F = foot[s], at = i => F[(i + L) % L], pt = i => at(i).p.z + (at(i).toe ? at(i).b.z : at(i).h.z);
    F.forEach(f => { f.p.y -= ground; });
    const down = F.map((f, i) => f.p.y + f.low < 0.035 && Math.abs((at(i + 1).p.z + at(i + 1).b.z - at(i - 1).p.z - at(i - 1).b.z) * FPS / 2 + speed) < speed * 0.45);
    // (one unbroken stretch a stride: the longest)
    let run = null; for (let i = 0; i < L; i++) if (down[i] && !down[(i + L - 1) % L]) { let n = 0; while (n < L && down[(i + n) % L]) n++; if (!run || n > run.n) run = { i, n }; }
    stat[s] = run;
    // Weight on it: the ball keeps its place on the ground and the sole doesn't sink or float; eased in and out.
    const held = Array.from({ length: run.n }, (_, j) => { const f = at(run.i + j); return { z: f.p.z + f.b.z + speed * j / FPS, x: f.p.x + f.b.x }; }), avg = q => held.reduce((x, m) => x + m[q], 0) / run.n, bz = avg('z'), bx = avg('x');
    for (let j = -7; j < run.n + 7; j++) { const f = at(run.i + j), w = smooth(Math.min((j + 7) / 7, (run.n + 6 - j) / 7)); f.w = Math.max(f.w ?? 0, w); f.to = V(bx - f.b.x, -f.low, bz - speed * j / FPS - f.b.z); }
    F.forEach(f => { if (f.w) f.p.lerp(f.to, f.w); f.p.y = Math.max(f.p.y, -f.low); });
  }

  // From the left heel's landing, so the paces change in step.
  const first = stat.Left.i, keys = {}, seen = { knee: [], hip: [], over: 0 };
  const setWorld = (n, q) => { const b = B[n]; b.quaternion.copy(b.parent.getWorldQuaternion(Q()).invert().multiply(q)); b.updateMatrixWorld(true); };
  const hinge = (u, l, side) => { const x = V().crossVectors(u, l), bend = x.length() / (u.length() * l.length()); return side.clone().lerp(x.normalize(), smooth((bend - 0.1) / 0.3)).normalize(); };   // (a straight limb has none of its own)
  for (let i = 0; i <= L; i++) {
    const n = (first + i) % L, P = S[n], out = {};
    setWorld('Hips', Q().setFromAxisAngle(AX, (c.tilt ?? 0) * D).multiply(P.Hips.q).multiply(rest.Hips.q));
    const want = P.LeftUpLeg.p.clone().add(P.RightUpLeg.p).multiplyScalar(0.5); want.y -= ground + (c.low ?? 0); want.z -= c.back ?? 0;
    B.Hips.position.set(0, 0, 0); B.Hips.updateMatrixWorld(true);
    B.Hips.position.copy(want.sub(B.LeftUpLeg.getWorldPosition(V()).add(B.RightUpLeg.getWorldPosition(V())).multiplyScalar(0.5)).divideScalar(0.01)); B.Hips.updateMatrixWorld(true);
    for (const s of SIDES) {
      const pelvisX = AX.clone().applyQuaternion(P.Hips.q), hip = B[s + 'UpLeg'].getWorldPosition(V()), d = foot[s][n].p.clone().sub(hip);
      const rt = rest[s + 'Leg'].p.clone().sub(rest[s + 'UpLeg'].p), rs = rest[s + 'Foot'].p.clone().sub(rest[s + 'Leg'].p), l1 = rt.length(), l2 = rs.length(), max = (l1 + l2) * 0.998;
      if (d.length() > max) { seen.over = Math.max(seen.over, d.length() - max); d.setLength(max); }
      const h = hinge(P[s + 'Leg'].p.clone().sub(P[s + 'UpLeg'].p), P[s + 'Foot'].p.clone().sub(P[s + 'Leg'].p), pelvisX), len = d.length(), dir2 = d.clone().normalize(), fwd = V().crossVectors(dir2, h).normalize(), A = Math.acos(Math.min(1, (l1 * l1 + len * len - l2 * l2) / (2 * l1 * len)));
      if (fwd.dot(AX.clone().applyQuaternion(P.Hips.q).cross(AY)) < 0) fwd.negate();
      const side = V().crossVectors(fwd, dir2).normalize(); if (side.x < 0) side.negate();
      const thigh = dir2.clone().multiplyScalar(Math.cos(A)).addScaledVector(fwd, Math.sin(A)), shank = d.clone().addScaledVector(thigh, -l1);
      setWorld(s + 'UpLeg', carry(rt, AX, thigh, side).multiply(rest[s + 'UpLeg'].q)); setWorld(s + 'Leg', carry(rs, AX, shank, side).multiply(rest[s + 'Leg'].q));
      setWorld(s + 'Foot', sole[s][n].clone().multiply(rest[s + 'Foot'].q));
      // The toes lie flat while the heel comes up over them.
      const q = sole[s][n], tip = V(0, 0, 1).applyQuaternion(q), pitch = Math.asin(Math.max(-1, Math.min(1, tip.y))), bend = Math.min(35 * D, Math.max(0, -pitch)) * smooth(foot[s][n].w ?? 0);
      setWorld(s + 'ToeBase', Q().setFromAxisAngle(AX.clone().applyQuaternion(q).normalize(), -bend).multiply(q).multiply(rest[s + 'ToeBase'].q));
      if (i < L && s === 'Left') seen.knee.push(thigh.angleTo(shank) / D);
    }
    if (i < L) seen.hip.push(B.Hips.getWorldPosition(V()).y);
    const tip = u => Q().setFromAxisAngle(AX, (c.lean ?? 0) * u * D), chest = tip(1).multiply(P.Spine1.q);
    for (const [b, [j, u]] of Object.entries(TRUNK)) setWorld(b, tip(u).multiply(P[j].q).multiply(rest[b].q));
    for (const s of SIDES) {
      const across = p => p[s + 'Arm'].p.clone().sub(p[s + 'Shoulder'].p);
      setWorld(s + 'Shoulder', Q().setFromUnitVectors(across(T).applyQuaternion(chest).normalize(), across(P).applyQuaternion(tip(1)).normalize()).multiply(chest).multiply(rest[s + 'Shoulder'].q));
      const up = P[s + 'ForeArm'].p.clone().sub(P[s + 'Arm'].p).applyQuaternion(tip(1)), fo = P[s + 'Hand'].p.clone().sub(P[s + 'ForeArm'].p).applyQuaternion(tip(1)), h = hinge(fo, up, AX.clone().applyQuaternion(chest));
      const ra = rest[s + 'ForeArm'].p.clone().sub(rest[s + 'Arm'].p), rf = rest[s + 'Hand'].p.clone().sub(rest[s + 'ForeArm'].p);
      setWorld(s + 'Arm', carry(ra, AX, up, h).multiply(rest[s + 'Arm'].q)); setWorld(s + 'ForeArm', carry(rf, AX, fo, h).multiply(rest[s + 'ForeArm'].q));
      B[s + 'Hand'].quaternion.copy(rest[s + 'Hand'].l); B[s + 'Hand'].updateMatrixWorld(true);
    }
    out.HipsT = B.Hips.position.toArray(); for (const b of BONES) out[b] = B[b].quaternion.toArray();
    for (const [b, v] of Object.entries(out)) { const t = keys[b] ??= []; if (v.length === 4 && t.length && t.at(-1).reduce((x, y, j) => x + y * v[j], 0) < 0) v.forEach((x, j) => { v[j] = -x; }); t.push(v); }
  }
  // Into a file of its own: the skeleton and this one clip.
  const r = doc.getRoot(), buf = r.listBuffers()[0], acc = (type, arr) => doc.createAccessor().setType(type).setBuffer(buf).setArray(Float32Array.from(arr));
  r.listAnimations().forEach(x => x.dispose());
  const anim = doc.createAnimation(name), times = acc('SCALAR', keys.Hips.map((_, i) => i / FPS));
  for (const [b, v] of Object.entries(keys)) {
    const pos = b === 'HipsT', s = doc.createAnimationSampler().setInput(times).setOutput(acc(pos ? 'VEC3' : 'VEC4', v.flat()));
    anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(r.listNodes().find(x => x.getName() === (pos ? 'Hips' : b))).setTargetPath(pos ? 'translation' : 'rotation').setSampler(s));
  }
  await io.write(`models-src/anim_player_${name}.glb`, doc);
  const rg = (x, n = 0) => `${Math.min(...x).toFixed(n)}..${Math.max(...x).toFixed(n)}`;
  console.log(`${name}: ${speed.toFixed(2)} m/s, stride ${dur.toFixed(2)} s, legs x${k.toFixed(4)}, join ${best.e.toFixed(2)}; on the ground L ${(stat.Left.n / L).toFixed(2)} R ${(stat.Right.n / L).toFixed(2)}, right lands at ${(((stat.Right.i - first + L) % L) / L).toFixed(2)}; knee ${rg(seen.knee)}, hips ${rg(seen.hip, 3)}, reach over ${(seen.over * 100).toFixed(1)} cm`);
}
for (const n of only.length ? only : Object.keys(CLIPS)) await make(n);
