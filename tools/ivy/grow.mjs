// TREEJS=<a checkout of github.com/Casmo/tree.js at v1.0.0, with three 0.187 and three-mesh-bvh installed> \
//   node tools/ivy/grow.mjs
// Grows the ivy of plan.json over walls.json (tools/ivy/shots.mjs walls) and writes
// public/models/ivy_ruin.glb: 'stems' and 'leaves', house-local metres. (tree.js 1.0 isn't on npm yet.)
import { createServer } from 'vite';
import { spawn, execFileSync } from 'node:child_process';
import { readdirSync, existsSync, mkdtempSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTTextureWebP } from '@gltf-transform/extensions';
import { weld, dedup, prune } from '@gltf-transform/functions';

const lib = resolve(process.env.TREEJS ?? ''), here = import.meta.dirname;
const server = await createServer({ configFile: false, root: here, logLevel: 'error', server: { port: 5194, strictPort: true, fs: { allow: [here, lib, resolve(lib, 'node_modules/three'), resolve(lib, '..')] } },
  define: { __TREE_TEXTURES_DIR__: JSON.stringify('../../assets/textures/') }, cacheDir: join(tmpdir(), 'ivy-vite'),
  resolve: { dedupe: ['three'], alias: [
    { find: /^@casmo\/tree\.js\/species$/, replacement: join(lib, 'src/species/index.ts') },
    { find: /^@casmo\/tree\.js$/, replacement: join(lib, 'src/index.ts') },
    { find: /^three\/addons\/(.*)$/, replacement: join(lib, 'node_modules/three/examples/jsm/$1') },
    { find: /^three\/(webgpu|tsl)$/, replacement: join(lib, 'node_modules/three/build/three.$1.js') },
    { find: /^three$/, replacement: join(lib, 'node_modules/three/build/three.webgpu.js') },
    { find: /^three-mesh-bvh$/, replacement: join(lib, 'node_modules/three-mesh-bvh/build/index.module.js') }] } });
await server.listen();
const PORT = 9363, sleep = (ms) => new Promise(r => setTimeout(r, ms)), root = join(homedir(), 'Library/Caches/ms-playwright');
const exe = readdirSync(root).filter(d => d.startsWith('chromium_headless_shell')).sort().reverse()
  .map(d => join(root, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell')).find(existsSync);
const browser = spawn(exe, [`--remote-debugging-port=${PORT}`, '--mute-audio', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'ivy-'))}`, 'about:blank'], { stdio: 'ignore' });
process.on('exit', () => { try { browser.kill('SIGKILL'); } catch { /* gone */ } });
let wsUrl;
for (let i = 0; i < 50 && !wsUrl; i++) { try { wsUrl = (await (await fetch(`http://localhost:${PORT}/json/list`)).json()).find(t => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* not up */ } if (!wsUrl) await sleep(200); }
const ws = new WebSocket(wsUrl); await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 1; const waiting = new Map();
ws.addEventListener('message', (m) => { const msg = JSON.parse(m.data); if (msg.method === 'Runtime.exceptionThrown') console.error(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); } });
const send = (method, params = {}) => new Promise(res => { const n = id++; waiting.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
const evaluate = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text); return r.result?.result?.value; };
await send('Runtime.enable'); await send('Page.enable'); await send('Page.navigate', { url: 'http://localhost:5194/grow.html' });
for (let i = 0; i < 80 && !(await evaluate('!!window.ready').catch(() => false)); i++) await sleep(250);

const plan = JSON.parse(readFileSync(join(here, 'plan.json'))), positions = JSON.parse(readFileSync(join(here, 'walls.json')));
const r = await evaluate(`grow(${JSON.stringify({ ...plan, positions })})`);
for (const l of r.log) console.log(JSON.stringify(l));
// Texture up is down in glTF: v turned over, so the stalk of each card (drawn at its foot) is where it grows.
for (const p of Object.values(r.parts)) for (let i = 1; i < p.uv.length; i += 2) p.uv[i] = +(1 - p.uv[i]).toFixed(4);
// The leaves' colour only as a shade of grey about 1 (each its own): the green is the card's.
const lum = (c, i) => c[i] * 0.2126 + c[i + 1] * 0.7152 + c[i + 2] * 0.0722, col = r.parts.leaves.color;
let mean = 0; for (let i = 0; i < col.length; i += 3) mean += lum(col, i) / (col.length / 3);
for (let i = 0; i < col.length; i += 3) col[i] = col[i + 1] = col[i + 2] = Math.min(1, lum(col, i) / mean * 0.8);
const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene();
doc.createExtension(EXTTextureWebP).setRequired(true);
const tex = doc.createTexture('leaf').setImage(readFileSync(join(here, 'leaf.webp'))).setMimeType('image/webp');
const mats = { wood: doc.createMaterial('stems').setRoughnessFactor(1).setMetallicFactor(0),
  leaves: doc.createMaterial('leaves').setRoughnessFactor(0.6).setMetallicFactor(0).setAlphaMode('MASK').setAlphaCutoff(0.5).setDoubleSided(true) };
mats.leaves.setBaseColorTexture(tex);
for (const [k, name] of [['wood', 'stems'], ['leaves', 'leaves']]) {
  const p = r.parts[k]; if (!p) continue;
  const at = (a, type) => doc.createAccessor().setType(type).setArray(new Float32Array(p[a])).setBuffer(buf);
  const prim = doc.createPrimitive().setMaterial(mats[k]).setAttribute('POSITION', at('position', 'VEC3')).setAttribute('NORMAL', at('normal', 'VEC3')).setAttribute('TEXCOORD_0', at('uv', 'VEC2')).setAttribute('COLOR_0', at('color', 'VEC3'));
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
}
await doc.transform(weld(), dedup(), prune({ keepAttributes: true }));
const out = join(here, '../../public/models/ivy_ruin.glb'); await new NodeIO().registerExtensions([EXTTextureWebP]).write(out, doc);
execFileSync('node', ['tools/compress-models.mjs', 'ivy_ruin.glb'], { cwd: join(here, '../..'), stdio: 'inherit' });
console.log(out, (statSync(out).size / 1024).toFixed(0) + ' KB', Object.entries(r.parts).map(([k, p]) => `${k} ${p.position.length / 9} tris`).join(', '));
await server.close(); process.exit(0);
