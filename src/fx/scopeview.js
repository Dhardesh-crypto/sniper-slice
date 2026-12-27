// Looking through the rifle's scope. Raising it, a real scope comes up from the right and the eye
// moves in behind it: at first the glass shows only a small bright disc (as a real one does until
// your eye is at the right distance), then the picture opens up until it fills the view. The glass
// holds the world drawn a second time through a narrow lens, on the same line as the camera, so
// the last frame of the move and the first scoped frame are the same picture. Only those few frames
// pay for two views; once in, the game draws one, and this only adds the shadow round the edge,
// which wanders a little with your breath and closes in when the rifle kicks.
// Nothing here touches the aim: the bullet still goes along the camera's line.
import * as THREE from 'three';

export const SCOPE_MOVE = { from: 0.3, in: 0.9 };   // of arsenal.aim: the scope appears, the eye is in
const GLASS = 0.0185;                                // m, the eyepiece's radius
const FAR = 0.24, NEAR = 0.0115;                     // m from the eye to the eyepiece, at the two ends
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => x * x * x * (x * (x * 6 - 15) + 10);

// The dark edge: soft, wider than high, `c` its centre (in half-heights).
const EDGE = `
  uniform vec2 uShift; uniform float uClose; uniform vec2 uRes;
  float edge(vec2 frag) {
    vec2 p = (frag - 0.5 * uRes) / (0.5 * uRes.y);
    p.x *= 1.78 * uRes.y / uRes.x * 0.72;
    return smoothstep(0.92 - uClose, 1.5 - uClose * 0.8, length(p - uShift));
  }`;

