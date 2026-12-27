// The player's walk, jog and sprint, made on his own skeleton from human joint angles (hip, knee and
// ankle through the gait cycle, as gait labs measure them) with each foot locked to the ground while
// it bears weight: heel down, flat, heel up over the ball, off. Left and right are the same stride
// half a cycle apart, the shoulders turn against the hips, the arms swing against the legs.
// Clips made on another rig bend this one's feet wrong: every rig's foot bones rest at other angles.
// Run: node tools/make-gaits.mjs [clip …]   → models-src/anim_player_<clip>.glb
//      then node tools/prepare-models.mjs anim_player_<clip>.glb
// Prints what a stride should be judged by: cycle, stance, knee and thigh ranges, bob, reach.
import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const RIG = 'models-src/player_sniper.glb', N = 40, D = Math.PI / 180;
// Degrees at percent of the cycle, from that foot's heel strike. thigh: from the vertical, + forward;
// knee: bend; ankle: + toes up. stance: share of the cycle on the ground. bob: hips up and down (m),
// low: where in the half cycle they're lowest. lean: trunk, + forward (avatar.js carriage adds a few).
const GAITS = {
  walk: {
    speed: 1.5, stance: 0.62, bob: 0.021, low: 0.06, sway: 0.02, half: 0.055, yaw: 5, list: 3.5, tilt: 4, lean: 3, chest: 6,
    thigh: [0, 28, 8, 24, 18, 15, 30, 2, 42, -11, 52, -21, 60, -18, 70, 6, 80, 22, 89, 30, 95, 30],
    knee: [0, 5, 7, 14, 14, 18, 22, 15, 32, 8, 42, 6, 50, 11, 60, 32, 68, 55, 73, 60, 81, 45, 89, 21, 96, 5],
    ankle: [0, 0, 6, -6, 13, -2, 30, 6, 45, 10, 53, 3, 62, -18, 70, -8, 80, 0, 92, 1],
    arm: [-24, 17], elbow: [14, 36], out: 7, cross: 8, lag: 0.03,
  },
  jog: {
    speed: 3.2, stance: 0.34, bob: 0.036, low: 0.16, sway: 0.01, half: 0.035, yaw: 6, list: 4, tilt: 8, lean: 8, chest: 11,
    thigh: [0, 29, 8, 23, 18, 8, 28, -10, 36, -21, 42, -23, 50, -12, 60, 12, 70, 32, 80, 40, 90, 36],
    knee: [0, 17, 8, 33, 16, 39, 25, 33, 34, 19, 39, 21, 46, 43, 55, 78, 62, 92, 70, 90, 80, 62, 90, 27, 96, 15],
    ankle: [0, 4, 8, 12, 16, 22, 25, 15, 36, -18, 45, -13, 60, 0, 80, 3],
    arm: [-48, 8], elbow: [78, 100], out: 11, cross: 16, lag: 0.02,
  },
  run: {
    speed: 6.2, stance: 0.25, bob: 0.034, low: 0.13, sway: 0.006, half: 0.02, yaw: 8, list: 4, tilt: 12, lean: 16, chest: 15,
    thigh: [0, 34, 8, 23, 16, 4, 23, -15, 28, -25, 34, -28, 42, -18, 52, 9, 62, 36, 72, 56, 80, 60, 90, 48],
    knee: [0, 20, 7, 36, 13, 41, 20, 32, 27, 19, 33, 28, 42, 67, 50, 101, 56, 115, 62, 112, 71, 92, 81, 57, 90, 25, 96, 16],
    ankle: [0, 3, 7, 14, 13, 22, 20, 11, 28, -22, 36, -17, 50, -2, 70, 4],
    arm: [-64, 30], elbow: [82, 108], out: 12, cross: 18, lag: 0.01,
  },
};

