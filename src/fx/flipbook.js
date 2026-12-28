// Real fire: short films of flames, fireballs, smoke and dust (simulated in Blender, tools/blender/fire,
// or marched through as volumes, tools/fire) and played on upright cards that turn to the camera. Each sheet carries three things rather than a
// picture: R how hot the fire is, G the light on the smoke, B how much the smoke hides. The colours
// are made here, so the fire can be far brighter than white (the bloom picks it up) while its
// smoke stays dark, in one draw.
import * as THREE from 'three';
import { asset } from '../core/version.js';
import { activeMap } from '../world/terrain.js';

const SHEETS = {
  barrel: { file: 'fx/fire_barrel.webp', cols: 16, rows: 4, frames: 64, fps: 24, aspect: 0.66, loop: true },
  blast: { file: 'fx/fire_blast.webp', cols: 8, rows: 8, frames: 64, fps: 19, aspect: 1, loop: false, slow: [14, 0.55] },
  // tools/fire. (time: [T, e]: frame f is second T·(f/last)^e, most frames where most happens)
  fuel: { file: 'fx/fire_fuel.webp', cols: 8, rows: 8, frames: 64, aspect: 1, loop: false, time: [12, 2.2], hold: 24 },
  plume: { file: 'fx/fire_plume.webp', cols: 8, rows: 8, frames: 64, fps: 12, aspect: 0.5, loop: true },
  dust: { file: 'fx/fire_dust.webp', cols: 8, rows: 4, frames: 32, aspect: 1.5, loop: false, time: [2.6, 1.4], hold: 2.6 },
};
const fuelHeight = (t) => 17 + 11 * (1 - Math.exp(-0.8 * t));   // (metres the fuel card covers at second t: as tools/fire/volume.js drew it)
const SOOT = new THREE.Color(0.066, 0.068, 0.077);
const FUELS = 6, DUSTS = 24, PLUMES = 4, FLAMES = 10;           // cards kept of each
// (slow: past that frame, the smoke, it plays at that share of the speed: it hangs)
const BLASTS = 8;              // cards kept for explosions: two each, so four at once

