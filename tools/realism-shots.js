// Dev tool: fixed views of Operation Black Pine's stream and woods, drawn through the whole post
// chain (as look-shots.js does), for before-and-after pictures of the water and the trees:
//   stream     on the bank of the stream, eye height, looking down it (normal view)
//   streamScope   the stream in its dale, 100 m off and 43 m below the hill west of the start, through the 4× scope (7.5° vertical)
//   woods50 / woods150 / woods300   the forest through the 4× scope, the crown aimed at 47, 141, 290 m off
//   woodsEye   the 141 m view with the eye (55°): everything past 55 m is a far tree
// Every view is worked out from the mission's own points, so the same code gives the same pictures.
// haze: the mist's density times this for the pictures (Black Pine's own mist hides 300 m: 1/3 shows it).
// bench: instead of pictures, each view's frame time (ms), draw calls and thousands of triangles.
// Returns { name: dataURL }; tools/realism-shots.mjs drives it from Node and saves the files.
// In the running game's console (mission 'forest', prepared with look-shots.js prepare()):
//   const s = await import('/tools/realism-shots.js'); await s.shots()
export async function shots({ W = 1200, H = 750, only = null, haze = 1, bench = false } = {}) {
  while (!window.game?.world?.spawn) await new Promise(r => setTimeout(r, 300));
  while (performance.now() < 15000) await new Promise(r => setTimeout(r, 300));   // (the skins and far country load late)
  document.getElementById('menu').style.display = 'none';
  const g = window.game, THREE = g.THREE, R = g.renderer, w = g.world;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const floor = (x, z, up) => V(x, w.floorAt(x, z, 500) + up, z);
  const sp = w.spawn.clone();
  const SCOPE = 7.5;
  const views = {
    stream: { from: floor(236, 168, 1.7), to: floor(226, 181, 0), fov: 55 },
    streamScope: { from: floor(194, 295, 1.7), to: floor(211, 196, 0.6), fov: SCOPE },
    // (each a clear line from open ground to the middle of a crown, found by a search over the
    // firebreak and the hills: nothing between, terrain, trunk, crown or building)
    woods50: { from: floor(200, 120, 1.7), to: floor(181.9, 163.8, 9), fov: SCOPE },     // from the firebreak, 47 m
    woods150: { from: floor(200, -60, 1.7), to: floor(339.6, -37.5, 9), fov: SCOPE },    // from the firebreak, 141 m
    woods300: { from: floor(194, 295, 1.7), to: floor(281.4, 18.9, 9), fov: SCOPE },     // from the hill west of the start, 290 m
    woodsEye: { from: floor(200, -60, 1.7), to: floor(339.6, -37.5, 6), fov: 55 },       // the 141 m view without the scope (past 55 m: far trees)
  };
  const me = g.avatar.root, out = {}, pr0 = g.post.pixelRatio, fog = w.scene.fog, d0 = fog?.density;
  if (fog?.density) fog.density *= haze;
  g.post.setPixelRatio(1); R.setSize(W, H, false); g.post.setSize(W, H);
  for (const [k, v] of Object.entries(views)) {
    if (only && !only.includes(k)) continue;
    g.player.pos.copy(v.from).setY(w.floorAt(v.from.x, v.from.z, 500));
    g.advance(0.1);
    const cam = new THREE.PerspectiveCamera(v.fov, W / H, 0.05, 3000);
    cam.position.copy(v.from); cam.lookAt(v.to); cam.updateMatrixWorld();
    w.cullTrees?.(cam.position, Math.tan(THREE.MathUtils.degToRad(55) / 2) / Math.tan(THREE.MathUtils.degToRad(v.fov) / 2));
    w.focusShadows?.(v.to);
    me.visible = false;
    g.post.setCamera(cam);
    g.post.draw();
    if (bench) {
      // The view's cost: 40 draws through the post chain, waited for (a pixel read after each ten),
      // and its draw calls and triangles (the shadow map drawn too, as on every other frame).
      const gl = R.getContext(), px = new Uint8Array(4);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const t0 = performance.now();
      for (let i = 0; i < 40; i++) { g.post.draw(); if (i % 10 === 9) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
      const ms = (performance.now() - t0) / 40;
      R.info.autoReset = false; R.info.reset(); R.shadowMap.needsUpdate = true; g.post.draw();
      out[k] = { ms: +ms.toFixed(2), calls: R.info.render.calls, ktris: Math.round(R.info.render.triangles / 1000) };
      R.info.autoReset = true;
      g.post.setCamera(g.camera); me.visible = true;
      continue;
    }
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    c.getContext('2d').drawImage(R.domElement, 0, 0, W, H);
    g.post.setCamera(g.camera);
    me.visible = true;
    out[k] = c.toDataURL('image/jpeg', 0.9);
  }
  if (fog?.density) fog.density = d0;
  g.player.pos.copy(sp);
  R.setSize(innerWidth, innerHeight, false); g.post.setPixelRatio(pr0);
  return out;
}