// A smooth closed curve through [percent, value, …] (periodic cubic, slopes from the neighbours).
const curve = (keys) => {
  const P = []; for (let i = 0; i < keys.length; i += 2) P.push([keys[i] / 100, keys[i + 1]]);
  const n = P.length, at = i => { const k = Math.floor(i / n); const p = P[i - k * n]; return [p[0] + k, p[1]]; };
  const slope = (i) => { const [x0, y0] = at(i - 1), [x1, y1] = at(i), [x2, y2] = at(i + 1), a = (y1 - y0) / (x1 - x0), b = (y2 - y1) / (x2 - x1);
    return a * b <= 0 ? 0 : (a * (x2 - x1) + b * (x1 - x0)) / (x2 - x0); };
  return (t) => { t -= Math.floor(t); let i = n - 1; for (let k = 0; k < n; k++) if (at(k)[0] <= t) i = k; if (t < P[0][0]) i = -1;
    const [x0, y0] = at(i), [x1, y1] = at(i + 1), h = x1 - x0, u = (t - x0) / h, u2 = u * u, u3 = u2 * u;
    return y0 * (2 * u3 - 3 * u2 + 1) + slope(i) * h * (u3 - 2 * u2 + u) + y1 * (3 * u2 - 2 * u3) + slope(i + 1) * h * (u3 - u2); };
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const AX = V(1, 0, 0), AY = V(0, 1, 0), AZ = V(0, 0, 1);      // model space: left +x, up +y, forward +z
const turn = (axis, deg) => new THREE.Quaternion().setFromAxisAngle(axis, deg * D);
const clamp01 = t => Math.min(1, Math.max(0, t));
const smooth = t => t * t * (3 - 2 * t);
// The rotation that carries a limb lying along `a` with its hinge along `h` to `b`, `k`.
const frame = (d, h) => { const y = d.clone().normalize(), z = V().crossVectors(h, y).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z)); };
const carry = (a, h, b, k) => frame(b, k).multiply(frame(a, h).invert());

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

function skeleton(doc) {
  const bones = {}, build = (n, parent) => { const o = new THREE.Object3D(); o.name = n.getName(); o.position.fromArray(n.getTranslation()); o.quaternion.fromArray(n.getRotation()); o.scale.fromArray(n.getScale()); parent.add(o); bones[o.name] = o; n.listChildren().forEach(c => build(c, o)); };
  const root = new THREE.Object3D(); doc.getRoot().listScenes()[0].listChildren().forEach(n => build(n, root)); root.updateMatrixWorld(true);
  return { root, bones };
}

