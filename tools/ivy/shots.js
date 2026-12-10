// Dev tool: fixed views of the ruined house the ivy grows on (Operation Black Pine, map.cover.ruins[0]),
// drawn through the whole post chain, for before-and-after pictures. tools/ivy/shots.mjs drives it.
const R0 = { x: 55, z: -172, w: 8, d: 6 };
export async function ready() {
  while (!window.game?.world?.spawn) await new Promise(r => setTimeout(r, 300));
  while (performance.now() < 15000) await new Promise(r => setTimeout(r, 300));
  document.getElementById('menu').style.display = 'none';
}
export async function shots({ W = 1200, H = 750, views, haze = 1, bench = false } = {}) {
  await ready();
  const g = window.game, THREE = g.THREE, R = g.renderer, w = g.world;
  const p = (dx, dz, up) => new THREE.Vector3(R0.x + dx, w.floorAt(R0.x + dx, R0.z + dz, 500) + up, R0.z + dz);
  const floor = 62.36, out = {}, pr0 = g.post.pixelRatio, fog = w.scene.fog, d0 = fog?.density, sp = w.spawn.clone();
  if (fog?.density) fog.density *= haze;
  g.post.setPixelRatio(1); R.setSize(W, H, false); g.post.setSize(W, H);
  for (const [k, v] of Object.entries(views)) {
    const from = p(...v.from), to = new THREE.Vector3(R0.x + v.to[0], floor + v.to[2], R0.z + v.to[1]);
    g.player.pos.copy(from).setY(w.floorAt(from.x, from.z, 500));
    g.advance(0.1);
    const cam = new THREE.PerspectiveCamera(v.fov ?? 55, W / H, 0.05, 3000);
    cam.position.copy(from); cam.lookAt(to); cam.updateMatrixWorld();
    w.cullTrees?.(cam.position, 1); w.focusShadows?.(to);
    g.avatar.root.visible = false;
    g.post.setCamera(cam); g.post.draw();
    if (bench) {
      const gl = R.getContext(), px = new Uint8Array(4), read = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      read(); const t0 = performance.now();
      for (let i = 0; i < 40; i++) { g.post.draw(); if (i % 10 === 9) read(); }
      const ms = (performance.now() - t0) / 40;
      R.info.autoReset = false; R.info.reset(); R.shadowMap.needsUpdate = true; g.post.draw();
      out[k] = { ms: +ms.toFixed(2), calls: R.info.render.calls, ktris: Math.round(R.info.render.triangles / 1000) };
      R.info.autoReset = true;
    } else {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      c.getContext('2d').drawImage(R.domElement, 0, 0, W, H);
      out[k] = c.toDataURL('image/jpeg', 0.9);
    }
    g.post.setCamera(g.camera); g.avatar.root.visible = true;
  }
  if (fog?.density) fog.density = d0;
  g.player.pos.copy(sp); R.setSize(innerWidth, innerHeight, false); g.post.setPixelRatio(pr0);
  return out;
}
// The house's walls as plain triangles (world space, metres), for the ivy to grow on: grow.js.
export async function walls() {
  await ready();
  const { world: w, THREE } = window.game, P = [], box = new THREE.Box3(), v = new THREE.Vector3();
  const near = new THREE.Box3(new THREE.Vector3(R0.x - 7, -500, R0.z - 6), new THREE.Vector3(R0.x + 7, 500, R0.z + 6)), names = [];
  w.scene.updateMatrixWorld(true);
  w.scene.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes?.aRuin) return;
    box.setFromObject(o); if (!near.containsBox(box)) return;
    const a = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : a.count;
    names.push([o.position.toArray().map(q => +q.toFixed(2)), +o.rotation.y.toFixed(2), box.min.toArray().map(q => +q.toFixed(2)), box.max.toArray().map(q => +q.toFixed(2))]);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(a, ix ? ix.getX(i) : i).applyMatrix4(o.matrixWorld); P.push(+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)); }
  });
  return { positions: P, names, ground: [-6, -4, -2, 0, 2, 4, 6].map(d => [d, w.floorAt(R0.x + d, R0.z + 3.6, 500), w.floorAt(R0.x + 4.6, R0.z + d * 0.6, 500)]) };
}
// Does it move? The share of pixels of a close view that change over a second, the rain hidden: { ivy on, wind off }.
export async function moves() {
  await ready();
  const g = window.game, THREE = g.THREE, R = g.renderer, w = g.world, gl = R.getContext();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 500); cam.position.set(R0.x + 8, 64, R0.z + 1.5); cam.lookAt(R0.x + 4, 64, R0.z + 1.5); cam.updateMatrixWorld();
  let leaves; w.scene.traverse(o => { if (o.isMesh && o.material?.customProgramCacheKey?.().includes('|ivy')) leaves = o; });
  const rt = new THREE.WebGLRenderTarget(400, 400), sc = new THREE.Scene(); const par = leaves.parent; sc.add(new THREE.AmbientLight(0xffffff, 3)); sc.add(leaves);
  const { windUniforms: u } = await import('/src/world/vegetation.js'), t0 = u.uTime.value, w0 = u.uWind.value.clone(), out = { wind: w0.toArray(), same: leaves.material.customProgramCacheKey().length > 0 };
  const grab = (t, wind) => { u.uTime.value = t; u.uWind.value.copy(wind); R.setRenderTarget(rt); R.clear(); R.render(sc, cam); const p = new Uint8Array(640000); R.readRenderTargetPixels(rt, 0, 0, 400, 400, p); return p; };
  for (const [k, v] of [['wind', new THREE.Vector2(3, 0)], ['still', new THREE.Vector2(0, 0)]]) { const a = grab(100, v), b = grab(101, v); let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i + 1] - b[i + 1]) > 8) n++; out[k] = +(n / 160000 * 100).toFixed(1); }
  R.setRenderTarget(null); u.uTime.value = t0; u.uWind.value.copy(w0); par.add(leaves);
  return out;
}
