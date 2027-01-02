// node tools/edge-shots.mjs <out dir> <views.json> [tag]     (a dev server or a preview: URL=http://localhost:5179)
// Fixed cameras on the buildings' edges, for before-and-after pictures: each view drawn through the
// whole post chain (as look-shots.js does) in a headless Chromium on the graphics chip, muted.
// views.json: [{ mission, weather?, name, from: [x, y, z], to: [x, y, z], fov?, ground?: true }]
//   js: runs in the page just before the picture (w: the world).
//   film: { secs, fps?, walk?: [x, z] }: a series of frames instead (<tag>-<name>-000.jpg…), the world ticking
//   between them and the camera walking that far; `each` (with js) runs before every frame, t: seconds.
//   ground: both heights count from the floor under the camera. fov 55 is the eye, 7.5 the 4× scope.
// BENCH=1: no pictures, each view's GPU frame time instead (5 runs of 60 draws, the median), draw
// calls and triangles. QUERY='noedges' adds to the page's address. JS='…' (or a file.js) runs once the game is up.
import { spawn } from 'node:child_process';
import { readdirSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const [out, viewsFile, tag = 'now'] = process.argv.slice(2);
const views = JSON.parse(readFileSync(viewsFile, 'utf8'));
const base = process.env.URL ?? 'http://localhost:5179', PORT = +(process.env.SHOTS_CDP_PORT ?? 9361);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const root = join(homedir(), 'Library/Caches/ms-playwright');
const exe = readdirSync(root).filter(d => d.startsWith('chromium_headless_shell')).sort().reverse()
  .map(d => join(root, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell')).find(existsSync);
const browser = spawn(exe, [`--remote-debugging-port=${PORT}`, '--window-size=1200,750', '--mute-audio', '--use-angle=metal', '--enable-gpu',
  '--ignore-gpu-blocklist', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'edges-'))}`, 'about:blank'], { stdio: 'ignore' });
const stop = () => { try { browser.kill('SIGKILL'); } catch { /* gone */ } };
process.on('exit', stop);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { stop(); process.exit(130); });

let wsUrl;
for (let i = 0; i < 50 && !wsUrl; i++) {
  try { wsUrl = (await (await fetch(`http://localhost:${PORT}/json/list`)).json()).find(t => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* not up */ }
  if (!wsUrl) await sleep(200);
}
const ws = new WebSocket(wsUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 1; const waiting = new Map(), errors = new Set();
ws.addEventListener('message', (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
  if (msg.method === 'Runtime.exceptionThrown') errors.add(msg.params.exceptionDetails.exception?.description?.split('\n')[0]);
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.add(msg.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 1500));
});
const send = (method, params = {}) => new Promise(res => { const n = id++; waiting.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text);
  return r.result?.result?.value;
};
await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate', { url: `${base}/?mute${process.env.QUERY ? '&' + process.env.QUERY : ''}` }); await sleep(1200);

// In the page: one view, drawn (or timed).
const SHOT = `async (v, bench) => {
  const g = game, THREE = g.THREE, R = g.renderer, w = g.world, W = 1200, H = 750;
  document.getElementById('menu').style.display = 'none';
  const y0 = v.ground ? w.floorAt(v.from[0], v.from[2], v.under ?? 500) : 0, P = (p) => new THREE.Vector3(p[0], y0 + p[1], p[2]);
  const from = P(v.from), to = P(v.to);
  g.post.setPixelRatio(1); R.setSize(W, H, false); g.post.setSize(W, H);
  g.player.pos.copy(from).setY(w.floorAt(from.x, from.z, 500));
  g.advance(0.1);
  const cam = new THREE.PerspectiveCamera(v.fov ?? 55, W / H, 0.05, 3000);
  cam.position.copy(from); cam.lookAt(to); cam.updateMatrixWorld();
  w.cullTrees?.(cam.position, Math.tan(THREE.MathUtils.degToRad(55) / 2) / Math.tan(THREE.MathUtils.degToRad(v.fov ?? 55) / 2));
  w.focusShadows?.(to);
  if (v.js) eval(v.js);
  w.scene.traverse(o => { if (o.isSkinnedMesh) o.visible = false; });
  g.avatar.root.visible = false;
  g.post.setCamera(cam);
  R.shadowMap.needsUpdate = true;
  g.post.draw(); R.shadowMap.needsUpdate = true; g.post.draw();
  let res;
  if (bench) {
    const gl = R.getContext(), px = new Uint8Array(4), read = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), runs = [];
    read();
    for (let k = 0; k < 5; k++) {
      const t0 = performance.now();
      for (let i = 0; i < 60; i++) { if (i % 2) R.shadowMap.needsUpdate = true; g.post.draw(); if (i % 10 === 9) read(); }
      runs.push((performance.now() - t0) / 60);
    }
    runs.sort((a, b) => a - b);
    R.info.autoReset = false; R.info.reset(); R.shadowMap.needsUpdate = true; g.post.draw();
    res = { ms: +runs[2].toFixed(2), best: +runs[0].toFixed(2), calls: R.info.render.calls, ktris: Math.round(R.info.render.triangles / 1000) };
    R.info.autoReset = true;
  } else if (v.film) {
    const { secs, fps = 20, walk = [0, 0] } = v.film, c = document.createElement('canvas'), x = c.getContext('2d'), n = Math.round(secs * fps); c.width = W; c.height = H; res = [];
    for (let i = 0; i < n; i++) {
      const t = i / fps, k = i / n;
      w.tick(1 / fps);
      cam.position.set(from.x + walk[0] * k, 0, from.z + walk[1] * k); cam.position.y = (v.ground ? w.floorAt(cam.position.x, cam.position.z, 500) : 0) + v.from[1];
      cam.updateMatrixWorld(); w.nearGrass.update(cam.position.x, cam.position.z);
      if (v.film.each) eval(v.film.each);
      for (const s of w.soldiers) s.root.visible = false;
      if (i % 2 === 0) R.shadowMap.needsUpdate = true;
      g.post.draw(); x.drawImage(R.domElement, 0, 0, W, H); res.push(c.toDataURL('image/jpeg', 0.9));
    }
    for (const s of w.soldiers) s.root.visible = true;
  } else {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    c.getContext('2d').drawImage(R.domElement, 0, 0, W, H);
    res = c.toDataURL('image/jpeg', 0.92);
  }
  g.post.setCamera(g.camera); g.avatar.root.visible = true;
  return res;
}`;

mkdirSync(out, { recursive: true });
let at = null;
for (const v of views) {
  const key = v.mission + '/' + (v.weather ?? 'briefed') + (v.season ? '/' + v.season : '');
  if (key !== at) {
    at = key;
    await evaluate(`(() => { sessionStorage.setItem('sniper-slice.seed', '4'); sessionStorage.setItem('sniper-slice.mission', '${v.mission}'); sessionStorage.setItem('sniper-slice.weather', '${v.weather ?? 'briefed'}');
      const k = 'sniper-slice.settings', s = JSON.parse(localStorage.getItem(k) || '{}'); localStorage.setItem(k, JSON.stringify({ ...s, season: '${v.season ?? 'summer'}', hints: false })); return true; })()`);
    await send('Page.reload'); await sleep(1500);
    const t0 = Date.now();
    while (!(await evaluate(`!!(window.game && document.getElementById('play') && !document.getElementById('play').disabled)`))) {
      if (errors.size || Date.now() - t0 > 60000) { console.log('never loaded', errors); stop(); process.exit(1); }
      await sleep(400);
    }
    await evaluate(`new Promise(r => setTimeout(r, Math.max(0, 6000 - performance.now())))`);   // (the skins and far country arrive late)
    if (process.env.JS?.endsWith('.js')) process.env.JS = readFileSync(process.env.JS, 'utf8');
    if (process.env.JS) console.log(key, JSON.stringify(await evaluate(process.env.JS)));
  }
  const r = await evaluate(`(${SHOT})(${JSON.stringify(v)}, ${!!process.env.BENCH})`);
  if (process.env.BENCH) console.log(`${v.name.padEnd(24)} ${r.ms} ms (best ${r.best}) · ${r.calls} calls · ${r.ktris} k triangles`);
  else if (v.film) { r.forEach((f, i) => writeFileSync(join(out, `${tag}-${v.name}-${String(i).padStart(3, '0')}.jpg`), Buffer.from(f.split(',')[1], 'base64'))); console.log(v.name, r.length, 'frames'); }
  else { const f = join(out, `${tag}-${v.name}.jpg`); writeFileSync(f, Buffer.from(r.split(',')[1], 'base64')); console.log(f); }
}
for (const e of errors) console.log('error:', e);
stop();
process.exit(errors.size ? 1 : 0);
