// Dev tool: the same barrel and the same blast, moment by moment, through the post chain, POSTed to
// a receiver on 127.0.0.1:5199 (see snap.js); and what a blast costs per frame. Open the game with
// and without ?oldfire to compare.
//   const s = await import('/tools/fire-shots.js'); await s.barrel('name'); await s.blast('name'); await s.bench()
const T = () => game.THREE;
async function post(name, c) { return (await fetch('http://127.0.0.1:5199/?n=' + name, { method: 'POST', body: c.toDataURL('image/jpeg', 0.92) })).text(); }
export function hush() {
  document.getElementById('menu').style.display = 'none'; game.stealth.wariness = 0; game.avatar.root.visible = false;
  game.world.scene.traverse(o => { if (o.isSkinnedMesh) o.visible = false; });
}
async function sheet(name, from, to, { n, cols, every, w, h, fov = 45 }) {
  const g = game, R = g.renderer, pr = g.post.pixelRatio, c = document.createElement('canvas');
  c.width = w * cols; c.height = h * Math.ceil(n / cols); const x = c.getContext('2d');
  g.post.setPixelRatio(1); R.setSize(w, h, false); g.post.setSize(w, h);
  const cam = new (T()).PerspectiveCamera(fov, w / h, 0.05, 3000); cam.position.copy(from); cam.lookAt(to); cam.updateMatrixWorld();
  for (let i = 0; i < n; i++) {
    g.world.cullTrees?.(cam.position, 1); g.world.focusShadows?.(to.clone()); R.shadowMap.needsUpdate = true;
    g.post.setCamera(cam); g.post.draw(); x.drawImage(R.domElement, (i % cols) * w, Math.floor(i / cols) * h, w, h); g.post.setCamera(g.camera);
    g.advance(Array.isArray(every) ? every[i] ?? 0.1 : every);
  }
  g.post.setPixelRatio(pr); R.setSize(innerWidth, innerHeight, false); g.post.setSize(innerWidth, innerHeight);
  return post(name, c);
}
const V = (x, y, z) => new (T()).Vector3(x, y, z);
// A barrel, a heading and a spot behind it with nothing in the way, `dist` m back: [barrel, heading].
export function clear(dist, off = 0) {
  const w = game.world, seen = (p, q) => { const h = w.raycastSegment(p, q); return !h || h.soldier || h.distance > p.distanceTo(q) - 0.6; };
  for (let i = 0; i < w.barrels.list.length; i++) for (let k = 0; k < 24; k++) {
    const a = k * Math.PI / 12, b = w.barrels.list[i].at, x = b.x - Math.sin(a) * off, z = b.z - Math.cos(a) * off, y = w.groundAt(x, z);
    const f = V(x + Math.sin(a) * dist, 0, z + Math.cos(a) * dist); f.y = y + (off ? 2.5 : 1.5);
    if (f.y - w.groundAt(f.x, f.z) < 0.8 || f.y - w.groundAt(f.x, f.z) > 5) continue;
    if ([0.6, 2, 5].slice(0, off ? 3 : 2).every(h => [-1, 0, 1].every(s => seen(f, V(x + Math.cos(a) * s * (off ? 2.5 : 0.5), y + h, z - Math.sin(a) * s * (off ? 2.5 : 0.5)))))) return [i, a];
  }
  return [0, 0.7];
}
export async function barrel(name, { dist = 3.2, n = 4, up = 1.5, view = clear(dist) } = {}) {
  const [i, a] = view;
  const b = game.world.barrels.list[i].at, p = game.player.pos;
  p.set(b.x + Math.sin(a) * 9, 0, b.z + Math.cos(a) * 9); p.y = game.world.floorAt(p.x, p.z, 500);
  hush(); game.advance(2); hush();
  return sheet(name, V(b.x + Math.sin(a) * dist, b.y + up, b.z + Math.cos(a) * dist), V(b.x, b.y + 1.0, b.z), { n, cols: n, every: 0.2, w: 480, h: 600 });
}
export async function blast(name, { off = 7, dist = 24, size = 1, view = clear(dist, off) } = {}) {
  const [i, a] = view;
  const b = game.world.barrels.list[i].at, at = V(b.x - Math.sin(a) * off, 0, b.z - Math.cos(a) * off); at.y = game.world.groundAt(at.x, at.z) + 0.3;
  const from = V(at.x + Math.sin(a) * dist, at.y + 2.5, at.z + Math.cos(a) * dist);
  game.player.pos.set(from.x, game.world.floorAt(from.x, from.z, 500), from.z); hush(); game.advance(1); hush();
  game.explosions.visuals(at, size); game.advance(1 / 60);
  return sheet(name, from, V(at.x, at.y + 3, at.z), { n: 8, cols: 4, every: [0.08, 0.12, 0.2, 0.3, 0.4, 0.6, 0.9, 0], w: 560, h: 420, fov: 40 });
}
// Frame time in ms (simulation, render, waiting for the GPU), quiet and with three blasts 12 m off.
export async function bench(rounds = 5) {
  const g = game, gl = g.renderer.getContext(), px = new Uint8Array(4), q = [], f = [];
  const run = (n) => { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < n; i++) g.advance(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t) / n; };
  hush(); g.advance(2); g.camera.updateMatrixWorld();
  const d = g.camera.getWorldDirection(V(0, 0, 0)).setY(0).normalize(), c = g.camera.position.clone().addScaledVector(d, 12);
  for (let r = 0; r < rounds; r++) {
    g.advance(9); q.push(run(60));
    for (const k of [-4, 0, 4]) { const at = V(c.x - d.z * k, 0, c.z + d.x * k); at.y = g.world.groundAt(at.x, at.z) + 0.3; g.explosions.visuals(at, 1); }
    f.push(run(60));
  }
  const med = (a) => +a.sort((x, y) => x - y)[a.length >> 1].toFixed(2);
  return { quiet: med(q), blasts: med(f) };
}
// Old puffs against the new films in one page, turn about, so a busy machine weighs on both alike:
// ms per frame, quiet and with three blasts; the median and every round's difference (new - old).
export async function versus(rounds = 10) {
  const g = game, fx = g.explosions.fx, flip = fx.flip, flames = g.world.barrels.list.map(b => b.flame), all = { old: [], new: [] };
  for (let r = 0; r < rounds; r++) for (const k of r % 2 ? ['old', 'new'] : ['new', 'old']) {
    const on = k === 'new';
    g.advance(9);
    for (const m of flip.cards) { if (!on) m.visible = false; }
    fx.flip = on ? flip : null; g.world.barrels.list.forEach((b, i) => { b.flame = on ? flames[i] : null; });
    all[k].push(await bench(1));
  }
  fx.flip = flip; g.world.barrels.list.forEach((b, i) => { b.flame = flames[i]; });
  const med = (a) => +[...a].sort((x, y) => x - y)[a.length >> 1].toFixed(2), of = (k, w) => all[k].map(x => x[w]);
  const out = {};
  for (const w of ['quiet', 'blasts']) out[w] = { old: med(of('old', w)), new: med(of('new', w)), diff: med(all.new.map((x, i) => x[w] - all.old[i][w])) };
  return out;
}
