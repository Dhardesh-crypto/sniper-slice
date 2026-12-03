// node tools/realism-shots.mjs <tag> [url] [view ...]   (a dev server or vite preview; default http://localhost:5179)
// HAZE=0.33 in the environment: the mist thinned to a third (files <tag>-thin-<view>.jpg).
// BENCH=1: no pictures; each view's GPU frame time, draw calls and triangles, printed (3 runs, the median).
// Loads Operation Black Pine in a headless Chromium on the GPU (seed 4, summer, muted), draws the fixed
// views of tools/realism-shots.js and writes docs/realism/<tag>-<view>.jpg.
import { spawn } from 'node:child_process';
import { readdirSync, existsSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const tag = args.shift() ?? 'now';
const base = args[0]?.startsWith('http') ? args.shift() : 'http://localhost:5179';
const only = args.length ? args : null;
const PORT = +(process.env.SHOTS_CDP_PORT ?? 9351);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const root = join(homedir(), 'Library/Caches/ms-playwright');
const dir = readdirSync(root).filter(d => d.startsWith('chromium_headless_shell')).sort().reverse()
  .map(d => join(root, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell')).find(existsSync);
const browser = spawn(dir, [`--remote-debugging-port=${PORT}`, '--window-size=1200,750', '--mute-audio',
  '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'shots-'))}`, 'about:blank'], { stdio: 'ignore' });
const stop = () => { try { browser.kill('SIGKILL'); } catch { /* gone */ } };
process.on('exit', stop);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { stop(); process.exit(130); });

let wsUrl;
for (let i = 0; i < 50 && !wsUrl; i++) {
  try { wsUrl = (await (await fetch(`http://localhost:${PORT}/json/list`)).json()).find(t => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* not up */ }
  if (!wsUrl) await sleep(200);
}
const ws = new WebSocket(wsUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 1; const waiting = new Map();
ws.addEventListener('message', (m) => { const msg = JSON.parse(m.data); if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); } });
const send = (method, params = {}) => new Promise(res => { const n = id++; waiting.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text);
  return r.result?.result?.value;
};
await send('Page.enable'); await send('Runtime.enable');
const url = base + '/?mute';
await send('Page.navigate', { url }); await sleep(1500);
await evaluate(`(() => { sessionStorage.setItem('sniper-slice.seed', '4'); sessionStorage.setItem('sniper-slice.mission', 'forest');
  const k = 'sniper-slice.settings', s = JSON.parse(localStorage.getItem(k) || '{}'); localStorage.setItem(k, JSON.stringify({ ...s, season: 'summer', hints: false })); return true; })()`);
await send('Page.reload'); await sleep(2000);
const t0 = Date.now();
while (!(await evaluate(`!!(window.game && document.getElementById('play') && !document.getElementById('play').disabled)`))) {
  if (Date.now() - t0 > 120000) throw new Error('never loaded');
  await sleep(500);
}
const gl = await evaluate(`(() => { const c = game.renderer.getContext(), e = c.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })()`);
console.log('renderer:', gl);
if (process.env.BENCH) {
  const runs = [];
  for (let i = 0; i < 3; i++) runs.push(await evaluate(`import('/tools/realism-shots.js').then(s => s.shots({ only: ${JSON.stringify(only)}, haze: ${+(process.env.HAZE ?? 1)}, bench: true }))`));
  for (const k of Object.keys(runs[0])) {
    const ms = runs.map(r => r[k].ms).sort((a, b) => a - b)[1];
    console.log(`${k.padEnd(12)} ${ms.toFixed(2)} ms · ${runs[0][k].calls} calls · ${runs[0][k].ktris} k triangles`);
  }
  stop(); process.exit(0);
}
const pics = await evaluate(`import('/tools/realism-shots.js').then(s => s.shots({ only: ${JSON.stringify(only)}, haze: ${+(process.env.HAZE ?? 1)} }))`);
mkdirSync('docs/realism', { recursive: true });
for (const [k, d] of Object.entries(pics)) {
  const f = `docs/realism/${tag}${process.env.HAZE ? '-thin' : ''}-${k}.jpg`;
  writeFileSync(f, Buffer.from(d.split(',')[1], 'base64'));
  console.log(f);
}
stop();
process.exit(0);
