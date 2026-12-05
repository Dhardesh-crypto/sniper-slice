// Shafts of sunlight in the haze (a trial, 5 Dec 2026, after Yuri Artiukh's "Nest" beech wood:
// the method is from his notes, none of his code). The haze between the eye and whatever a pixel
// shows is marched in steps, and at each step the sun's own shadow map says whether sunlight reaches
// that bit of air; where it does, the haze scatters some of it toward the eye, most when looking
// toward the sun. Between the trunks and through gaps in the crowns that makes beams; under a
// crown, nothing. The march is done at half size (it's soft), jittered per pixel so 24 steps look
// like many, and blurred a little as it's added to the picture.
//
// Inputs: the scene colour, the depth the ambient-occlusion pass has just drawn (so it costs no
// extra scene render; the shafts run only where the AO does, medium and high quality), and the
// sun's shadow map, which covers 180 m round what you look at (world.js focusShadows). Air outside
// that box is taken as half lit, so the far haze glows a little but carries no beams.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const MarchShader = {
  uniforms: {
    tDepth: { value: null }, tShadow: { value: null },
    uShadowMatrix: { value: new THREE.Matrix4() },
    uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
    uCamPos: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uDensity: { value: 0.03 }, uMaxDist: { value: 110 }, uFrame: { value: 0 }, uG: { value: 0.62 },
    uGround: { value: 0 }, uThin: { value: 8 },
  },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    precision highp float; precision highp sampler2DShadow;
    uniform sampler2D tDepth; uniform sampler2DShadow tShadow;
    uniform mat4 uShadowMatrix, uProjInv, uCamWorld; uniform vec3 uCamPos, uSunDir;
    uniform float uDensity, uMaxDist, uFrame, uG, uGround, uThin;
    varying vec2 vUv;
    const int STEPS = 24;
    float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }   // interleaved gradient noise
    float sunAt(vec3 w) {
      vec4 s = uShadowMatrix * vec4(w, 1.0); s.xyz /= s.w;
      if (any(lessThan(s.xyz, vec3(0.0))) || any(greaterThan(s.xyz, vec3(1.0)))) return 0.5;
      return texture(tShadow, s.xyz);
    }
    void main() {
      float d = texture2D(tDepth, vUv).x;
      vec4 v = uProjInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); v /= v.w;
      vec3 end = (uCamWorld * vec4(v.xyz, 1.0)).xyz;
      vec3 ray = end - uCamPos; float len = length(ray); vec3 dir = ray / len;
      if (d >= 1.0) len = uMaxDist;                                   // the sky: the air in front of it
      len = min(len, uMaxDist);
      float start = 2.5;                                              // the first metres clear, so nothing near is fogged over
      if (len <= start) { gl_FragColor = vec4(0.0); return; }
      float dt = (len - start) / float(STEPS);
      float j = fract(ign(gl_FragCoord.xy) + uFrame * 0.618034);
      float acc = 0.0;
      for (int i = 0; i < STEPS; i++) {
        float t = start + (float(i) + j) * dt;
        vec3 p = uCamPos + dir * t;
        float rho = uDensity * exp(-max(p.y - uGround, 0.0) / uThin);   // the haze thins upward
        acc += sunAt(p) * rho * exp(-uDensity * t) * dt;
      }
      float c = dot(dir, uSunDir), g2 = uG * uG;
      float hg = (1.0 - g2) / pow(1.0 + g2 - 2.0 * uG * c, 1.5);         // Henyey-Greenstein: bright toward the sun
      gl_FragColor = vec4(vec3(acc * (0.25 + hg)), 1.0);
    }`,
};

const AddShader = {
  uniforms: { tDiffuse: { value: null }, tShafts: { value: null }, uTexel: { value: new THREE.Vector2() }, uColor: { value: new THREE.Color() } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse, tShafts; uniform vec2 uTexel; uniform vec3 uColor; varying vec2 vUv;
    void main() {
      vec3 s = texture2D(tShafts, vUv).rgb * 0.36;
      s += (texture2D(tShafts, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tShafts, vUv - vec2(uTexel.x, 0.0)).rgb
          + texture2D(tShafts, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tShafts, vUv - vec2(0.0, uTexel.y)).rgb) * 0.12;
      s += (texture2D(tShafts, vUv + uTexel).rgb + texture2D(tShafts, vUv - uTexel).rgb
          + texture2D(tShafts, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture2D(tShafts, vUv + vec2(-uTexel.x, uTexel.y)).rgb) * 0.04;
      vec4 c = texture2D(tDiffuse, vUv);
      gl_FragColor = vec4(c.rgb + s * uColor, c.a);
    }`,
};

export class ShaftsPass extends Pass {
  constructor(camera, sun, getDepth) {
    super();
    this.camera = camera; this.sun = sun; this.getDepth = getDepth;
    this.strength = 1; this.eye = 2;
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.march = new THREE.ShaderMaterial({ ...MarchShader, uniforms: THREE.UniformsUtils.clone(MarchShader.uniforms), depthTest: false, depthWrite: false });
    this.add = new THREE.ShaderMaterial({ ...AddShader, uniforms: THREE.UniformsUtils.clone(AddShader.uniforms), depthTest: false, depthWrite: false });
    this.quad = new FullScreenQuad(this.march);
    this.frame = 0;
  }

  // density: the haze the beams are lit in (per metre; thicker than the map's fog, which is how far
  // you see, not how much light the air catches); thin: metres over which it halves upward, so the
  // air above the crowns (which the AO's depth doesn't hold: it skips them) stays dark; strength:
  // how bright the beams are.
  configure({ density = 0.03, strength = 1, thin = 8, maxDist = 110 } = {}) {
    const u = this.march.uniforms;
    u.uDensity.value = density; u.uThin.value = thin; u.uMaxDist.value = maxDist;
    this.strength = strength;
  }

  setSize(w, h) {
    const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1);
    this.target.setSize(W, H);
    this.add.uniforms.uTexel.value.set(1 / W, 1 / H);
  }

  render(renderer, writeBuffer, readBuffer) {
    const sun = this.sun, depth = this.getDepth();
    if (!sun?.shadow?.map?.depthTexture || !depth) {     // (nothing to march yet: pass the picture through)
      this.add.uniforms.tDiffuse.value = readBuffer.texture; this.add.uniforms.uColor.value.setRGB(0, 0, 0);
      this.quad.material = this.add; renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(renderer);
      return;
    }
    const u = this.march.uniforms, cam = this.camera;
    u.tDepth.value = depth;
    u.tShadow.value = sun.shadow.map.depthTexture;
    u.uShadowMatrix.value.copy(sun.shadow.matrix);
    u.uProjInv.value.copy(cam.projectionMatrixInverse);
    u.uCamWorld.value.copy(cam.matrixWorld);
    u.uCamPos.value.setFromMatrixPosition(cam.matrixWorld);
    u.uGround.value = u.uCamPos.value.y - this.eye;   // (the haze measured up from about where you stand)
    u.uSunDir.value.subVectors(sun.position, sun.target.position).normalize();
    u.uFrame.value = this.frame++ % 64;
    this.quad.material = this.march;
    renderer.setRenderTarget(this.target);
    this.quad.render(renderer);

    const a = this.add.uniforms;
    a.tDiffuse.value = readBuffer.texture; a.tShafts.value = this.target.texture;
    a.uColor.value.copy(sun.color).multiplyScalar(sun.intensity * this.strength * 0.14);   // (strength 1: as tuned in the misty forest)
    this.quad.material = this.add;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() { this.target.dispose(); this.march.dispose(); this.add.dispose(); this.quad.dispose(); }
}
