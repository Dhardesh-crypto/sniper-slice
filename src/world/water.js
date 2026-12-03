// The sea (and the river in the gorge). One flat sheet, which is what bullets splash into and the
// player wades against; everything that makes it look like water happens in its shader:
//   waves: ten wave trains running before the run's wind, long swells down to short chop (the
//     short ones fade out with distance, so far water doesn't shimmer), bending the surface
//     normal: the sky and the sun reflect off them through the ordinary PBR lighting;
//   depth: a map of how deep the water is over the land (baked once from the terrain) tints it
//     turquoise over sand in the shallows, green-blue further out, dark blue in deep water, and
//     lets you see the bottom near the shore;
//   foam: lines of surf running in onto every beach and round rocks, and whitecaps on the crests
//     when the wind is up.
import * as THREE from 'three';
import { heightAt, MAP_HALF } from './terrain.js';
import { pointAt } from './landforms.js';
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';

const RES = 512;                 // the depth map: 512² over the map (about 2 m a texel)
const DEPTH_RANGE = [-2, 10];    // metres of depth the map holds (above the water: −; deeper: clamped)

// box: the ground the picture covers ({ x0, z0, w, d }; the whole map for the sea); levelAt(x, z):
// the surface there (one height for the sea or a pond, falling along a river).
function depthTexture(levelAt, box, n = RES) {
  const data = new Uint8Array(n * n);
  const [lo, hi] = DEPTH_RANGE;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = box.x0 + (i + 0.5) / n * box.w, z = box.z0 + (j + 0.5) / n * box.d;
    const d = levelAt(x, z) - heightAt(x, z);
    data[j * n + i] = Math.round(255 * THREE.MathUtils.clamp((d - lo) / (hi - lo), 0, 1));
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

// calm: 1 for the open sea, less for a river in a gorge. The rest is for water that isn't the one
// sheet (makeWaterBody, below): its own mesh (geometry, already in place), the ground its depth
// picture covers (box) and its surface there (levelAt), how fine that picture is (res), how much
// surf it has (foam: 1 the sea's; a pond has none to speak of), and how deep it counts beyond the
// picture's edge (open: the sea goes on; a pond doesn't).
export function makeWater(scene, { level, size, calm = 1, geometry = null, box = null, levelAt = null, res = RES, foam = 1, open = 40 }) {
  box ??= { x0: -MAP_HALF, z0: -MAP_HALF, w: 2 * MAP_HALF, d: 2 * MAP_HALF };
  const uniforms = {
    uTime: { value: 0 },
    uWind: { value: new THREE.Vector2(3, 0) },
    uCalm: { value: calm },
    uDepth: { value: depthTexture(levelAt ?? (() => level), box, res) },
    uBox: { value: new THREE.Vector4(box.x0, box.z0, box.w, box.d) },
    uFoam: { value: new THREE.Vector2(foam, open) },
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, transparent: true, envMapIntensity: 1.1 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'varying vec3 vWPos;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = `uniform float uTime, uCalm; uniform vec2 uWind, uFoam; uniform sampler2D uDepth; uniform vec4 uBox;
      varying vec3 vWPos;
      vec3 wN; float wFoam;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      ` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec2 p = vWPos.xz;
        float dist = length(cameraPosition - vWPos);
        float wl = length(uWind);
        vec2 wd = wl > 0.05 ? uWind / wl : vec2(1.0, 0.0);
        float rough = clamp(wl / 7.0, 0.18, 1.0) * uCalm;
        vec2 grad = vec2(0.0); float h = 0.0, amp = 0.0;
        for (int i = 0; i < 10; i++) {
          float fi = float(i);
          float ang = (fract(fi * 0.618034) - 0.5) * 1.9;               // (spread unevenly about the wind: no lattice)
          vec2 d = vec2(cos(ang) * wd.x - sin(ang) * wd.y, sin(ang) * wd.x + cos(ang) * wd.y);
          float L = 22.0 * pow(0.68, fi) * (0.8 + 0.4 * fract(fi * 0.4142));
          float k = 6.2831853 / L, c = sqrt(9.8 / k);
          float A = L * 0.010 * rough * (1.0 - smoothstep(L * 30.0, L * 110.0, dist))   // (short waves fade out far off)
                  * (0.45 + 1.1 * vnoise(p / (L * 6.0) + fi * 3.1 + uTime * 0.02));        // (and come in sets, stronger here than there)
          float ph = k * dot(d, p) - c * k * uTime + fi * 1.7;
          h += A * sin(ph); amp += A;
          grad += A * k * cos(ph) * d;
        }
        // Fine ripples close to: noise that drifts with the wind.
        float near = 1.0 - smoothstep(15.0, 60.0, dist);
        vec2 q = p * 1.7 - wd * uTime * 0.9;
        grad += near * 0.06 * rough * vec2(vnoise(q + vec2(0.3, 0.0)) - vnoise(q - vec2(0.3, 0.0)), vnoise(q + vec2(0.0, 0.3)) - vnoise(q - vec2(0.0, 0.3))) / 0.6;
        wN = normalize(vec3(-grad.x, 1.0, -grad.y));
        // How deep it is here (the baked map; beyond the map's edge, open sea).
        vec2 uv = (p - uBox.xy) / uBox.zw;
        float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
        float dep = mix(uFoam.y, texture2D(uDepth, uv).r * ${(DEPTH_RANGE[1] - DEPTH_RANGE[0]).toFixed(1)} + ${DEPTH_RANGE[0].toFixed(1)}, inside);
        vec3 shallow = vec3(0.20, 0.47, 0.43), mid = vec3(0.05, 0.25, 0.29), deep = vec3(0.015, 0.09, 0.14);
        vec3 col = mix(shallow, mid, smoothstep(0.4, 3.5, dep));
        col = mix(col, deep, smoothstep(3.5, 20.0, dep));
        // Surf: bands of foam running in to the shore, broken up; whitecaps on crests in a wind.
        float n = vnoise(p * 0.35 + uTime * 0.05) * 0.6 + vnoise(p * 1.3 - uTime * 0.1) * 0.4;
        float shore = (1.0 - smoothstep(0.0, 1.1 + 0.5 * n, dep));
        float bands = smoothstep(0.35, 0.9, sin(dep * 7.0 + uTime * 1.4 + n * 3.0) * 0.5 + 0.5 + shore * 0.5);
        float crest = smoothstep(0.55, 0.95, h / max(amp, 1e-3) * 0.5 + 0.5) * smoothstep(0.45, 1.0, rough) * smoothstep(0.5, 0.8, n);
        wFoam = clamp(shore * bands + crest * 0.8, 0.0, 1.0) * step(0.0, dep) * uFoam.x;
        diffuseColor.rgb = mix(col, vec3(0.93, 0.95, 0.95), wFoam);
        // See-through over the sand near the shore, opaque further out.
        diffuseColor.a = max(mix(0.3, 0.94, smoothstep(0.0, 2.6, dep)), wFoam);
      }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.8, wFoam);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);`);
  };
  mat.customProgramCacheKey = () => 'sea-water';
  const mesh = new THREE.Mesh(geometry ?? new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), mat);
  if (!geometry) mesh.position.y = level;
  else mat.side = THREE.DoubleSide;      // (an outline or a ribbon may be wound either way; its normal comes from the waves)
  mesh.receiveShadow = true;
  mesh.userData.noAO = true;
  mesh.userData.water = true;
  mesh.userData.noSnow = true;
  scene.add(mesh);
  return {
    mesh,
    tick(dt, wind) {
      uniforms.uTime.value += dt;
      if (wind) uniforms.uWind.value.set(wind.x, wind.z);
    },
  };
}

