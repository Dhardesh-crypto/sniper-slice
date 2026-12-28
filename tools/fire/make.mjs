// Films of a fuel fireball, a burning wreck's smoke column and a burst of dust, for src/fx/flipbook.js.
//   node tools/fire/make.mjs fuel|plume|dust <out.png> [--cell 512] [--only f,f,f] [--preview]
// Each is a cluster of billows (spheres, their skin pushed out by cellular noise that travels with
// them), marched through as a volume in a headless Chromium on the GPU: about a second a frame.
// Sheet channels: R how hot, G the light on the smoke (key from the upper left), B how much it hides.
import { spawn } from 'node:child_process';
import { readdirSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { SPEC, page } from './volume.js';

const A = process.argv.slice(2), [kind, out] = A, opt = (k, d) => (A.includes(k) ? A[A.indexOf(k) + 1] : d);
const spec = SPEC[kind], cell = +opt('--cell', spec.cell), preview = A.includes('--preview');
const frames = opt('--only') ? opt('--only').split(',').map(Number) : Array.from({ length: spec.frames }, (_, i) => i);
const cols = opt('--only') ? Math.min(6, frames.length) : spec.cols;

const root = join(homedir(), 'Library/Caches/ms-playwright'), PORT = 9361, sleep = (ms) => new Promise(r => setTimeout(r, ms));
const exe = readdirSync(root).filter(d => d.startsWith('chromium_headless_shell')).sort().reverse().map(d => join(root, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell')).find(existsSync);
const browser = spawn(exe, [`--remote-debugging-port=${PORT}`, '--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'fire-'))}`, 'about:blank'], { stdio: 'ignore' });
process.on('exit', () => { try { browser.kill('SIGKILL'); } catch { /* gone */ } });
let url;
for (let i = 0; i < 50 && !url; i++) { try { url = (await (await fetch(`http://localhost:${PORT}/json/list`)).json()).find(t => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* not up */ } if (!url) await sleep(200); }
const ws = new WebSocket(url); await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 1; const waiting = new Map();
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d); waiting.delete(d.id); });
const evaluate = async (expression) => {
  const r = await new Promise(res => { waiting.set(id, res); ws.send(JSON.stringify({ id: id++, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description);
  return r.result.result.value;
};
const t0 = Date.now();
await evaluate(`(${page})(${JSON.stringify({ kind, cell, cols, frames, preview, spec })})`);
for (let i = 0; i < frames.length; i++) await evaluate(`draw(${i})`);
const b64 = await evaluate('finish()');
writeFileSync(out, Buffer.from(b64, 'base64'));
console.log(kind, frames.length, 'frames,', ((Date.now() - t0) / 1000).toFixed(1), 's ->', out);
process.exit(0);
