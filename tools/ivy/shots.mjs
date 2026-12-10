// node tools/ivy/shots.mjs shots <tag> [&query]   pictures to docs/realism/<tag>-<view>.jpg
// node tools/ivy/shots.mjs bench <tag> [&query]   each view's frame time, draw calls and triangles
// node tools/ivy/shots.mjs walls                  the house's walls to tools/ivy/walls.json, for grow.mjs
// Needs the dev server on 5179. Headless, muted, seed 4, summer (tools/realism-shots.mjs).
import { spawn } from 'node:child_process';
import { readdirSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const [mode = 'shots', tag = 'now', query = ''] = process.argv.slice(2);
const base = 'http://localhost:5179';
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
const url = base + '/?mute' + query;
await send('Page.navigate', { url }); await sleep(1500);
await evaluate(`(() => { sessionStorage.setItem('sniper-slice.seed', '4'); sessionStorage.setItem('sniper-slice.mission', 'forest');
  const k = 'sniper-slice.settings', s = JSON.parse(localStorage.getItem(k) || '{}'); localStorage.setItem(k, JSON.stringify({ ...s, season: "${process.env.SEASON ?? "summer"}", hints: false })); return true; })()`);
await send('Page.reload'); await sleep(2000);
const t0 = Date.now();
while (!(await evaluate(`!!(window.game && document.getElementById('play') && !document.getElementById('play').disabled)`))) {
  if (Date.now() - t0 > 120000) throw new Error('never loaded');
  await sleep(500);
}
const gl = await evaluate(`(() => { const c = game.renderer.getContext(), e = c.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })()`);
console.log('renderer:', gl);
const VIEWS = JSON.parse(readFileSync(new URL('./views.json', import.meta.url)));
const call = (f, o = {}) => evaluate(`import('/tools/ivy/shots.js').then(s => s.${f}(${JSON.stringify(o)}))`);
if (mode === 'walls') {
  const w = await call('walls'); writeFileSync('tools/ivy/walls.json', JSON.stringify(w.positions));
  console.log(w.positions.length / 9, 'triangles'); console.log(JSON.stringify(w.names)); console.log(JSON.stringify(w.ground));
} else if (mode === 'moves') {
  console.log(await call('moves'));
} else if (mode === 'bench') {
  const runs = []; for (let i = 0; i < 5; i++) runs.push(await call('shots', { views: VIEWS, bench: true }));
  for (const k of Object.keys(runs[0])) console.log(k.padEnd(10), runs.map(r => r[k].ms).sort((a, b) => a - b)[2], 'ms', runs[0][k].calls, 'calls', runs[0][k].ktris, 'k triangles');
} else {
  mkdirSync('docs/realism', { recursive: true });
  for (const [k, d] of Object.entries(await call('shots', { views: VIEWS, haze: +(process.env.HAZE ?? 1) }))) {
    const f = `docs/realism/${tag}-${k}.jpg`; writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); console.log(f);
  }
}
stop(); process.exit(0);