// ---- Rivers, lakes and marsh (a map's `waters`) ----
// Not the sea's shader damped (it had been: wind-driven wave trains and beach surf on a 6 m
// stream). Their own:
//   flow     a river's ripples are a normal map carried downstream in the river's own coordinates
//            (metres along it, metres across), two phases of it each fading in as the other is
//            reset, so nothing stretches however long it runs; quicker where the bed falls, quickest
//            in mid-stream, slow at the banks. Ponds and marsh only ruffle in the wind.
//   through  the riverbed seen through the water: the frame so far (the bed, its stones, a wader's
//            legs) is copied once just before the water is drawn (grab, below), colour and depth;
//            the depth buffer says how much water each pixel's ray passes through, which tints and
//            darkens what is under it (red goes first) and bends it a little with the ripples.
//   white    white water where a river falls and where fast water runs thin over a stone or a
//            snag (the depth buffer again: little water over something with the current strong).
// Reflection is the material's own (the sky's environment and the sun, roughness 0.05), and how
// much of the bed shows against it follows the angle you look at it (Fresnel): a stream looked down
// into is clear, the same stream far off through a scope is a sheet of sky.
// Without the copy (a render straight to the screen: the kill cam) it falls back to the baked depth
// map and alpha, as the old water did.
const RIVER_STEP = 4;      // m between the ribbon's cross-sections
const OVER = 1.5;          // m the ribbon reaches past the river's width (under the banks, so no gap shows)
const ACROSS = 6;          // strips across a river (so the current can be quickest in mid-stream)