export class ScopeView {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.002, 5);
    this.lens = new THREE.PerspectiveCamera(7.5, 1, 0.05, 3000);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.root = new THREE.Group();          // turned with the camera, so the sun and sky light it as they should
    this.scene.add(this.root, this.sun, this.sun.target);
    this.target = null;
    this.glass = null;                      // {x, y, r} in CSS pixels while the eye moves in: the HUD cuts the reticle to it
    this.shift = new THREE.Vector2();
    this.t = 0;

    this.edgeU = { uShift: { value: this.shift }, uClose: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } };
    this.glassMat = new THREE.ShaderMaterial({
      uniforms: { ...this.edgeU, tView: { value: null }, uCentre: { value: new THREE.Vector2() }, uPupil: { value: 0.2 }, uOff: { value: new THREE.Vector2() }, uIn: { value: 0 },
        uWarm: { value: new THREE.Vector3(1, 1, 1) }, uSaturation: { value: 1 }, uContrast: { value: 1.06 } },
      vertexShader: 'varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec2 vP; uniform sampler2D tView; uniform vec2 uCentre, uOff; uniform float uPupil, uIn, uSaturation, uContrast; uniform vec3 uWarm;
        ${EDGE}
        void main() {
          vec2 frag = gl_FragCoord.xy;
          vec3 c = texture2D(tView, clamp((frag - uCentre) / uRes + 0.5, 0.0, 1.0)).rgb * uWarm;   // (the picture hangs still behind the glass)
          c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uSaturation);
          c = max((c - 0.18) * uContrast + 0.18, 0.0);
          float open = 1.0 - smoothstep(uPupil * 0.8, uPupil * 1.12, length(vP - uOff));
          open *= 1.0 - edge(frag) * uIn;
          gl_FragColor = vec4(c * open + vec3(0.004, 0.005, 0.007), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.edgeScene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.edgeU, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `${EDGE} void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, edge(gl_FragCoord.xy)); }`,
    }));
    quad.frustumCulled = false;
    this.edgeScene.add(quad);
    this.model = buildScope(this.glassMat);
    this.root.add(this.model);
  }

  // After the world is drawn. k: arsenal.aim for a scoped rifle (0 for anything else).
  draw(dt, k, { camera, scene, arsenal, sunLight, sunDir, post, fov }) {
    this.glass = null;
    if (k <= SCOPE_MOVE.from) return;
    const R = this.renderer, size = R.getDrawingBufferSize(this.edgeU.uRes.value), aspect = size.x / size.y;
    this.t += dt;
    // The edge drifts with the breath (held still when you hold it) and jumps with the recoil.
    const calm = arsenal.holding ? 0.25 : 1, s = arsenal.sway;
    this.shift.set(Math.sin(this.t * 0.9) * 0.012 * calm - s.yaw * 9, Math.sin(this.t * 1.5) * 0.02 * calm + s.pitch * 9 - arsenal.viewKick * 0.35);
    this.edgeU.uClose.value = Math.min(0.45, arsenal.viewKick * 0.4);
    const auto = R.autoClear; R.autoClear = false;

    if (k > SCOPE_MOVE.in) {
      R.setRenderTarget(null);
      R.render(this.edgeScene, camera);
      R.autoClear = auto;
      return;
    }

    const e = ease(clamp01((k - SCOPE_MOVE.from) / (SCOPE_MOVE.in - SCOPE_MOVE.from)));
    // The world through the glass.
    const W = Math.round(size.x * 0.75), H = Math.round(size.y * 0.75);
    this.target ??= new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
    if (this.target.width !== W || this.target.height !== H) this.target.setSize(W, H);
    this.lens.fov = fov; this.lens.aspect = aspect; this.lens.updateProjectionMatrix();
    this.lens.position.copy(camera.position); this.lens.quaternion.copy(camera.quaternion); this.lens.updateMatrixWorld();
    R.autoClear = true;
    R.setRenderTarget(this.target);
    R.render(scene, this.lens);
    R.autoClear = false;

    // The scope itself, from low on the right to dead ahead, closing in evenly to the eye.
    const d = FAR * Math.pow(NEAR / FAR, e), away = 1 - e;
    this.model.position.set(0.062 * away * away, -0.075 * away * away, -d);
    this.model.rotation.set(0.16 * away, 0.42 * away, -0.22 * away);
    this.cam.fov = camera.fov; this.cam.aspect = aspect; this.cam.updateProjectionMatrix();
    this.cam.quaternion.copy(camera.quaternion); this.cam.updateMatrixWorld();
    this.root.quaternion.copy(camera.quaternion); this.root.updateMatrixWorld(true);
    this.scene.environment = scene.environment; this.scene.environmentIntensity = scene.environmentIntensity;
    this.sun.color.copy(sunLight.color); this.sun.intensity = sunLight.intensity; this.sun.position.copy(sunDir);

    const g = this.glassMat.uniforms, c = this.model.userData.glass.getWorldPosition(new THREE.Vector3());
    const dist = c.length(); c.project(this.cam);
    g.tView.value = this.target.texture;
    g.uCentre.value.set((c.x * 0.5 + 0.5) * size.x, (c.y * 0.5 + 0.5) * size.y);
    g.uPupil.value = 0.16 + 1.25 * Math.pow(e, 1.6);
    g.uOff.value.set(-0.3 * away * away, 0.25 * away * away);   // (the eye not yet behind the middle of it)
    g.uIn.value = clamp01((e - 0.75) * 4);
    const grade = post.grade.uniforms;
    g.uWarm.value.copy(grade.uWarm.value); g.uSaturation.value = grade.uSaturation.value; g.uContrast.value = grade.uContrast.value;

    R.setRenderTarget(null);
    R.clearDepth();
    R.render(this.scene, this.cam);
    R.autoClear = auto;

    const h = innerHeight, r = GLASS / dist / Math.tan(THREE.MathUtils.degToRad(this.cam.fov) / 2) * h / 2;
    this.glass = { x: (c.x * 0.5 + 0.5) * innerWidth, y: (0.5 - c.y * 0.5) * h, r: r * Math.min(1, g.uPupil.value) };
  }
}

