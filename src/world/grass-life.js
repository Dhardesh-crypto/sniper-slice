// What moves the grass: gusts you can see, light that follows a blade as it bends, and grass that
// gives way underfoot. One set of numbers and one piece of shader for all the grass (vegetation.js:
// the thick grass round you, the tufts and tall patches beyond; ecotope-view.js: a site's own).
//   gusts   bands of stronger and weaker wind, read from a small repeating picture that slides
//           downwind. They used to be one sine wave 250 m long that always crossed the map the same
//           way, whatever the wind did: the 80 m of grass you see rose and sank as one carpet
//           (2 Jan 2027). Only the grass has gusts: the wind that pushes a bullet is world.wind,
//           and the grass leans with its strength and its direction, so it still tells you both.
//   light   a blade standing across the sun's rays takes more light than one lying along them, and a
//           bent one shows its pale side; a tip against the sun glows. All of it multiplies the
//           sun's own share after its shadow, so grass in the shade gets none of it.
//   tread   a 51 m map round you of which way the grass is pushed and how flat it lies (kept apart:
//           blades pushed left and right of a boot would cancel out just where it stands). You and the men
//           near you press it down; it comes up again in its own time. Only the look: what hides
//           you is inTallGrass, which doesn't ask.
import * as THREE from 'three';
import { fbm } from './noise.js';
import { heightAt } from './terrain.js';

export const GRASS = {
  bend: 0.045,      // m a blade's tip (at 0.55 m) leans per m/s of wind, in an ordinary moment
  gust: 1.0,        // how much gusts and lulls differ from that (0: a steady wind)
  speed: 1.6,       // gusts cross the field this many times as fast as the wind at your height
  flutter: 0.0035,  // m the tips tremble per m/s
  sheen: 1.6,       // how much paler a gust turns the blades it bends
  glow: 0.9,        // tips against the sun
  tread: 1,         // how flat a boot presses it
  rise: 3.5,        // s for pressed grass to come most of the way up
};

// The gusts' picture: GRAIN m to a texel, longer across the wind than along it; read twice, at two
// sizes and speeds, so the pattern never comes round the same.
const TEX = 64, GRAIN = [1.7, 4.5], TILE = [TEX * GRAIN[0], TEX * GRAIN[1]];
// The tread map.
const N = 256, CELL = 0.2, FIELD = N * CELL, REACH = 24;