// The ripples: a tiling normal map made here (no file): 56 waves of whole-number frequencies over
// the tile (so it wraps), a spectrum leaning to the long ones; alpha holds a tiling mottle for the
// white water's streaks.
let ripples = null;
function rippleTexture(N = 256) {
  if (ripples) return ripples;
  let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const W = [];
  for (let i = 0; i < 56; i++) {
    const r = 2 + Math.floor(Math.pow(rnd(), 1.8) * 22), a = rnd() * Math.PI * 2;
    const kx = Math.round(Math.cos(a) * r), ky = Math.round(Math.sin(a) * r);
    if (!kx && !ky) continue;
    W.push([kx, ky, 1 / Math.pow(Math.hypot(kx, ky), 1.35), rnd() * Math.PI * 2]);
  }
  const M = [];
  for (let i = 0; i < 40; i++) {
    const r = 3 + Math.floor(rnd() * 14), a = rnd() * Math.PI * 2;
    M.push([Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r), rnd() * Math.PI * 2]);
  }
  const data = new Uint8Array(N * N * 4), T = Math.PI * 2 / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let dx = 0, dy = 0, m = 0;
    for (const [kx, ky, A, ph] of W) { const c = Math.cos((kx * i + ky * j) * T + ph) * A; dx += c * kx; dy += c * ky; }
    for (const [kx, ky, ph] of M) m += Math.sin((kx * i + ky * j) * T + ph);
    const nx = -dx * 0.22, ny = -dy * 0.22, l = Math.hypot(nx, ny, 1), k = (j * N + i) * 4;
    data[k] = 128 + 127 * nx / l; data[k + 1] = 128 + 127 * ny / l; data[k + 2] = 128 + 127 / l;
    data[k + 3] = 255 * THREE.MathUtils.clamp(0.5 + m / 14, 0, 1);
  }
  ripples = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
  ripples.magFilter = THREE.LinearFilter; ripples.minFilter = THREE.LinearMipmapLinearFilter;
  ripples.generateMipmaps = true; ripples.anisotropy = 4;
  ripples.needsUpdate = true;
  return ripples;
}

