// Real fire: short films of flames and a fireball, simulated in Blender (tools/blender/fire) and
// played on upright cards that turn to the camera. Each sheet carries three things rather than a
// picture: R how hot the fire is, G the light on the smoke, B how much the smoke hides. The colours
// are made here, so the fire can be far brighter than white (the bloom picks it up) while its
// smoke stays dark, in one draw.
import * as THREE from 'three';
import { asset } from '../core/version.js';
import { activeMap } from '../world/terrain.js';

const SHEETS = {
  barrel: { file: 'fx/fire_barrel.webp', cols: 16, rows: 4, frames: 64, fps: 24, aspect: 0.66, loop: true },
  blast: { file: 'fx/fire_blast.webp', cols: 8, rows: 8, frames: 64, fps: 19, aspect: 1, loop: false, slow: [14, 0.55] },
};
// (slow: past that frame, the smoke, it plays at that share of the speed: it hangs)
const BLASTS = 8;              // cards kept for explosions: two each, so four at once

const vertex = `
  #include <common>
  #include <fog_pars_vertex>
  uniform vec2 uSize; uniform float uFlip;
  varying vec2 vUv;
  void main() {
    vUv = vec2(uFlip > 0.0 ? uv.x : 1.0 - uv.x, uv.y);
    vec3 at = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, to = cameraPosition - at;
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), to));
    vec3 tall = normalize(mix(vec3(0.0, 1.0, 0.0), normalize(cross(to, right)), 0.5));   // (leans to meet a view from above)
    vec4 mvPosition = viewMatrix * vec4(at + right * position.x * uSize.x + tall * position.y * uSize.y, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const fragment = `
  #include <common>
  #include <fog_pars_fragment>
  uniform sampler2D uSheet; uniform vec2 uGrid; uniform float uFrame, uFrames, uLoop, uHeat, uFade; uniform vec3 uSmoke;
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
    vec4 c = vec4(uSmoke * (0.35 * a + 1.8 * s.g * uFade) + fire * uHeat * uFade, a);
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        float k = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
      #else
        float k = smoothstep(fogNear, fogFar, vFogDepth);
      #endif
      c.rgb = mix(c.rgb, fogColor * c.a, k);
    #endif
    gl_FragColor = c;
  }`;

export class Flipbooks {
  constructor(scene) {
    this.scene = scene;
    this.ready = {};
    this.cards = [];
    this.geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const waits = [];
    for (const [k, s] of Object.entries(SHEETS)) {
      waits.push(new Promise(done => { s.tex = new THREE.TextureLoader().load(asset(s.file), () => { this.ready[k] = true; done(); }, undefined, done); }));
      s.tex.colorSpace = THREE.NoColorSpace;
      s.tex.anisotropy = 4;
    }
    this.loaded = Promise.all(waits);      // (a sheet that failed: blasts fall back to puffs)
    this.blasts = Array.from({ length: BLASTS }, () => this.card('blast'));
    this.next = 0;
  }

  card(kind) {
    const s = SHEETS[kind];
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uSize: { value: new THREE.Vector2(1, 1) }, uFlip: { value: 1 }, uGrid: { value: new THREE.Vector2(s.cols, s.rows) },
        uFrame: { value: 0 }, uFrames: { value: s.frames }, uLoop: { value: s.loop ? 1 : 0 }, uHeat: { value: 4 }, uFade: { value: 1 },
        uSmoke: { value: new THREE.Color(0.1, 0.09, 0.08) }, uSheet: { value: null },
      }]),
      vertexShader: vertex, fragmentShader: fragment, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true,
    });
    mat.uniforms.uSheet.value = s.tex;
    const m = new THREE.Mesh(this.geo, mat);
    m.visible = false;
    m.userData = { noAO: true, kind, t: 0, on: false };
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

  // Behind the menu: one of each in front of the camera, so nothing compiles at the first blast.
  warm(at) {
    const m = this.blasts[0];
    m.position.copy(at).z -= 3; this.size(m, 0.05); m.visible = true; m.userData.t = 99; m.userData.on = true;
  }

  update(dt) {
    for (const m of this.cards) {
      const d = m.userData, s = SHEETS[d.kind];
      if (!d.on) continue;
      d.t += dt * (d.rate ?? 1) * (s.slow && d.t * s.fps > s.slow[0] ? s.slow[1] : 1);
      if (!s.loop && d.t * s.fps >= s.frames) { d.on = m.visible = false; continue; }
      m.visible = d.t >= 0 && !!this.ready[d.kind];
      m.material.uniforms.uFrame.value = Math.max(0, d.t * s.fps);
    }
  }
}
const _v = new THREE.Vector3();
