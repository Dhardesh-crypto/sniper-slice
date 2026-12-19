// Dev tool: contact sheets of one herd animal (grazing, walking, running) through the post chain,
// POSTed to a receiver on 127.0.0.1:5199 (see snap.js), a hoof-slide measure and a frame time.
//   const s = await import('/tools/herd-shots.js'); await s.sheet('name', 'horse', 'flee')
const T = () => game.THREE;
export function stage(kind, state, x = 100, z = 25, yaw = Math.PI / 2, v = null) {
  const a = game.herd.find(h => h.kind === kind);
  a.root.position.set(x, 0, z); a.root.rotation.y = yaw; a.look = 9; a.shuffle = -0.1; a.idle = 99;
  const d = 60; a.state = state; a.t = state === 'graze' ? 99 : 60;
  a.goal = new (T()).Vector3(x + Math.sin(yaw) * d, 0, z + Math.cos(yaw) * d);
  a.v = state === 'graze' ? 0 : v ?? (state === 'flee' ? a.spec.run : a.spec.walk);
  return a;
}
function shot(a, { side = 1.5708, dist = 5, up = 0.5, fov = 40, w = 480, h = 360, look = 0.85 } = {}) {
  const g = game, THREE = T(), R = g.renderer, p = a.root.position, yaw = a.root.rotation.y + side;
  const cam = new THREE.PerspectiveCamera(fov, w / h, 0.05, 3000);
  cam.position.set(p.x + Math.sin(yaw) * dist, p.y + look + up, p.z + Math.cos(yaw) * dist);
  cam.lookAt(p.x, p.y + look, p.z); cam.updateMatrixWorld();
  g.world.cullTrees?.(cam.position, 1); g.world.focusShadows?.(p.clone()); R.shadowMap.needsUpdate = true;
  g.post.setCamera(cam); g.post.draw();
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(R.domElement, 0, 0, w, h); g.post.setCamera(g.camera);
  return c;
}
async function post(name, c) { return (await fetch('http://127.0.0.1:5199/?n=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.9) })).text(); }
export async function sheet(name, kind, state, { n = 8, cols = 4, every = 5, settle = 0.5, view = {}, v = null, at = [100, 25], yaw = Math.PI / 2, then = null } = {}) {
  document.getElementById('menu').style.display = 'none'; game.stealth.wariness = 0;
  game.world.scene.traverse(o => { if (o.isSkinnedMesh && !o.userData.animal) o.visible = false; });
  const R = game.renderer, pr = game.post.pixelRatio;
  game.herd.forEach((h, i) => { h.root.position.set(160 + i * 8, 0, 100); h.state = 'graze'; h.t = 999; h.v = 0; });   // (the others out of the way)
  game.player.pos.set(85, game.world.floorAt(85, 60, 500), 60);
  const a = stage(kind, state, ...at, yaw, v); then?.(a); game.advance(settle);
  game.avatar.root.visible = false;
  game.post.setPixelRatio(1); R.setSize(view.w ?? 480, view.h ?? 360, false); game.post.setSize(view.w ?? 480, view.h ?? 360);
  const W = view.w ?? 480, H = view.h ?? 360, c = document.createElement('canvas'); c.width = W * cols; c.height = H * Math.ceil(n / cols);
  const x = c.getContext('2d');
  for (let i = 0; i < n; i++) { x.drawImage(shot(a, view), (i % cols) * W, Math.floor(i / cols) * H); game.advance(every / 60); }
  R.setSize(innerWidth, innerHeight, false); game.post.setPixelRatio(pr); game.post.setSize(innerWidth, innerHeight);
  return [await post(name, c), a.state, a.v.toFixed(2), a.anima?.s.gait];
}

// One kind's whole repertoire at a spot `at` [x, z]: grazing (from the side and the front quarter),
// head up, walking, running, falling.
export async function all(tag, kind, at, yaw) {
  const { killAnimal } = await import('/src/world/animals.js');
  const o = { at, yaw }, side = { w: 800, h: 600, dist: 3.6 }, name = (k) => `${tag}_${kind}_${k}`;
  return [
    await sheet(name('graze'), kind, 'graze', { ...o, n: 2, cols: 2, settle: 3, every: 60, view: side }),
    await sheet(name('quarter'), kind, 'graze', { ...o, n: 2, cols: 2, settle: 3, every: 60, view: { ...side, side: 0.8 } }),
    await sheet(name('look'), kind, 'graze', { ...o, n: 4, settle: 2.5, every: 20, then: a => { a.look = 2.4; } }),
    await sheet(name('walk'), kind, 'walk', { ...o, every: 9 }),
    await sheet(name('run'), kind, 'flee', { ...o, every: 5 }),
    await sheet(name('fall'), kind, 'graze', { ...o, n: 4, settle: 0.1, every: 14, then: a => { game.advance(2); killAnimal(a); } }),
  ];
}
// The flattest spot and heading for a 20 m run within r of (x, z).
export async function flat(x, z, r = 40) {
  const { heightAt, keepClear } = await import('/src/world/terrain.js'); let best = [Infinity];
  for (let i = -r; i <= r; i += 8) for (let j = -r; j <= r; j += 8) for (let y = 0; y < 6.28; y += 0.785) {
    const h = heightAt(x + i, z + j); let m = 0;
    for (let d = 0; d <= 20; d += 4) for (const k of [-3, 3]) m = Math.max(m, Math.abs(heightAt(x + i + Math.sin(y) * d + Math.cos(y) * k, z + j + Math.cos(y) * d - Math.sin(y) * k) - h));
    if (m < best[0]) best = [m, [x + i, z + j], y];
  }
  return best;
}
export async function ready() {
  const t = performance.now();
  while (!(window.game && !document.getElementById('play')?.disabled)) { if (performance.now() - t > 25000) return false; await new Promise(r => setTimeout(r, 200)); }
  return true;
}

// The whole bolt, frame by frame (grazing, a shot, off at a run, slowing, grazing again), with a
// turn at the start: the furthest any planted hoof slides in a frame (mm), the furthest any hoof
// jumps in a frame beyond what the gait needs (m), the deepest a hoof goes into the ground (m).
export async function motion(kind) {
  const { heightAt } = await import('/src/world/terrain.js');
  const a = stage(kind, 'graze'); a.home.set(100, 0, 25);
  game.player.pos.set(60, game.world.floorAt(60, -20, 500), -20); game.advance(1);
  game.startle(new (T()).Vector3(110, a.root.position.y, 20), 60); a.t = 4;
  const P = a.anima.feet.map(() => null), gaits = []; let slide = 0, sum = 0, n = 0, jump = 0, jumpAt = '', deep = 0, bad = 0;
  for (let i = 0; i < 60 * 12; i++) {
    game.advance(1 / 60); const p = a.anima.last, g = a.anima.s.gait;
    if (gaits.at(-1)?.[0] !== g) gaits.push([g, +(i / 60).toFixed(2), +a.v.toFixed(1)]);
    p.paws.forEach((w, k) => {
      const q = w.position, o = P[k];
      if (!Number.isFinite(q.x)) bad++;
      if (o) { const d = Math.hypot(q.x - o.x, q.z - o.z); if (w.planted && o.planted) { slide = Math.max(slide, d * 1000); sum += d * 1000; n++; } const j = d - a.v / 60 * 4; if (j > jump) { jump = j; jumpAt = g + '@' + (i / 60).toFixed(2); } }
      deep = Math.min(deep, q.y - heightAt(q.x, q.z)); P[k] = { x: q.x, z: q.z, planted: w.planted };
    });
  }
  return { kind, gaits, slideMax: +slide.toFixed(1), slideMean: +(sum / n).toFixed(2), jump: +jump.toFixed(3), jumpAt, deep: +deep.toFixed(3), bad, state: a.state };
}
// Frame time with the herd about the player, as tools/bench.js measures it.
export async function bench(near = 8) {
  document.getElementById('menu').style.display = 'none'; const g = game, R = g.renderer, gl = R.getContext(), px = new Uint8Array(4);
  g.stealth.wariness = 0; g.player.pos.set(100, g.world.floorAt(100, 25 + near + 6, 500), 25 + near + 6);
  const hold = () => g.herd.forEach((h, i) => { h.root.position.set(92 + i * 4, 0, 25); h.spec = { ...h.spec, shy: 0 }; h.root.rotation.y = 1.57; h.state = 'walk'; h.goal = new (T()).Vector3(92 + i * 4 + 40, 0, 25); });
  hold(); g.advance(0.5); g.aimAt(100, g.herd[0].root.position.y + 1, 25);
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), ms = [];
  for (let r = 0; r < 5; r++) { hold(); g.advance(0.1); sync(); const t = performance.now(); for (let i = 0; i < 90; i++) g.advance(1 / 60); sync(); ms.push(+((performance.now() - t) / 90).toFixed(2)); }
  R.info.autoReset = false; R.info.reset(); g.advance(1 / 60); g.advance(1 / 60);
  const o = { ms, median: [...ms].sort((a, b) => a - b)[2], calls: Math.round(R.info.render.calls / 2), ktris: Math.round(R.info.render.triangles / 2000) }; R.info.autoReset = true;
  if (g.herd[0].anima) { const t = performance.now(); for (let i = 0; i < 2000; i++) g.herd[0].anima.pose(1 / 60); o.poseMs = +((performance.now() - t) / 2000).toFixed(4); }
  return o;
}
// Every animal of this mission where it stands, grazing.
export async function portraits(name) {
  document.getElementById('menu').style.display = 'none'; const g = game, R = g.renderer, pr = g.post.pixelRatio, w = 480, h = 360;
  g.stealth.wariness = 0; g.herd.forEach(a => { a.state = 'graze'; a.t = 999; a.look = 99; a.shuffle = -0.1; a.idle = 999; }); g.advance(3);
  g.avatar.root.visible = false; g.post.setPixelRatio(1); R.setSize(w, h, false); g.post.setSize(w, h);
  const c = document.createElement('canvas'), cols = 5; c.width = w * cols; c.height = h * Math.ceil(g.herd.length / cols);
  g.herd.forEach((a, i) => c.getContext('2d').drawImage(shot(a, { side: 0.9, dist: 5 }), (i % cols) * w, Math.floor(i / cols) * h));
  R.setSize(innerWidth, innerHeight, false); g.post.setPixelRatio(pr); g.post.setSize(innerWidth, innerHeight);
  return [await post(name, c), g.herd.map(a => a.kind + (a.anima ? '*' : ''))];
}