// The copy of the frame under the water: colour and depth, once per render, just before the first
// water body is drawn (its onBeforeRender: by then every opaque thing is in the frame). Blitted
// from whatever is being drawn into (the post chain's multisampled target: resolved on the way).
const grab = {
  rt: null, frame: -1,
  uniforms: { tScene: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) },
    uGrab: { value: 0 }, uNear: { value: 0.1 }, uFar: { value: 1000 }, uProj: { value: new THREE.Vector2(1, 1) }, uProjM: { value: new THREE.Matrix4() },
    uSky: { value: new THREE.Vector4(0, 0, 0, 0) } },
  take(renderer, scene, camera) {
    const f = renderer.info.render.frame;
    if (f === this.frame) return;
    this.frame = f;
    const U = this.uniforms, src = renderer.getRenderTarget();
    U.uGrab.value = 0;
    if (!src || src.isWebGLCubeRenderTarget || !camera.isPerspectiveCamera || !src.depthBuffer || src.stencilBuffer) return;
    const gl = renderer.getContext(), from = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);   // (before anything here binds its own)
    const w = src.width, h = src.height, type = src.texture.type;
    if (!this.rt || this.rt.width !== w || this.rt.height !== h || this.rt.texture.type !== type) {
      this.rt?.dispose();
      this.rt = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: true, stencilBuffer: false, generateMipmaps: false,
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      renderer.initRenderTarget(this.rt);
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, renderer.properties.get(this.rt).__webglFramebuffer);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    // Back as three left it, and three told so (making the target may have bound others through it).
    gl.bindFramebuffer(gl.FRAMEBUFFER, from);
    renderer.state.bindFramebuffer(gl.FRAMEBUFFER, from);
    U.tScene.value = this.rt.texture; U.tDepth.value = this.rt.depthTexture;
    U.uRes.value.set(w, h); U.uNear.value = camera.near; U.uFar.value = camera.far;
    U.uProj.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]);
    U.uProjM.value.copy(camera.projectionMatrix);
    // How much the mist hides the sky itself (as at a kilometre): a reflection that finds nothing
    // in the frame shows the sky as you see it, not the clear sky of the environment map.
    const F = scene.fog, haze = !F ? 0 : F.isFogExp2 ? 1 - Math.exp(-((F.density * 1000) ** 2)) : THREE.MathUtils.smoothstep(1000, F.near, F.far);
    if (F) U.uSky.value.set(F.color.r, F.color.g, F.color.b, haze); else U.uSky.value.w = 0;
    U.uGrab.value = 1;
  },
};

// The look of fresh water: how fast each of red, green and blue is lost per metre it passes through
// (an Apennine stream: clear, a little peaty), and the colour the water itself gives back (lit).
const ABSORB = [0.62, 0.3, 0.26], SCATTER = [0.012, 0.03, 0.028];