// A 1940s target scope on its rifle, in metres: the eyepiece's rim at the origin, looking along -z.
function buildScope(glassMat) {
  const g = new THREE.Group();
  const worn = wornMap();
  const steel = new THREE.MeshStandardMaterial({ color: 0x1d1c1b, metalness: 0.7, roughness: 0.75, roughnessMap: worn, bumpMap: worn, bumpScale: 0.25 });
  const bright = new THREE.MeshStandardMaterial({ color: 0x3d3b38, metalness: 0.85, roughness: 0.6, roughnessMap: worn });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x0d0d0d, metalness: 0, roughness: 0.85, bumpMap: worn, bumpScale: 0.4 });
  const wood = new THREE.MeshStandardMaterial({ map: walnutMap(), metalness: 0, roughness: 0.8, roughnessMap: worn });
  const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  // A turned part: [radius, distance forward] pairs.
  const turned = (pts, mat, seg = 96) => { const geo = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), seg); geo.rotateX(-Math.PI / 2); return add(geo, mat); };
  const turned2 = (pts, mat, y) => { const m = turned(pts, mat); m.position.y = y; return m; };
  // A knurled ring: fine ridges all round.
  const knurl = (r, len, n, mat) => {
    const s = new THREE.Shape();
    for (let i = 0; i <= n * 4; i++) { const a = i / (n * 4) * Math.PI * 2, q = r * (1 + ([0, 1, 1, 0][i % 4] ? 0.022 : -0.012)); i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(q, 0); }
    return new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: true, bevelSize: r * 0.02, bevelThickness: r * 0.03, bevelSegments: 2 }), mat);
  };
  // Rubber eyecup, its lip rolled, and the wall down to the glass.
  turned([[GLASS, 0.0075], [GLASS, 0.002], [0.0190, 0.0005]], new THREE.MeshBasicMaterial({ color: 0x020202, side: THREE.DoubleSide }), 128);   // (in its own shade)
  turned([[0.0190, 0.0005], [0.0200, 0], [0.0213, 0.0004], [0.0222, 0.002], [0.0225, 0.005], [0.0222, 0.016], [0.0214, 0.0175]], rubber, 128);
  // The eyepiece, focus ring, the tube, and the bell at the far end.
  turned([[0.0205, 0.016], [0.0212, 0.0172], [0.0212, 0.031], [0.0203, 0.0318], [0.0203, 0.0335]], steel);
  const focus = knurl(0.0216, 0.013, 64, steel); focus.position.z = -0.0475; g.add(focus);
  turned([[0.0204, 0.0480], [0.0204, 0.0500], [0.0185, 0.0545], [0.0135, 0.0740], [0.0130, 0.0760], [0.0130, 0.2150], [0.0140, 0.2170], [0.0182, 0.2420], [0.0192, 0.2450], [0.0192, 0.2950], [0.0186, 0.2960]], steel);
  turned([[0.0150, 0.0765], [0.0150, 0.0800], [0.0130, 0.0806]], bright);
  // The turrets, on their saddle: elevation on top, windage on the right.
  turned([[0.0130, 0.1240], [0.0152, 0.1252], [0.0152, 0.1548], [0.0130, 0.1560]], steel);
  for (const side of [0, 1]) {
    const t = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.0088, 0.0098, 0.007, 48), steel); post.position.y = 0.0165;
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.0102, 0.0102, 0.004, 64), bright); dial.position.y = 0.0217;
    const cap = knurl(0.0108, 0.0085, 40, steel); cap.rotation.x = -Math.PI / 2; cap.position.y = 0.024;
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.0006, 0.0014), rubber); slot.position.y = 0.0330;
    t.add(post, dial, cap, slot);
    t.position.z = -0.14; if (side) t.rotation.z = -Math.PI / 2;
    g.add(t);
  }
  // Mount rings with their screws, on a base along the receiver.
  for (const z of [0.098, 0.186]) {
    turned([[0.0130, z - 0.0062], [0.0160, z - 0.0056], [0.0163, z], [0.0160, z + 0.0056], [0.0130, z + 0.0062]], bright);
    add(new THREE.BoxGeometry(0.013, 0.018, 0.0115), steel, 0, -0.0215, -z);
    for (const x of [-1, 1]) {
      add(new THREE.BoxGeometry(0.007, 0.006, 0.0105), bright, x * 0.0175, 0, -z);
      const sc = add(new THREE.CylinderGeometry(0.0023, 0.0023, 0.0015, 20), steel, x * 0.018, 0.0036, -z);
      sc.castShadow = false;
    }
  }
  add(new THREE.BoxGeometry(0.014, 0.006, 0.125), steel, 0, -0.0315, -0.142);
  // The rifle under it: receiver, the bolt with its handle, the barrel and the stock.
  const rod = (r, len, z, y, mat, seg = 48) => { const m = add(new THREE.CylinderGeometry(r, r, len, seg), mat, 0, y, -(z + len / 2)); m.rotation.x = Math.PI / 2; return m; };
  // Receiver: round on top, its tang running back into the wrist of the stock.
  turned2([[0.0095, -0.075], [0.0125, -0.045], [0.0158, -0.02], [0.0165, 0.0], [0.0165, 0.24], [0.0150, 0.26]], steel, -0.050);
  turned2([[0, -0.052], [0.0060, -0.0515], [0.0085, -0.049], [0.0092, -0.044], [0.0092, -0.030], [0.0078, -0.028], [0.0078, 0.03]], bright, -0.0435);   // (the cocking piece)
  rod(0.0115, 0.34, 0.255, -0.050, steel);
  const handle = add(new THREE.CylinderGeometry(0.0042, 0.005, 0.045, 24), bright, 0.026, -0.060, -0.050); handle.rotation.z = -1.05;
  add(new THREE.SphereGeometry(0.0085, 32, 20), bright, 0.048, -0.0725, -0.050);
  // The stock: rings of a rounded section along the rifle: wrist, the swell at the receiver, the fore-end.
  const rings = [[-0.24, 0.021, 0.040, -0.084], [-0.13, 0.018, 0.024, -0.078], [-0.07, 0.018, 0.021, -0.071], [-0.02, 0.022, 0.024, -0.068], [0.06, 0.0235, 0.027, -0.069], [0.22, 0.0225, 0.025, -0.067], [0.42, 0.0195, 0.020, -0.063], [0.6, 0.0165, 0.017, -0.060]];
  const pos = [], uv = [], idx = [], N = 40;
  rings.forEach(([z, w, h, y], k) => { for (let i = 0; i <= N; i++) {
    const a = i / N * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), n = 2 / 2.7;   // (a squarish oval)
    pos.push(Math.sign(c) * Math.abs(c) ** n * w, y + Math.sign(q) * Math.abs(q) ** n * h, -z); uv.push(z * 2.2, i / N);
    if (k && i) { const o = k * (N + 1) + i; idx.push(o, o - 1, o - N - 2, o, o - N - 2, o - N - 1); }
  } });
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); sg.setIndex(idx); sg.computeVertexNormals();
  wood.side = THREE.DoubleSide;
  add(sg, wood);

  const glass = add(new THREE.CircleGeometry(GLASS * 1.002, 96), glassMat, 0, 0, -0.0055);
  g.userData.glass = glass;
  g.traverse(o => { o.frustumCulled = false; });
  return g;
}