const gusts = () => {
  const v = new Float32Array(TEX * TEX), d = new Uint8Array(TEX * TEX);
  // (made to repeat: four copies of the noise, cross-faded over the tile)
  const n = (x, y) => fbm(x * 0.17 + 40, y * 0.17 + 40, 2);
  for (let j = 0; j < TEX; j++) for (let i = 0; i < TEX; i++) {
    const u = i / TEX, w = j / TEX;
    v[j * TEX + i] = (n(i, j) * (1 - u) + n(i - TEX, j) * u) * (1 - w) + (n(i, j - TEX) * (1 - u) + n(i - TEX, j - TEX) * u) * w;
  }
  // (spread evenly from lull to gust: a texel's place in the order is its strength)
  [...v.keys()].sort((a, b) => v[a] - v[b]).forEach((k, i) => { d[k] = i / (TEX * TEX - 1) * 255; });
  const t = new THREE.DataTexture(d, TEX, TEX, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
};

const push = new Float32Array(N * N * 2), flat = new Float32Array(N * N), bytes = new Uint8Array(N * N * 4), rest = new Float32Array(N * N);
for (let i = 0; i < N * N; i++) { rest[i] = 0.6 + 0.8 * (((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1); bytes[i * 4] = bytes[i * 4 + 1] = 128; }   // (each bit of ground in its own time)
const treadTex = new THREE.DataTexture(bytes, N, N, THREE.RGBAFormat);
treadTex.wrapS = treadTex.wrapT = THREE.RepeatWrapping; treadTex.magFilter = treadTex.minFilter = THREE.LinearFilter; treadTex.needsUpdate = true;

const uniforms = {
  uGusts: { value: null }, uAxis: { value: new THREE.Vector2(1, 0) }, uRun: { value: new THREE.Vector2() },
  uBlow: { value: new THREE.Vector4() }, uShine: { value: new THREE.Vector2() }, uToSun: { value: new THREE.Vector3(0, 1, 0) },
  uTread: { value: treadTex }, uHere: { value: new THREE.Vector2(1e6, 1e6) },
};

// Patch a grass material's shader. `root`: glsl for where the tuft stands (x, z); `scale`: how much
// `transformed` was scaled already. Gives the glsl to put after it.
export function grassLife(shader, { root, scale = '1.0' }) {
  uniforms.uGusts.value ??= gusts();
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = `uniform sampler2D uGusts, uTread; uniform vec2 uAxis, uRun, uShine, uHere; uniform vec4 uBlow; uniform vec3 uToSun; varying vec3 vSun;\n` + shader.vertexShader;
  shader.fragmentShader = 'varying vec3 vSun;\n' + shader.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.directDiffuse *= vSun;');
  return /* glsl */`
      {
        vec2 gr = ${root}, along = vec2(dot(gr, uAxis), dot(gr, vec2(-uAxis.y, uAxis.x)));
        float g1 = texture2D(uGusts, vec2(along.x - uRun.x, along.y) / vec2(${TILE.map(v => v.toFixed(1))})).r;
        float g2 = texture2D(uGusts, vec2(along.x - uRun.y, along.y + 31.0) / vec2(${TILE.map(v => (v * 0.41).toFixed(1))})).r;
        float gust = smoothstep(0.12, 0.88, 0.68 * g1 + 0.32 * g2);
        // (how hard it blows here: on average as hard as the wind itself)
        float blow = mix(1.0, 0.1 + 1.8 * gust, uBlow.z);
        float up = position.y / 0.55, h2 = min(up * up, 4.0);
        vec3 tread = texture2D(uTread, gr / ${FIELD.toFixed(1)}).rgb;
        float flat_ = tread.b * (1.0 - smoothstep(${(REACH - 5).toFixed(1)}, ${REACH.toFixed(1)}, length(gr - uHere)));
        vec2 tr = (tread.rg * 255.0 - 128.0) / 127.0 * flat_;
        // A blade gives less the further it is over, and its tip comes down as it goes.
        vec2 lean = uBlow.xy * blow * (1.0 - 0.8 * flat_);
        lean /= 1.0 + length(lean) * 1.1;
        float tw = uTime * 5.3 + dot(gr, vec2(3.7, 2.9)) + position.x * 11.0 + position.z * 9.0;
        vec2 off = lean * h2 + uBlow.w * (0.35 + blow) * (1.0 - flat_) * h2 * vec2(sin(tw), cos(tw * 0.83));
        off += tr * position.y * 1.1;
        // (as long as it was: what it goes sideways it loses in height, and never quite to the ground)
        float far = length(off), most = 0.85 * max(position.y, 0.0);
        off *= min(1.0, most / max(far, 1e-4)); far = min(far, most);
        transformed.xz += off * (${scale});
        transformed.y -= (position.y - sqrt(max(0.0, position.y * position.y - far * far))) * (${scale});
        // The light: across the sun's rays or along them, now and as it stood in an ordinary wind.
        vec3 T = normalize(vec3(off.x * 2.0, max(0.12, position.y), off.y * 2.0)), T0 = normalize(vec3(uBlow.x * h2 * 2.0, max(0.12, position.y), uBlow.y * h2 * 2.0));
        float s = sqrt(max(0.0, 1.0 - pow(dot(T, uToSun), 2.0))), s0 = sqrt(max(0.0, 1.0 - pow(dot(T0, uToSun), 2.0)));
        float tip = smoothstep(0.0, 0.55, up), wind01 = smoothstep(0.3, 2.5, length(uWind));
        vec2 look = normalize(gr - cameraPosition.xz + 1e-4);
        float back = pow(max(0.0, dot(look, normalize(uToSun.xz + 1e-4))), 3.0) * (1.0 - uToSun.y);
        vSun = vec3(mix(1.0, sqrt(clamp((s + 0.35) / (s0 + 0.35), 0.5, 1.6)), tip) * max(0.3, 1.0 + uShine.x * (gust - 0.42) * tip * wind01 * uBlow.z * (1.0 - flat_)));
        vSun *= 1.0 + uShine.y * back * tip * tip * vec3(1.0, 0.86, 0.52);
      }`;
}

// (A tuft goes over whole, by where its root is, so the reach is a little wider than the man.)
// Push the grass over along a→b (a body lying, or one step: a = b), `r` m to each side, away from it.
function press(ax, az, bx, bz, r, k) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
  for (let j = Math.floor((Math.min(az, bz) - r) / CELL); j <= (Math.max(az, bz) + r) / CELL; j++) {
    for (let i = Math.floor((Math.min(ax, bx) - r) / CELL); i <= (Math.max(ax, bx) + r) / CELL; i++) {
      const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL, t = L2 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2)) : 0;
      let ox = x - ax - dx * t, oz = z - az - dz * t; const d = Math.hypot(ox, oz);
      if (d > r) continue;
      const a = k * Math.min(1, 1.8 * (1 - d / r)), at = ((j % N) + N) % N * N + ((i % N) + N) % N;
      if (a <= flat[at]) continue;
      if (d > 0.02) { push[at * 2] = ox / d; push[at * 2 + 1] = oz / d; }
      flat[at] += (a - flat[at]) * 0.5; live = true;
    }
  }
}