function bodyMaterial(uniforms, river) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, transparent: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, grab.uniforms);
    sh.vertexShader = 'attribute vec4 aFlow; attribute vec2 aDir;\nvarying vec3 vWPos; varying vec4 vFlow; varying vec2 vDir;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vFlow = aFlow; vDir = aDir;`);
    sh.fragmentShader = `uniform float uTime, uCalm, uGrab, uNear, uFar; uniform vec2 uWind, uRes, uProj;
      uniform sampler2D tRipple, tScene, tDepth, uDepth; uniform vec4 uBox; uniform vec3 uAbsorb, uScatter;
      varying vec3 vWPos; varying vec4 vFlow; varying vec2 vDir;
      uniform mat4 uProjM; uniform vec4 uSky;
      vec3 wN; float wFoam; vec3 wBed, wT; vec4 wRefl;
      float viewDepth(float d) { return uNear * uFar / ((uFar - uNear) * d - uFar); }
      // What the surface mirrors, looked for in the frame itself: the reflected ray marched in view
      // space until it passes behind something drawn (the far bank, the trees over the water).
      // rgb: what it met; a: how sure (0 where it left the frame or met nothing: the sky's map then).
      vec4 mirror(vec3 P, vec3 R) {
        float stp = 0.25 + 0.02 * length(P);
        vec3 Q = P; vec2 uv; float hit = 0.0, prev = 0.0;
        for (int i = 0; i < 20; i++) {
          Q += R * stp; stp *= 1.25;
          vec4 c = uProjM * vec4(Q, 1.0);
          if (c.w <= 0.0) break;
          uv = c.xy / c.w * 0.5 + 0.5;
          if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
          float sz = -viewDepth(texture2D(tDepth, uv).x), qz = -Q.z, d = qz - sz;
          if (d > 0.0 && d < max(1.5, stp * 2.0) && sz < uFar * 0.95) {
            // (between the last two steps: halve toward the crossing a few times)
            vec3 A = Q - R * stp / 1.25, B = Q;
            for (int j = 0; j < 4; j++) {
              vec3 M = (A + B) * 0.5; vec4 cm = uProjM * vec4(M, 1.0); vec2 um = cm.xy / cm.w * 0.5 + 0.5;
              if (-M.z > -viewDepth(texture2D(tDepth, um).x)) { B = M; uv = um; } else A = M;
            }
            vec2 e = smoothstep(0.0, 0.08, uv) * smoothstep(0.0, 0.08, 1.0 - uv);
            hit = e.x * e.y * (1.0 - float(i) / 20.0);
            break;
          }
        }
        return vec4(hit > 0.0 ? texture2D(tScene, uv).rgb : vec3(0.0), hit);
      }
      vec4 rip(vec2 uv) { vec4 t = texture2D(tRipple, uv); return vec4(t.xyz * 2.0 - 1.0, t.w); }
      // Two phases of the pattern carried downstream (flow: how far in one cycle, in the tile's
      // units), each reset while the other has the whole say.
      vec4 flowRip(vec2 uv, vec2 flow, float t, vec2 jump) {
        float p = fract(t);
        return mix(rip(uv - flow * p), rip(uv - flow * fract(t + 0.5) + jump), abs(1.0 - 2.0 * p));
      }
      ` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float dist = length(vViewPosition);
        vec3 V = normalize(cameraPosition - vWPos);
        vec2 g; float sp = vFlow.z, streak = 0.0;
        ${river ? `
        // Across and along the river (m); the pattern runs downstream at the current's speed.
        vec2 rc = vec2(vFlow.y, vFlow.x);
        vec4 a = flowRip(rc / vec2(2.6, 4.2), vec2(0.0, sp * 1.6 / 4.2), uTime / 1.6, vec2(0.37, 0.21));
        vec4 b = flowRip(rc / vec2(0.8, 1.4), vec2(0.0, sp * 1.1 / 1.4), uTime / 1.1 + 0.37, vec2(0.61, 0.13));
        vec2 gt = a.xy * 0.65 + b.xy * 0.45;
        float str = 0.10 + 0.32 * smoothstep(0.2, 1.8, sp);
        vec2 along = vDir, acr = vec2(-vDir.y, vDir.x);
        g = (acr * gt.x + along * gt.y) * str;
        streak = a.w * 0.55 + b.w * 0.45;` : `
        // Still water: two layers of ripples drifting before the wind, small.
        float wl = length(uWind); vec2 wd = wl > 0.05 ? uWind / wl : vec2(1.0, 0.0);
        vec2 p = vWPos.xz;
        vec4 a = rip(p / 5.3 + wd * uTime * 0.035), b = rip(mat2(0.8, -0.6, 0.6, 0.8) * p / 1.9 + wd * uTime * 0.06);
        g = (a.xy + b.xy * 0.7) * (0.03 + 0.2 * uCalm * clamp(wl / 6.0, 0.25, 1.0));`}
        g *= 1.0 - 0.6 * smoothstep(40.0, 400.0, dist * uProj.y);      // (finer than a pixel far off: calmer)
        wN = normalize(vec3(-g.x, 1.0, -g.y));
        wT = vec3(0.0); wBed = vec3(0.0); wFoam = 0.0; wRefl = vec4(0.0);
        if (uGrab > 0.5) {
          // How much water each ray passes through, from the depth of what is under it.
          vec2 suv = gl_FragCoord.xy / uRes;
          float fz = vViewPosition.z, k = dist / max(fz, 1e-3);
          float sz = -viewDepth(texture2D(tDepth, suv).x);
          float dep = max(sz - fz, 0.0) * k * V.y;                        // (straight down, m)
          // The bed bent by the ripples: a few centimetres per metre of water, seen at any zoom.
          vec3 nv = normalize((viewMatrix * vec4(wN, 0.0)).xyz);
          vec2 ruv = suv + nv.xy * uProj * 0.5 * 0.22 * clamp(dep, 0.0, 1.2) / dist;
          float rz = -viewDepth(texture2D(tDepth, ruv).x);
          if (rz < fz) { ruv = suv; rz = sz; }                          // (that spot is in front of the water)
          float path = max(rz - fz, 0.0) * k;                              // (m of water along the ray)
          vec3 T = exp(-uAbsorb * path);
          wBed = texture2D(tScene, ruv).rgb;
          diffuseColor.rgb = uScatter * (1.0 - T);
          wT = T;
          vec3 Pv = -vViewPosition;
          wRefl = mirror(Pv, reflect(normalize(Pv), nv));
          ${river ? `
          // White water: where it falls, and where a strong current runs thin over something.
          float thin = (1.0 - smoothstep(0.03, 0.28, dep)) * smoothstep(0.5, 1.5, sp) * step(0.004, dep);
          wFoam = clamp((thin * 1.3 + vFlow.w) * smoothstep(0.42, 0.78, streak + 0.25 * vFlow.w), 0.0, 1.0);` : ''}
          diffuseColor.a = smoothstep(0.0, 0.05, dep);                     // (a soft line at the shore)
        } else {
          vec2 uv = (vWPos.xz - uBox.xy) / uBox.zw;
          float dep = texture2D(uDepth, uv).r * ${(DEPTH_RANGE[1] - DEPTH_RANGE[0]).toFixed(1)} + ${DEPTH_RANGE[0].toFixed(1)};
          diffuseColor.rgb = mix(vec3(0.16, 0.30, 0.27), vec3(0.03, 0.10, 0.11), smoothstep(0.3, 3.0, dep));
          diffuseColor.a = mix(0.35, 0.92, smoothstep(0.0, 2.2, dep));
          ${river ? 'wFoam = vFlow.w * smoothstep(0.42, 0.78, streak);' : ''}
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.88), wFoam);
        diffuseColor.a = max(diffuseColor.a, wFoam);
      }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.75, wFoam);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);`)
      // The mirrored frame in place of the sky's map where the march found something.
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      radiance = mix(mix(radiance, uSky.rgb, uSky.a * uGrab), wRefl.rgb, wRefl.a);`)
      // What comes through: the bed, by what the surface lets through (1 − Fresnel) and the water
      // passes. The bed's pixel is already in its own mist: that part isn't water-tinted or misted
      // again, only the bed's own light is: fog(surface) + (bed − the mist in it) × through.
      .replace('#include <fog_fragment>', `
      vec4 wSurf = gl_FragColor;
      gl_FragColor.rgb = vec3(0.0);
      {
      #include <fog_fragment>
      }
      vec3 wFog = gl_FragColor.rgb;
      gl_FragColor = wSurf;
      {
      #include <fog_fragment>
      }
      float wF = 0.02 + 0.98 * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0);
      gl_FragColor.rgb += max(wBed - wFog, 0.0) * wT * (1.0 - wF) * (1.0 - wFoam) * uGrab;`);
  };
  mat.customProgramCacheKey = () => river ? 'river-water' : 'still-water';
  return mat;
}