async function make(name) {
  const g = GAITS[name], doc = await io.read(RIG), { root, bones: B } = skeleton(doc);
  const rest = Object.fromEntries(Object.entries(B).map(([k, b]) => [k, { p: b.getWorldPosition(V()), q: b.getWorldQuaternion(new THREE.Quaternion()) }]));
  const th = curve(g.thigh), kn = curve(g.knee), an = curve(g.ankle);
  const R = {}; for (const s of ['Left', 'Right']) {
    const hip = rest[s + 'UpLeg'].p, knee = rest[s + 'Leg'].p, foot = rest[s + 'Foot'].p, toe = rest[s + 'ToeBase'].p;
    R[s] = { hip, l1: hip.distanceTo(knee), l2: knee.distanceTo(foot), h: foot.y, ball: V(0, toe.y - foot.y, Math.hypot(toe.x - foot.x, toe.z - foot.z)), heel: V(0, -foot.y, -0.055), out: Math.atan2(toe.x - foot.x, toe.z - foot.z) / D };
  }
  // The same leg both sides: the rig's own small left-right differences averaged out of the path.
  const L = { l1: (R.Left.l1 + R.Right.l1) / 2, l2: (R.Left.l2 + R.Right.l2) / 2, h: (R.Left.h + R.Right.h) / 2, bz: (R.Left.ball.z + R.Right.ball.z) / 2, bh: (rest.LeftToeBase.p.y + rest.RightToeBase.p.y) / 2 };
  const pitchAt = t => th(t) - kn(t) + an(t);
  const legAt = t => { const a = th(t) * D, b = (th(t) - kn(t)) * D; return { z: L.l1 * Math.sin(a) + L.l2 * Math.sin(b), y: -L.l1 * Math.cos(a) - L.l2 * Math.cos(b) }; };
  // The foot on the ground: pivots on the heel until flat, then on the ball. `z` is the ankle's place
  // from where it stands flat; the pitch while flat is none.
  const pt = (z, y, deg) => { const c = Math.cos(deg * D), s = Math.sin(deg * D); return { z: z * c - y * s, y: z * s + y * c }; };   // (toes up: forward turns up)
  const planted = (deg) => { const piv = deg > 0 ? { z: -0.055, y: -L.h } : { z: L.bz, y: -(L.h - L.bh) }; const r = pt(piv.z, piv.y, deg);
    return { z: piv.z - r.z, y: L.h + piv.y - r.y }; };
  const flat = (t) => { const p = pitchAt(t); return Math.max(0, p) * (1 - smooth(clamp01((t / g.stance - 0.12) / 0.2))) + Math.min(0, p) * smooth(clamp01((t / g.stance - 0.42) / 0.4)); };
  // Hips: the height at which the leg's own angles put the foot on the ground, over the stance.
  // And the stride: how far the angles carry the foot back while it's down sets the cycle at this speed.
  const down = []; for (let t = 0.02; t < g.stance; t += 0.005) { const f = planted(flat(t)), l = legAt(t); down.push([t, l.z - f.z, f.y - l.y]); }
  const avg = k => down.reduce((x, d) => x + d[k], 0) / down.length, tm = avg(0), zm = avg(1);
  const slope = -down.reduce((x, d) => x + (d[0] - tm) * (d[1] - zm), 0) / down.reduce((x, d) => x + (d[0] - tm) ** 2, 0);
  g.cycle = slope / g.speed;
  const H = avg(2) - (g.drop ?? 0), Z0 = zm + slope * tm;      // (Z0: where the foot is set down, ahead of the hip)
  const hipY = p => H - g.bob * Math.cos(4 * Math.PI * (p - g.low));
  const stanceFoot = t => { const deg = flat(t), f = planted(deg); return { z: Z0 - g.speed * g.cycle * t + f.z, y: f.y, deg }; };
  // In the air the leg's own angles, eased from where the foot left the ground to where it lands.
  const swingRaw = (t) => { const l = legAt(t); return { z: l.z, y: hipY(t) + l.y, deg: pitchAt(t) }; };
  const footAt = (t) => { t -= Math.floor(t); if (t <= g.stance) return stanceFoot(t);
    const u = (t - g.stance) / (1 - g.stance), e = 0.004;
    const a = stanceFoot(g.stance), a1 = stanceFoot(g.stance - e), ra = swingRaw(g.stance), ra1 = swingRaw(g.stance - e), b = stanceFoot(0), b1 = stanceFoot(e), rb = swingRaw(1), rb1 = swingRaw(1 + e), r = swingRaw(t), o = {};
    for (const k of ['z', 'y', 'deg']) { const d0 = a[k] - ra[k], d1 = b[k] - rb[k], W = 0.35, T = (1 - g.stance) * W, v0 = ((a[k] - a1[k]) - (ra[k] - ra1[k])) / e * T, v1 = ((b1[k] - b[k]) - (rb1[k] - rb[k])) / e * T;
      // (each end's difference dies away over a third of the swing: the middle is the leg's own)
      const h = Math.min(1, u / W), j = Math.min(1, (1 - u) / W);
      o[k] = r[k] + d0 * (1 - smooth(h)) + v0 * h * (1 - h) ** 2 + d1 * (1 - smooth(j)) - v1 * j * (1 - j) ** 2; }
    const low = planted(o.deg).y + 0.012 * Math.sin(Math.PI * u); if (o.y < low) o.y = low;       // (never through the ground)
    return o; };

  const keys = {}, stat = { knee: [], thigh: [], hip: [], over: 0 };
  const setWorld = (n, q) => { const b = B[n]; b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); b.updateMatrixWorld(true); };
  const scale = 0.01, hipRest = rest.Hips.p, hipMid = (R.Left.hip.y + R.Right.hip.y) / 2;
  for (let f = 0; f <= N; f++) {
    const p = f / N, s1 = Math.sin(2 * Math.PI * p), c1 = Math.cos(2 * Math.PI * p), out = {};
    // Hips: the leading leg's side forward, the swinging leg's side a little lower, over the standing foot.
    const st = g.stance / 2, side = Math.cos(2 * Math.PI * (p - st));                 // 1 mid-stance on the left
    const pelvis = turn(AY, -g.yaw * c1).multiply(turn(AZ, g.list * Math.cos(2 * Math.PI * (p - st + 0.06)))).multiply(turn(AX, g.tilt));
    setWorld('Hips', pelvis.clone().multiply(rest.Hips.q));
    const want = V(g.sway * side, hipY(p), 0);           // the middle of the hip joints
    B.Hips.position.set(0, 0, 0); B.Hips.updateMatrixWorld(true);
    const m = B.LeftUpLeg.getWorldPosition(V()).add(B.RightUpLeg.getWorldPosition(V())).multiplyScalar(0.5);
    B.Hips.position.copy(want.sub(m).divideScalar(scale)); B.Hips.updateMatrixWorld(true);
    out.HipsT = B.Hips.position.toArray();
    // Legs.
    for (const [s, sign, off] of [['Left', 1, 0], ['Right', -1, 0.5]]) {
      const F = footAt(p + off), r = R[s], hip = B[s + 'UpLeg'].getWorldPosition(V()), ankle = V(sign * g.half, F.y, F.z), d = ankle.clone().sub(hip);
      const max = (r.l1 + r.l2) * 0.9985; if (d.length() > max) { stat.over = Math.max(stat.over, d.length() - max); d.setLength(max); }
      const len = d.length(), hinge = AX.clone().applyQuaternion(turn(AY, sign * 4)), dir = d.clone().normalize(), fwd = V().crossVectors(hinge, dir).negate().normalize();
      if (fwd.z < 0) fwd.negate();
      const ca = (r.l1 * r.l1 + len * len - r.l2 * r.l2) / (2 * r.l1 * len), A = Math.acos(Math.min(1, ca));
      const thigh = dir.clone().multiplyScalar(Math.cos(A)).addScaledVector(fwd, Math.sin(A)), shank = d.clone().addScaledVector(thigh, -r.l1);
      const rt = rest[s + 'Leg'].p.clone().sub(rest[s + 'UpLeg'].p), rs = rest[s + 'Foot'].p.clone().sub(rest[s + 'Leg'].p);
      setWorld(s + 'UpLeg', carry(rt, AX, thigh, hinge).multiply(rest[s + 'UpLeg'].q));
      setWorld(s + 'Leg', carry(rs, AX, shank, hinge).multiply(rest[s + 'Leg'].q));
      // The sole flat in the rig's rest pose; the toes stay down while the heel comes up over them.
      const aim = turn(AY, sign * 6 - r.out), foot = aim.clone().multiply(turn(AX.clone().applyQuaternion(turn(AY, r.out)), -F.deg));
      setWorld(s + 'Foot', foot.clone().multiply(rest[s + 'Foot'].q));
      const t = (p + off) % 1, press = t < g.stance ? 1 : Math.max(0, 1 - (t - g.stance) / 0.1), bend = Math.min(32, Math.max(0, -F.deg)) * smooth(press);
      setWorld(s + 'ToeBase', aim.clone().multiply(turn(AX.clone().applyQuaternion(turn(AY, r.out)), -(F.deg + bend))).multiply(rest[s + 'ToeBase'].q));
      if (f < N && s === 'Left') { stat.knee.push(Math.acos(Math.min(1, thigh.dot(shank.clone().normalize()))) / D); stat.thigh.push(Math.atan2(thigh.z, -thigh.y) / D); }
    }
    if (f < N) stat.hip.push(hipY(p));
    // Trunk: from the hips' turn over to the shoulders' (against it), leaning; the head level, looking ahead.
    const nod = -1.2 * Math.cos(4 * Math.PI * (p - g.low));
    [['Spine02', 0.2], ['Spine01', 0.55], ['Spine', 1]].forEach(([n, k]) => setWorld(n, turn(AY, -g.yaw * c1 * (1 - k) + g.chest * c1 * k).multiply(turn(AZ, g.list * side * (1 - k) * 0.6)).multiply(turn(AX, g.tilt * (1 - k) + (g.lean + nod) * k)).multiply(rest[n].q)));
    setWorld('neck', turn(AY, g.chest * c1 * 0.4).multiply(turn(AX, g.lean * 0.6)).multiply(rest.neck.q));
    setWorld('Head', turn(AY, g.chest * c1 * 0.08).multiply(turn(AX, g.lean * 0.15 - nod * 0.4)).multiply(rest.Head.q));
    // Arms, against the legs: the left furthest back as the left heel lands.
    const chest = turn(AY, g.chest * c1).multiply(turn(AX, g.lean * 0.7));
    for (const [s, sign, off] of [['Left', 1, 0], ['Right', -1, 0.5]]) {
      const ph = 2 * Math.PI * (p + off - g.lag), k = 0.5 - 0.5 * Math.cos(ph), k2 = 0.5 - 0.5 * Math.cos(ph - 0.35);       // (the forearm trails)
      const sw = g.arm[0] + (g.arm[1] - g.arm[0]) * k, el = g.elbow[0] + (g.elbow[1] - g.elbow[0]) * k2;
      setWorld(s + 'Shoulder', chest.clone().multiply(turn(AY, -sign * (2 * k - 1) * g.chest * 0.45)).multiply(rest[s + 'Shoulder'].q));
      const inn = turn(AY, -sign * g.cross * (0.4 + 0.6 * k)), hinge = AX.clone().applyQuaternion(inn);
      const up = V(0, -1, 0).applyQuaternion(turn(AX, -sw)).applyQuaternion(turn(AZ, sign * g.out)), fo = V(0, -1, 0).applyQuaternion(turn(AX, -(sw + el))).applyQuaternion(inn).applyQuaternion(turn(AZ, sign * g.out * 0.4));
      const ra = rest[s + 'ForeArm'].p.clone().sub(rest[s + 'Arm'].p), rf = rest[s + 'Hand'].p.clone().sub(rest[s + 'ForeArm'].p);
      setWorld(s + 'Arm', chest.clone().multiply(carry(ra, AX, up, hinge)).multiply(rest[s + 'Arm'].q));
      setWorld(s + 'ForeArm', chest.clone().multiply(carry(rf, AX, fo, hinge)).multiply(rest[s + 'ForeArm'].q));
      B[s + 'Hand'].quaternion.fromArray(doc.getRoot().listNodes().find(n => n.getName() === s + 'Hand').getRotation());
      B[s + 'Hand'].updateMatrixWorld(true);
    }
    for (const n of BONES) out[n] = B[n].quaternion.toArray();
    for (const [n, v] of Object.entries(out)) { const a = keys[n] ??= []; if (v.length === 4 && a.length && a.at(-1).reduce((x, y, i) => x + y * v[i], 0) < 0) v.forEach((x, i) => v[i] = -x); a.push(v); }
  }
  // Into a file of its own: the skeleton and this one clip.
  const r = doc.getRoot(), buf = r.listBuffers()[0];
  r.listAnimations().forEach(a => a.dispose());
  const anim = doc.createAnimation(name), times = doc.createAccessor().setType('SCALAR').setBuffer(buf).setArray(Float32Array.from({ length: N + 1 }, (_, i) => g.cycle * i / N));
  for (const [n, v] of Object.entries(keys)) {
    const pos = n === 'HipsT', s = doc.createAnimationSampler().setInput(times).setOutput(doc.createAccessor().setType(pos ? 'VEC3' : 'VEC4').setBuffer(buf).setArray(new Float32Array(v.flat())));
    anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(r.listNodes().find(x => x.getName() === (pos ? 'Hips' : n))).setTargetPath(pos ? 'translation' : 'rotation').setSampler(s));
  }
  await io.write(`models-src/anim_player_${name}.glb`, doc);
  const rg = a => `${Math.min(...a).toFixed(0)}..${Math.max(...a).toFixed(0)}`;
  console.log(`${name}: ${g.speed} m/s, cycle ${g.cycle.toFixed(2)} s, step ${(g.speed * g.cycle / 2).toFixed(2)} m; knee ${rg(stat.knee)}, thigh ${rg(stat.thigh)}, hips ${Math.min(...stat.hip).toFixed(3)}..${Math.max(...stat.hip).toFixed(3)} (rest ${hipMid.toFixed(3)}), out of reach by ${(stat.over * 100).toFixed(1)} cm, foot set down ${Z0.toFixed(2)} m ahead, leaves ${(g.speed * g.cycle * g.stance - Z0 - planted(flat(g.stance)).z).toFixed(2)} m behind; heights asked ${down.filter((_, i) => i % 12 === 0).map(d => d[2].toFixed(3)).join(' ')}`);
}
const BONES = ['Hips', 'Spine02', 'Spine01', 'Spine', 'neck', 'Head', ...['Left', 'Right'].flatMap(s => ['UpLeg', 'Leg', 'Foot', 'ToeBase', 'Shoulder', 'Arm', 'ForeArm', 'Hand'].map(b => s + b))];
for (const n of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(GAITS)) await make(n);
