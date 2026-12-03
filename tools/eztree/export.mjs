// node tools/eztree/export.mjs [url]   (the dev server; default http://localhost:5179)
// Grows the ez-tree fir and beech (tools/eztree/grow.js) in a headless Chromium, then writes each as
// public/models/tree_<name>_ez.glb: the meshes 'trunk' and 'crown' with their materials, the WebP
// textures of tools/eztree/tex embedded as they are (EXT_texture_webp), the crown cut out by its
// alpha and seen from both sides; then meshopt-compressed like every model (npm run compress).
import { spawn, execFileSync } from 'node:child_process';
import { readdirSync, existsSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';

const base = process.argv[2] ?? 'http://localhost:5179', PORT = 9361;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const root = join(homedir(), 'Library/Caches/ms-playwright');
const exe = readdirSync(root).filter(d => d.startsWith('chromium_headless_shell')).sort().reverse()
  .map(d => join(root, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell')).find(existsSync);
const browser = spawn(exe, [`--remote-debugging-port=${PORT}`, '--window-size=1400,800', '--use-angle=metal', '--enable-gpu',
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'eztree-'))}`, 'about:blank'], { stdio: 'ignore' });
process.on('exit', () => { try { browser.kill('SIGKILL'); } catch { /* gone */ } });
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
await send('Page.navigate', { url: `${base}/tools/eztree/` });
for (let i = 0; i < 120 && !(await evaluate('!!window.__grown').catch(() => false)); i++) await sleep(500);
console.log(JSON.stringify(await evaluate('stats()')));
const glbs = await evaluate('exportAll()');

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const tex = (doc, name, f) => doc.createTexture(name).setImage(readFileSync(`tools/eztree/tex/${f}.webp`)).setMimeType('image/webp').setURI(`${f}.webp`);
for (const [name, b64] of Object.entries(glbs)) {
  const doc = await io.readBinary(new Uint8Array(Buffer.from(b64, 'base64')));
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const bark = doc.createMaterial('trunk').setBaseColorTexture(tex(doc, 'bark', `${name}_bark`)).setNormalTexture(tex(doc, 'bark_n', `${name}_bark_n`))
    .setRoughnessFactor(1).setMetallicFactor(0);
  const leaf = doc.createMaterial('crown').setBaseColorTexture(tex(doc, 'leaf', `${name}_leaf`)).setAlphaMode('MASK').setAlphaCutoff(0.5)
    .setDoubleSided(true).setRoughnessFactor(1).setMetallicFactor(0);
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    for (const p of mesh.listPrimitives()) { const old = p.getMaterial(); p.setMaterial(node.getName() === 'crown' ? leaf : bark); old?.dispose(); }
  }
  const out = `public/models/tree_${name}_ez.glb`;
  await io.write(out, doc);
  execFileSync('node', ['tools/compress-models.mjs', `tree_${name}_ez.glb`], { stdio: 'inherit' });
  console.log(out, (statSync(out).size / 1024).toFixed(0) + ' KB');
}
process.exit(0);