// One body of a map's `waters` (waters.js): a pond or a marsh as a flat sheet cut to its outline, a
// river as a ribbon along its line whose surface falls with it. Returns { mesh, tick } like makeWater.
export function makeWaterBody(scene, body) {
  const b = body.box ?? { x0: -MAP_HALF, x1: MAP_HALF, z0: -MAP_HALF, z1: MAP_HALF };
  const box = { x0: b.x0, z0: b.z0, w: b.x1 - b.x0, d: b.z1 - b.z0 };
  const river = body.kind === 'river';
  let geometry;
  if (river) {
    // The ribbon, ACROSS strips wide; each vertex knows where it is along and across the river,
    // which way it runs, how fast, and how much it falls there (white water).
    const P = body.path, n = Math.max(2, Math.ceil(P.length / RIVER_STEP)), C = ACROSS + 1;
    const half = body.half ?? (() => body.width / 2);       // (a rough river's banks wander: landforms.js riverBed)
    const pos = new Float32Array((n + 1) * C * 3), flow = new Float32Array((n + 1) * C * 4), dir = new Float32Array((n + 1) * C * 2), idx = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n * P.length, q = pointAt(P, t), y = body.levelAt(t);
      const hr = half(t, 1), hl = half(t, -1), hw = Math.max(hr, hl) + OVER;
      const fall = Math.max(0, body.levelAt(Math.max(0, t - 6)) - body.levelAt(Math.min(P.length, t + 6))) / 12;   // (m per m)
      // Quicker where it falls and where it narrows (the same water through less room).
      const speed = THREE.MathUtils.clamp((0.45 + 22 * fall) * Math.sqrt(6 / Math.max(2, hr + hl)), 0.3, 2.6);
      const white = THREE.MathUtils.smoothstep(fall, 0.04, 0.14);
      for (let c = 0; c < C; c++) {
        const s = (c / ACROSS * 2 - 1) * hw, e = Math.min(1.2, Math.abs(s) / (s >= 0 ? hr : hl)), k = i * C + c;
        pos.set([q.x - q.dz * s, y, q.z + q.dx * s], k * 3);
        flow.set([t, s, speed * Math.max(0.15, 1 - 0.7 * e * e), white * Math.max(0, 1 - e * e)], k * 4);
        dir.set([q.dx, q.dz], k * 2);
        if (i < n && c < ACROSS) { const a = k, bb = k + C; idx.push(a, bb, a + 1, a + 1, bb, bb + 1); }
      }
    }
    geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('aFlow', new THREE.BufferAttribute(flow, 4));
    geometry.setAttribute('aDir', new THREE.BufferAttribute(dir, 2));
    geometry.setIndex(idx);
  } else {
    // Its outline (a circle, a polygon, or its box), flat at its level. The land round a lake
    // stands above the water (landforms.js lakeBasin), so the sheet's own edge is under ground.
    const spec = body.area?.spec ?? {};
    const shape = spec.poly ? new THREE.ShapeGeometry(new THREE.Shape(spec.poly.map(([x, z]) => new THREE.Vector2(x, -z))))
      : spec.r != null ? new THREE.CircleGeometry(spec.r, 64).translate(spec.x, -spec.z, 0)
        : new THREE.PlaneGeometry(box.w, box.d).translate(box.x0 + box.w / 2, -(box.z0 + box.d / 2), 0);
    geometry = shape.rotateX(-Math.PI / 2).translate(0, body.level, 0);
    const n = geometry.attributes.position.count;
    geometry.setAttribute('aFlow', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    geometry.setAttribute('aDir', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
  geometry.computeVertexNormals();
  // Wound to face up (drawn from above only: one pass, not a transparent double-sided two).
  if (geometry.attributes.normal.getY(0) < 0 && geometry.index) {
    const I = geometry.index.array;
    for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
    geometry.computeVertexNormals();
  }
  const uniforms = {
    uTime: { value: 0 }, uWind: { value: new THREE.Vector2(3, 0) },
    uCalm: { value: body.calm ?? (body.kind === 'marsh' ? 0.08 : 0.2) },
    uDepth: { value: depthTexture(body.surfaceNear, box, river ? 512 : 256) },
    uBox: { value: new THREE.Vector4(box.x0, box.z0, box.w, box.d) },
    tRipple: { value: rippleTexture() },
    uAbsorb: { value: new THREE.Vector3(...(body.absorb ?? ABSORB)) }, uScatter: { value: new THREE.Vector3(...(body.scatter ?? SCATTER)) },
  };
  const mesh = new THREE.Mesh(geometry, bodyMaterial(uniforms, river));
  // Every sight line and bullet is tested against the water (world.raycastTargets): a river runs
  // the length of the map, so without a bounding-volume tree each ray tried all its triangles.
  computeBoundsTree.call(geometry);
  mesh.raycast = acceleratedRaycast;
  mesh.onBeforeRender = (renderer, scene, camera) => grab.take(renderer, scene, camera);
  mesh.grab = grab;                  // (for the dev tools: grab.uniforms.uGrab.value says if the last frame had the copy)
  mesh.receiveShadow = true;
  mesh.userData.noAO = true;
  mesh.userData.water = true;
  mesh.userData.noSnow = true;
  scene.add(mesh);
  return {
    mesh,
    tick(dt, wind) {
      uniforms.uTime.value += dt;
      if (wind) uniforms.uWind.value.set(wind.x, wind.z);
    },
  };
}
