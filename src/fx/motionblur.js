// Motion blur from the camera's own movement: each pixel's spot in the world is found from the depth,
// looked up where the last frame's camera saw it, and the picture smeared along the way between, as a
// film camera's half-open shutter would. What is within arm's reach (your own man, the rifle) moves
// with the camera and stays sharp. The same amount at any frame rate; none across a cut.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const SHUTTER = 0.5 / 24;     // s the shutter is open: half a film frame
const MOST = 0.045;           // of the screen: the longest smear

export class MotionBlurPass extends Pass {
  constructor(camera, getDepth) {
    super();
    this.camera = camera; this.getDepth = getDepth; this.on = true;
    this.last = new THREE.Matrix4(); this.lastPos = new THREE.Vector3(); this.lastDir = new THREE.Vector3(); this.lastCam = null; this.lastFov = 0; this.t = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uToLast: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uScale: { value: 0 }, uNear: { value: new THREE.Vector2(3, 7) } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        uniform sampler2D tDiffuse, tDepth; uniform mat4 uToLast, uProjInv; uniform float uScale; uniform vec2 uNear; varying vec2 vUv;
        float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
        float far(vec2 uv) { vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, texture2D(tDepth, uv).x * 2.0 - 1.0, 1.0); return smoothstep(uNear.x, uNear.y, -v.z / v.w); }
        void main() {
          vec4 c = texture2D(tDiffuse, vUv);
          float away = far(vUv);
          if (uScale <= 0.0 || away <= 0.0) { gl_FragColor = c; return; }
          vec4 p = uToLast * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, vUv).x * 2.0 - 1.0, 1.0);
          vec2 v = (vUv - (p.xy / p.w * 0.5 + 0.5)) * uScale;
          float l = length(v); v *= min(1.0, ${MOST} / max(l, 1e-5)) * away;
          if (l < 0.0006) { gl_FragColor = c; return; }
          float j = ign(gl_FragCoord.xy) - 0.5, n = 1.0; vec3 sum = c.rgb;
          for (int i = 0; i < 9; i++) {
            vec2 q = vUv + v * ((float(i) + 0.5 + j) / 9.0 - 0.5);
            float k = far(q);                                       // (your own man never smears into the land)
            sum += min(texture2D(tDiffuse, q).rgb, vec3(24.0)) * k; n += k;
          }
          gl_FragColor = vec4(sum / n, c.a);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
    this._vp = new THREE.Matrix4(); this._dir = new THREE.Vector3();
  }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.mat.uniforms, cam = this.camera, now = performance.now(), dt = (now - this.t) / 1000, depth = this.getDepth();
    const dir = cam.getWorldDirection(this._dir), pos = cam.matrixWorld.elements;
    // A cut (another camera, a jump, a zoom step), a first frame or a long pause: nothing to smear.
    const jump = Math.hypot(pos[12] - this.lastPos.x, pos[13] - this.lastPos.y, pos[14] - this.lastPos.z);
    const cut = this.lastCam !== cam || jump > 4 || dir.dot(this.lastDir) < 0.7 || Math.abs(cam.fov - this.lastFov) > 6 || dt > 0.12 || dt <= 0;
    u.uScale.value = cut || !depth ? 0 : Math.min(2.5, SHUTTER / dt);
    this._vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    u.uProjInv.value.copy(cam.projectionMatrixInverse);
    u.uToLast.value.copy(this._vp).invert().premultiply(this.last);
    u.tDiffuse.value = readBuffer.texture; u.tDepth.value = depth;
    this.last.copy(this._vp); this.lastPos.set(pos[12], pos[13], pos[14]); this.lastDir.copy(dir); this.lastCam = cam; this.lastFov = cam.fov; this.t = now;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() { this.mat.dispose(); this.quad.dispose(); }
}