let live = false, dirty = false, wait = 0;   // live: some grass is down; dirty: the map on the chip still says so
const onGround = (p) => Math.abs(p.y - heightAt(p.x, p.z)) < 0.4;   // (not on a floor, a roof or a wall)

// Every frame, from world.tick: `w` the world, `me` the player (or nobody yet).
export function tickGrass(w, dt, me) {
  const a = w.windAngle, v = w.windSpeed, U = uniforms;
  U.uAxis.value.set(Math.cos(a), Math.sin(a));
  U.uRun.value.set((U.uRun.value.x + v * GRASS.speed * dt) % TILE[0], (U.uRun.value.y + v * GRASS.speed * 1.35 * dt) % (TILE[0] * 0.41));
  U.uBlow.value.set(w.wind.x * GRASS.bend, w.wind.z * GRASS.bend, GRASS.gust, v * GRASS.flutter);
  U.uShine.value.set(GRASS.sheen, GRASS.glow);
  U.uToSun.value.copy(w.sunDir);

  const c = me?.pos ?? w.viewer;
  if (!c) return;
  U.uHere.value.set(c.x, c.z);
  if ((wait += dt) < 1 / 30) return;         // (thirty times a second is plenty)
  const step = Math.min(0.2, wait); wait = 0;
  if (live) {
    live = false;
    for (let i = 0; i < N * N; i++) {
      if (flat[i] === 0) continue;
      flat[i] = flat[i] > 0.01 ? flat[i] * Math.exp(-step / (GRASS.rise * rest[i])) : 0; live = true;
    }
  }
  const K = 0.9 * GRASS.tread;
  if (me && !me.dead && me.grounded !== false && onGround(c)) {
    const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
    if (me.stance === 'prone') press(c.x - fx * 0.8, c.z - fz * 0.8, c.x + fx * 0.7, c.z + fz * 0.7, 0.8, K);
    else press(c.x, c.z, c.x, c.z, me.stance === 'crouch' ? 0.8 : 0.7, K);
  }
  for (const s of w.soldiers) {
    const p = s.root.position;
    if (!s.root.visible || (p.x - c.x) ** 2 + (p.z - c.z) ** 2 > REACH * REACH || !onGround(p)) continue;
    press(p.x, p.z, p.x, p.z, s.alive ? 0.7 : 0.9, K);
  }
  if (!live && !dirty) return;
  for (let i = 0; i < N * N; i++) { bytes[i * 4] = 128 + push[i * 2] * 127; bytes[i * 4 + 1] = 128 + push[i * 2 + 1] * 127; bytes[i * 4 + 2] = flat[i] * 255; }
  treadTex.needsUpdate = true; dirty = live;
}
