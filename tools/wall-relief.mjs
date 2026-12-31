// node tools/wall-relief.mjs        (needs ffmpeg)
// The relief of the wall photographs: which parts of public/textures/**/stone.jpg stand out and
// which lie back, worked out from the picture: the joints between the stones found (dark ones, pale
// mortar, or whatever isn't brick, as each photograph asks), every stone domed from its joint up,
// and each set a little further out or in than its neighbour. Written beside the photograph as
// stone_h.png (256 px, white: out). src/world/wear.js lays the walls' edges by it.
import { execFileSync } from 'node:child_process';

const N = 256;
// joint: how a joint shows. dark: thin and darker than what it lies between (by `t`); pale: lighter
// than `t`; brick: less red than `t`. dome: how far in from its joint a stone keeps rising (texels).
const WALLS = {
  'stone': { joint: 'dark', t: 0.13, dome: 5 },
  'styles/apennine/stone': { joint: 'dark', t: 0.24, dome: 7 },
  'styles/liguria/stone': { joint: 'dark', t: 0.24, dome: 5 },
  'styles/lombardy/stone': { joint: 'dark', t: 0.075, dome: 4 },
  'styles/po/stone': { joint: 'brick', t: 0.12, dome: 4 },
  'styles/tuscany/stone': { joint: 'pale', t: 0.49, dome: 6 },
  'styles/umbria/stone': { joint: 'dark', t: 0.2, dome: 5 },
};
const at = (x, y) => ((y + N) % N) * N + ((x + N) % N);           // (the pictures repeat, so everything wraps)

function blur(a, r) {
  const pass = (s, dx, dy) => { const o = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0; for (let k = -r; k <= r; k++) v += s[at(x + dx * k, y + dy * k)]; o[y * N + x] = v / (2 * r + 1); } return o; };
  return pass(pass(a, 1, 0), 0, 1);
}
function extreme(a, r, f) {                                       // (the greatest or least within r: square, in two passes)
  const pass = (s, dx, dy) => { const o = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = s[y * N + x]; for (let k = -r; k <= r; k++) v = f(v, s[at(x + dx * k, y + dy * k)]); o[y * N + x] = v; } return o; };
  return pass(pass(a, 1, 0), 0, 1);
}
// Patches of `kind` smaller than `least` texels go over to the other side (a pit in a stone is no joint).
function dropSmall(a, kind, least) {
  const seen = new Uint8Array(N * N);
  for (let s = 0; s < N * N; s++) {
    if (a[s] !== kind || seen[s]) continue;
    const all = [s]; seen[s] = 1;
    for (let i = 0; i < all.length; i++) { const x = all[i] % N, y = (all[i] / N) | 0; for (const q of [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)]) if (a[q] === kind && !seen[q]) { seen[q] = 1; all.push(q); } }
    if (all.length < least) for (const p of all) a[p] = 1 - kind;
  }
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

for (const [name, W] of Object.entries(WALLS)) {
  const src = `public/textures/${name}.jpg`;
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', src, '-vf', `scale=${N}:${N}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 });
  const L = new Float32Array(N * N), red = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) { const r = raw[i * 3] / 255, g = raw[i * 3 + 1] / 255, b = raw[i * 3 + 2] / 255; L[i] = 0.3 * r + 0.59 * g + 0.11 * b; red[i] = r - b; }
  const S = blur(L, 1);
  let open;                                                       // 1 where it is joint
  if (W.joint === 'dark') { const closed = extreme(extreme(S, 7, Math.max), 7, Math.min); open = S.map((v, i) => (closed[i] - v > W.t ? 1 : 0)); }
  else if (W.joint === 'pale') { const B = blur(L, 2); open = B.map(v => (v > W.t ? 1 : 0)); }
  else { const B = blur(red, 1); open = B.map(v => (v < W.t ? 1 : 0)); }
  // Specks aren't joints, and slivers aren't stones: a vote of the neighbours, twice.
  open = blur(Float32Array.from(open), 1).map(v => (v > 0.5 ? 1 : 0));
  dropSmall(open, 1, 170); dropSmall(open, 0, 28);
  // How far each texel is from a joint (up to the dome), and which stone it belongs to.
  const D = new Float32Array(N * N).fill(99), stone = new Int32Array(N * N).fill(-1), out = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let d = 99;
    for (let j = -W.dome; j <= W.dome; j++) for (let i = -W.dome; i <= W.dome; i++) if (open[at(x + i, y + j)]) d = Math.min(d, Math.hypot(i, j));
    D[y * N + x] = d;
  }
  for (let s = 0; s < N * N; s++) {
    if (open[s] || stone[s] >= 0) continue;
    const id = out.push(rnd()) - 1, todo = [s]; stone[s] = id;
    while (todo.length) { const p = todo.pop(), x = p % N, y = (p / N) | 0; for (const q of [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)]) if (!open[q] && stone[q] < 0) { stone[q] = id; todo.push(q); } }
  }
  const fine = blur(L, 5);
  let h = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    if (open[i]) { h[i] = 0.08; continue; }
    const t = Math.min(1, D[i] / W.dome), dome = Math.sqrt(1 - (1 - t) ** 2);
    h[i] = 0.08 + dome * (0.62 + 0.24 * out[stone[i]]) + Math.max(-0.09, Math.min(0.09, (S[i] - fine[i]) * 0.5)) * t;
  }
  h = blur(h, 1);
  const buf = Buffer.from(h.map(v => Math.round(255 * Math.max(0, Math.min(1, v)))));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${N}x${N}`, '-i', '-', `public/textures/${name}_h.png`], { input: buf });
  console.log(name, `${out.length} stones, ${(100 * open.reduce((a, b) => a + b, 0) / N / N).toFixed(0)}% joint`);
}