const vertex = `
  #include <common>
  #include <fog_pars_vertex>
  uniform vec2 uSize, uLean; uniform float uFlip, uNear;
  varying vec2 vUv;
  void main() {
    vUv = vec2(uFlip > 0.0 ? uv.x : 1.0 - uv.x, uv.y);
    vec3 at = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, to = cameraPosition - at;
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), to));
    vec3 tall = normalize(mix(vec3(0.0, 1.0, 0.0), normalize(cross(to, right)), 0.5));   // (leans to meet a view from above)
    at += normalize(vec3(to.x, 0.0, to.z)) * uNear;        // (flames lick round the near side of what burns)
    at.xz += uLean * pow(position.y, 1.4);                 // (bent over by the wind, more the higher)
    vec4 mvPosition = viewMatrix * vec4(at + right * position.x * uSize.x + tall * position.y * uSize.y, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const fragment = `
  #include <common>
  #include <fog_pars_fragment>
  uniform sampler2D uSheet; uniform vec2 uGrid; uniform float uFrame, uFrames, uLoop, uHeat, uFade, uFoot, uAmb; uniform vec3 uSmoke;
  varying vec2 vUv;
  vec3 cell(float i) {
    i = uLoop > 0.5 ? mod(i, uFrames) : min(i, uFrames - 1.0);
    vec2 c = vec2(mod(i, uGrid.x), uGrid.y - 1.0 - floor(i / uGrid.x));
    return texture2D(uSheet, (c + clamp(vUv, 0.006, 0.994)) / uGrid).rgb;
  }
  void main() {
    float f = floor(uFrame);
    vec3 s = mix(cell(f), cell(f + 1.0), uFrame - f);
    vec3 fire = vec3(1.0, 0.10, 0.012) * smoothstep(0.0, 0.45, s.r) * 0.9
              + vec3(1.2, 0.55, 0.08) * smoothstep(0.3, 0.8, s.r) * 1.2
              + vec3(1.0, 0.9, 0.55) * smoothstep(0.7, 1.0, s.r) * 1.6;
    float a = (1.0 - pow(1.0 - s.b, 1.8)) * uFade;      // (a little thicker than it was simulated)
    vec4 c = vec4(uSmoke * (uAmb * a + 1.8 * s.g * uFade) + fire * uHeat * uFade, a);
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        float k = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
      #else
        float k = smoothstep(fogNear, fogFar, vFogDepth);
      #endif
      c.rgb = mix(c.rgb, fogColor * c.a, k);
    #endif
    gl_FragColor = c * smoothstep(0.0, uFoot, vUv.y);      // (melts into the ground)
  }`;
// Its shadow: the same picture turned to the sun, let through by a fine pattern where it's thin.
const shadowVertex = `
  uniform vec2 uSize, uLean; uniform float uFlip;
  varying vec2 vUv;
  void main() {
    vUv = vec2(uFlip > 0.0 ? uv.x : 1.0 - uv.x, uv.y);
    vec3 at = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
    at.xz += uLean * pow(position.y, 1.4);
    gl_Position = projectionMatrix * viewMatrix * vec4(at + right * position.x * uSize.x + vec3(0.0, position.y * uSize.y, 0.0), 1.0);
  }`;
const shadowFragment = `
  uniform sampler2D uSheet; uniform vec2 uGrid; uniform float uFrame, uFrames, uFade;
  varying vec2 vUv;
  void main() {
    float i = min(floor(uFrame), uFrames - 1.0);
    float a = texture2D(uSheet, (vec2(mod(i, uGrid.x), uGrid.y - 1.0 - floor(i / uGrid.x)) + clamp(vUv, 0.006, 0.994)) / uGrid).b * uFade;
    if (a * 0.85 < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) + 0.02) discard;
    gl_FragColor = vec4(1.0);
  }`;

export class Flipbooks {
  constructor(scene) {
    this.scene = scene;
    this.ready = {};
    this.cards = [];
    this.geo = new THREE.PlaneGeometry(1, 1, 1, 8).translate(0, 0.5, 0);
    const waits = [];
    for (const [k, s] of Object.entries(SHEETS)) {
      waits.push(new Promise(done => { s.tex = new THREE.TextureLoader().load(asset(s.file), () => { this.ready[k] = true; done(); }, undefined, done); }));
      s.tex.colorSpace = THREE.NoColorSpace;
      s.tex.anisotropy = 4;
    }
    this.loaded = Promise.all(waits);      // (a sheet that failed: blasts fall back to puffs)
    this.blasts = Array.from({ length: BLASTS }, () => this.card('blast'));
    this.next = 0;
    this.pools = { fuel: this.pool('fuel', FUELS), dust: this.pool('dust', DUSTS), plume: this.pool('plume', PLUMES), barrel: this.pool('barrel', FLAMES) };
    this.wind = null; this.sunDir = null;  // set by main
  }

  pool(kind, n) { return { cards: Array.from({ length: n }, () => this.card(kind)), next: 0 }; }
  // The next card of a pool: a free one, else the oldest.
  take(kind) {
    const p = this.pools[kind], m = p.cards.find(c => !c.userData.on) ?? p.cards[p.next++ % p.cards.length];
    Object.assign(m.userData, { on: true, t: 0, rate: 1, vel: null, born: null });
    m.material.uniforms.uFade.value = 1;
    return m;
  }
  // The films are lit from the upper left: mirrored when the sun stands to the right of the view.
  sunSide(at, eye) { return !this.sunDir || !eye || this.sunDir.x * (at.z - eye.z) - this.sunDir.z * (at.x - eye.x) > 0 ? 1 : -1; }

  card(kind) {
    const s = SHEETS[kind];
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uSize: { value: new THREE.Vector2(1, 1) }, uFlip: { value: 1 }, uGrid: { value: new THREE.Vector2(s.cols, s.rows) },
        uFrame: { value: 0 }, uFrames: { value: s.frames }, uLoop: { value: s.loop ? 1 : 0 }, uHeat: { value: 4 }, uFade: { value: 1 },
        uSmoke: { value: new THREE.Color(0.1, 0.09, 0.08) }, uSheet: { value: null }, uLean: { value: new THREE.Vector2() }, uFoot: { value: 0.0001 }, uNear: { value: 0 }, uAmb: { value: 0.35 },
      }]),
      vertexShader: vertex, fragmentShader: fragment, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true,
    });
    mat.uniforms.uSheet.value = s.tex;
    const m = new THREE.Mesh(this.geo, mat);
    m.visible = false;
    m.userData = { noAO: true, kind, t: 0, on: false };
    if (kind === 'fuel' || kind === 'plume') {
      m.castShadow = true;
      m.customDepthMaterial = new THREE.ShaderMaterial({ uniforms: mat.uniforms, vertexShader: shadowVertex, fragmentShader: shadowFragment, side: THREE.DoubleSide });
    }
    this.scene.add(m);
    this.cards.push(m);
    return m;
  }

  // The card is sized in its shader: tell the culling how far it reaches.
  size(m, height) {
    m.material.uniforms.uSize.value.set(height * SHEETS[m.userData.kind].aspect, height);
    m.scale.setScalar(height);
  }

  // A fire that keeps burning at `at` (its foot), `height` the whole card's: the caller keeps the card.
  burn(at, height, heat = 4) {
    const m = this.card('barrel'), u = m.material.uniforms;
    m.position.copy(at);
    this.size(m, height);
    u.uFlip.value = Math.random() < 0.5 ? 1 : -1;
    u.uHeat.value = heat;
    m.userData.t = Math.random() * 5;
    m.userData.on = m.visible = true;
    return m;
  }

  // One fireball rolling up into black smoke: two cards, one the mirror of the other and a beat
  // behind it, so no two blasts look the same.
  blast(at, size) {
    if (!this.ready.blast) return false;
    const side = Math.random() < 0.5 ? 1 : -1, lit = activeMap().dusk ? 0.35 : 1;
    for (let i = 0; i < 2; i++) {
      const m = this.blasts[this.next], u = m.material.uniforms;
      this.next = (this.next + 1) % BLASTS;
      m.position.copy(at).add(_v.set((Math.random() - 0.5) * 0.8 * size, -0.4 * size, (Math.random() - 0.5) * 0.8 * size));
      this.size(m, 10 * size * (i ? 0.8 : 1));
      u.uFlip.value = i ? -side : side;
      u.uHeat.value = 1.25;
      m.renderOrder = 1;                                   // (over the dust it throws up)
      u.uSmoke.value.setRGB(0.075, 0.068, 0.06).multiplyScalar(lit);
      m.userData.t = i ? -0.06 : 0;
      m.userData.rate = 1 / (0.75 + 0.25 * size);          // a bigger fire rolls slower
      m.userData.on = true;
    }
    return true;
  }

  // A vehicle's fuel going up: yellow fire swelling to some 20 m across in half a second, reddening as
  // it boils over into black smoke, which hangs, drifts off downwind and thins over twenty seconds.
  fuel(at, size, eye) {
    if (!this.ready.fuel) return false;
    const m = this.take('fuel'), u = m.material.uniforms, lit = activeMap().dusk ? 0.35 : 1;
    m.position.copy(at); m.position.y -= 0.5;
    Object.assign(m.userData, { size, lit, rate: 1 / Math.sqrt(0.6 + 0.4 * size), drift: true });
    u.uFlip.value = this.sunSide(at, eye);
    u.uHeat.value = 1.35; u.uFoot.value = 0.03; u.uAmb.value = 0.16;
    u.uSmoke.value.copy(SOOT).multiplyScalar(lit);
    m.renderOrder = size < 0.7 ? 1.5 : 1;                   // (the second, smaller one bursts out of the first one's smoke)
    return true;
  }

  // Earth thrown up: `n` low billows racing out from `at` in the ground's own colour.
  dust(at, size, n, tint, eye) {
    if (!this.ready.dust) return false;
    const lit = activeMap().dusk ? 0.35 : 1, a0 = Math.random() * 6.3;
    for (let i = 0; i < n; i++) {
      const m = this.take('dust'), u = m.material.uniforms, a = a0 + (i + Math.random() * 0.5) / n * Math.PI * 2, out = _v.set(Math.cos(a), 0, Math.sin(a));
      m.position.copy(at).addScaledVector(out, 1.6 * size); m.position.y -= 0.25;
      Object.assign(m.userData, { rate: 0.75 + Math.random() * 0.4, vel: out.clone().multiplyScalar((8 + Math.random() * 5) * size) });
      this.size(m, (4 + Math.random() * 2) * size);
      u.uFlip.value = this.sunSide(at, eye); u.uFoot.value = 0.12; u.uFade.value = 0.6 + Math.random() * 0.3;
      u.uSmoke.value.copy(tint).multiplyScalar(0.85 * lit);
      m.renderOrder = 2;
    }
    return true;
  }

  // What a wreck goes on doing: a column of black smoke leaning with the wind over tall flames. The
  // caller keeps what this returns: tend(k) each tick with how much is left of it, stop() at the end.
  column(at, size, eye) {
    if (!this.ready.plume) return null;
    const m = this.take('plume'), f = this.take('barrel'), u = m.material.uniforms, lit = activeMap().dusk ? 0.35 : 1, own = {};
    m.userData.own = f.userData.own = own;                 // (a card taken by a newer fire isn't ours any more)
    m.position.copy(at); m.position.y -= 0.7;
    f.position.copy(at); f.position.y -= 0.5;
    this.size(m, 17 * size); this.size(f, 5 * size);
    m.userData.t = Math.random() * 5; f.userData.t = Math.random() * 2;
    u.uFlip.value = this.sunSide(at, eye); u.uHeat.value = 1.3; u.uFoot.value = 0.03; u.uAmb.value = 0.16;
    u.uSmoke.value.copy(SOOT).multiplyScalar(lit);
    f.material.uniforms.uHeat.value = 3; f.material.uniforms.uNear.value = 1.3 * size; m.renderOrder = 1; f.renderOrder = 2;
    return {
      tend: (smoke, fire) => {
        if (m.userData.own === own) { u.uFade.value = smoke; if (this.wind) u.uLean.value.set(this.wind.x, this.wind.z).clampLength(0, 5).multiplyScalar(1.6 * size); }
        if (f.userData.own === own) f.material.uniforms.uFade.value = fire;
      },
      stop: () => { for (const c of [m, f]) if (c.userData.own === own) c.userData.on = c.visible = false; },
    };
  }

  // A small flame on a piece of wreckage: the card (it follows whatever the caller sets).
  flame(at, height) {
    const m = this.take('barrel'), own = {};
    m.userData.own = own; m.userData.t = Math.random() * 2;
    this.size(m, height); m.position.copy(at); m.material.uniforms.uHeat.value = 2.5;
    return { set: (p, k) => { if (m.userData.own === own) { m.position.copy(p); m.material.uniforms.uFade.value = k; } }, stop: () => { if (m.userData.own === own) m.userData.on = m.visible = false; } };
  }

  // Behind the menu: one of each in front of the camera, so nothing compiles at the first blast.
  warm(at) {
    const m = this.blasts[0];
    m.position.copy(at).z -= 3; this.size(m, 0.05); m.visible = true; m.userData.t = 99; m.userData.on = true;
    for (const k of ['fuel', 'dust', 'plume', 'barrel']) { const c = this.pools[k].cards[0]; c.position.copy(at).z -= 3; this.size(c, 0.05); c.visible = true; c.userData.t = 999; c.userData.on = !SHEETS[k].loop; if (SHEETS[k].loop) setTimeout(() => { if (!c.userData.on) c.visible = false; }, 1500); }
  }

  update(dt) {
    for (const m of this.cards) {
      const d = m.userData, s = SHEETS[d.kind];
      if (!d.on) continue;
      if (s.time) { this.once(m, d, s, dt); continue; }
      d.t += dt * (d.rate ?? 1) * (s.slow && d.t * s.fps > s.slow[0] ? s.slow[1] : 1);
      if (!s.loop && d.t * s.fps >= s.frames) { d.on = m.visible = false; continue; }
      m.visible = d.t >= 0 && !!this.ready[d.kind];
      m.material.uniforms.uFrame.value = Math.max(0, d.t * s.fps);
    }
  }

  // A film that runs once by the clock (fuel, dust).
  once(m, d, s, dt) {
    d.t += dt * d.rate;
    if (d.t >= s.hold) { d.on = m.visible = false; return; }
    const u = m.material.uniforms, last = s.frames - 1;
    m.visible = this.ready[d.kind];
    u.uFrame.value = Math.min(last, last * (d.t / s.time[0]) ** (1 / s.time[1]));
    if (d.vel) { m.position.addScaledVector(d.vel, dt); d.vel.multiplyScalar(Math.exp(-2.6 * dt)); }
    if (d.drift) {                         // the cloud: grows as it was drawn, then drifts, lifts and thins away
      const k = Math.min(1, Math.max(0, d.t - 1) / 4);
      if (this.wind) { m.position.x += this.wind.x * 0.55 * k * dt; m.position.z += this.wind.z * 0.55 * k * dt; }
      m.position.y += 0.7 * k * dt * d.size;
      this.size(m, fuelHeight(d.t) * d.size * (1 + Math.max(0, d.t - 8) * 0.025));
      u.uFade.value = 1 - THREE.MathUtils.smoothstep(d.t, 11, s.hold);
      u.uSmoke.value.copy(SOOT).multiplyScalar(d.lit * (1 + 1.1 * THREE.MathUtils.smoothstep(d.t, 5, 16)));   // (thin smoke is pale: the light gets all the way in)
    }
  }
}
const _v = new THREE.Vector3();