// Handled steel: fine scratches and rubbed patches, for the roughness and a little relief.
function wornMap() {
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d');
  x.fillStyle = '#c4c4c4'; x.fillRect(0, 0, n, n);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) {
    const px = rnd() * n, py = rnd() * n, r = 15 + rnd() * 70, g = x.createRadialGradient(px, py, 0, px, py, r), v = rnd() < 0.5 ? 255 : 120;
    g.addColorStop(0, `rgba(${v},${v},${v},0.16)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`);
    x.fillStyle = g; x.fillRect(px - r, py - r, 2 * r, 2 * r);
  }
  for (let i = 0; i < 5000; i++) { const v = 130 + rnd() * 125 | 0; x.fillStyle = `rgba(${v},${v},${v},0.35)`; x.fillRect(rnd() * n, rnd() * n, 1 + rnd(), 1 + rnd()); }
  for (let i = 0; i < 160; i++) {
    const px = rnd() * n, py = rnd() * n, a = rnd() * 6.3, l = 6 + rnd() * 50;
    x.strokeStyle = `rgba(70,70,70,${0.12 + rnd() * 0.3})`; x.lineWidth = 0.4 + rnd() * 0.7;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1); t.anisotropy = 8;
  return t;
}

// Oiled walnut: long wavy grain, along the rifle.
function walnutMap() {
  const w = 1024, h = 256, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.fillStyle = '#4a3020'; x.fillRect(0, 0, w, h);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 420; i++) {
    const y0 = rnd() * h, amp = 2 + rnd() * 6, f = 1 + rnd() * 2, ph = rnd() * 6.3, dark = rnd() < 0.7;
    x.strokeStyle = dark ? `rgba(26,14,8,${0.08 + rnd() * 0.3})` : `rgba(140,96,58,${0.05 + rnd() * 0.16})`; x.lineWidth = 0.5 + rnd() * 2.2;
    x.beginPath(); for (let u = 0; u <= w; u += 16) x.lineTo(u, y0 + Math.sin(u / w * Math.PI * 2 * f + ph) * amp); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
