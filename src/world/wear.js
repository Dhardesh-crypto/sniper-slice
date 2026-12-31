// Worn edges. The walls are plain boxes (kit.js), and so was every corner: a ruler's line with the
// stones of the photograph sliced off at it. Here the boxes stay what you walk into, shoot at and
// hide behind, undrawn, and what is drawn is the same faces bent near their true outer edges:
//   - rubble and squared stone: the edge follows the stones of the photograph itself (its relief,
//     stone_h.png, tools/wall-relief.mjs): each stone stands out round, the joints lie back;
//   - plaster: a soft hand-laid corner that wavers, and here and there broken off to the masonry;
//   - concrete: a small round and a few chips;
//   - a hut's boards: sawn by hand, no two ends level, the edges between them worn down;
//   - a landmark's baked skin (skins.js): laid over the same bent faces, its own picture unbroken.
// Which edges are true: along every edge of every box, the stretches where nothing stands against
// it (`free`): a building's corners, the tops of walls, the sides of openings. The places where two
// pieces of one wall meet stay flat, so they never show. The surface moves in far more than out
// (OUT), so a shot that skims a corner meets what it seems to.
// The photograph runs round every corner (u = x + z on every wall: the same on both faces where they
// meet), so a stone at a corner turns it instead of being cut there, and the relief agrees on both.
//
// Drawn in cells of CELL metres, one mesh per material: [flat edges | faces | worn edges], and only
// the range drawn changes: the first two from afar and for the shadows, the last two near you.
import * as THREE from 'three';
import { M, isPlaster } from './kit.js';
import { SKINNED } from './skins.js';
import { built } from './buildings.js';
import { heightAt, activeMap } from './terrain.js';
import { textures } from './textures.js';
import { cloneMat } from './materials.js';
import { NOISE_GLSL } from './procedural.js';
import { wornEdges, stoneAt, hash, noise, smooth } from './relief.js';

const CELL = 24, NEAR = 80;              // metres; how near the worn edges are drawn (× the scope's zoom)
const OUT = 0.012;                       // the most anything may stand out of its block
// The lines across an edge's strip, metres from the edge: close where it turns.
const ACROSS = [0, 0.013, 0.035, 0.07, 0.115, 0.17, 0.24, 0.32];
// By kind: r the round of the edge, step the spacing along it, wide how far in the wear reaches.
const KINDS = {
  stone: { r: 0.035, step: 0.05, wide: 0.32 },
  plaster: { r: 0.045, step: 0.07, wide: 0.3 },
  skin: { r: 0.045, step: 0.07, wide: 0.24 },
  boards: { r: 0.008, step: 0.025, wide: 0.16 },
  concrete: { r: 0.018, step: 0.09, wide: 0.13 },
};

const kindOf = (m) => m === M.stone ? 'stone' : isPlaster(m) ? 'plaster' : m === M.concrete ? 'concrete' : null;

// How far the surface stands out (+) or lies back at (u, v) metres on the wall, `near` (0…1) the edge
// itself, `up` metres above the wall's foot. Sets `bare`: how much of the masonry shows (plaster).
let bare = 0;
const BOARD = 0.2;                       // a board's height
const DEPTH = {
  stone(u, v) {
    const wave = (noise(u * 0.9, v * 0.9 + 7) - 0.5) * 0.02;
    return Math.min(OUT, (stoneAt(u / M.stone.userData.tile, v / M.stone.userData.tile) - 0.74) * 0.075 + wave);
  },
  plaster(u, v, near, up) {
    const wave = (noise(u * 1.7, v * 1.3) - 0.7) * 0.03 + (noise(u * 6, v * 5 + 3) - 0.5) * 0.009;
    // Broken off: big pieces low down, where carts and damp have been at it, fewer and smaller above.
    const n = noise(u * 1.9 + 11, v * 1.15) * 0.6 + noise(u * 6.5, v * 5.2) * 0.28 + noise(u * 17, v * 15) * 0.12;
    const lost = n + 0.33 * near - 0.09 * smooth(0.6, 3.5, up);
    bare = smooth(0.79, 0.85, lost);
    return wave - bare * (0.016 + 0.04 * (1 - stoneAt(u / 1.6, v / 1.6)));
  },
  // (a skin's picture is stone in one place and plaster in the next: lumps the size of either)
  skin(u, v, near) {
    const lump = noise(u * 5.5, v * 4.2 + 9), dent = smooth(0.62, 0.86, noise(u * 2.6 + 4, v * 2.1) * 0.7 + noise(u * 9, v * 8) * 0.3 + 0.14 * near);
    bare = 0;
    return (lump - 0.8) * 0.05 + (noise(u * 15, v * 13) - 0.5) * 0.012 - dent * 0.03;
  },
  boards(u, v) {                         // (their ends: ASIDE)
    bare = 0;
    const at = v / BOARD, gap = Math.min(at - Math.floor(at), Math.ceil(at) - at) * BOARD;
    return -0.008 * (1 - smooth(0, 0.025, gap)) - 0.008 * hash(Math.floor(at), 2) + (noise(u * 2, v * 20) - 0.5) * 0.003;
  },
  concrete(u, v, near) {
    const n = noise(u * 3.1 + 5, v * 2.7) * 0.6 + noise(u * 11, v * 9) * 0.4;
    bare = smooth(0.86, 0.94, n + 0.26 * near) * 0.6;
    return (noise(u * 2, v * 2) - 0.6) * 0.005 - bare * 0.022;
  },
};

// How far a corner wanders to one side at height v (metres; + the face looking along x gives way there,
// - the one along z). The two faces lie back alike by DEPTH, which moves a corner straight away from
// whoever looks at it: this is what keeps its line from running straight seen from in front.
const ASIDE = {
  stone: (u, v) => (noise(v * 4.3, u) - 0.5) * 0.05 + (noise(v * 13, u + 5) - 0.5) * 0.012,
  plaster: (u, v) => (noise(v * 1.6, u) - 0.5) * 0.028 + (noise(v * 9, u + 5) - 0.5) * 0.014,
  skin: (u, v) => (noise(v * 3.6, u) - 0.5) * 0.06 + (noise(v * 12, u + 5) - 0.5) * 0.016,
  boards: (u, v) => (hash(Math.floor(v / BOARD), Math.round(u)) - 0.5) * 0.032,
  concrete: (u, v) => (noise(v * 5, u) - 0.5) * 0.008,
};

// ---- which edges are true ----
// The stretches [from, to] of the edge of box `b` where axes i and j are at their si and sj ends (the
// edge runs along k) with nothing standing in the other three quarters round it.
const AX = ['x', 'y', 'z'], EPS = 0.012;
function free(b, near, i, si, j, sj, k) {
  const I = AX[i], J = AX[j], K = AX[k], ei = si > 0 ? b.max[I] : b.min[I], ej = sj > 0 ? b.max[J] : b.min[J];
  let runs = [[b.min[K], b.max[K]]];
  for (const [di, dj] of [[1, -1], [-1, 1], [1, 1]]) {
    const pi = ei + si * di * EPS, pj = ej + sj * dj * EPS;
    for (const o of near) {
      if (o === b || pi <= o.min[I] || pi >= o.max[I] || pj <= o.min[J] || pj >= o.max[J]) continue;
      const lo = o.min[K], hi = o.max[K], next = [];
      for (const [p, q] of runs) { if (hi <= p || lo >= q) { next.push([p, q]); continue; } if (lo > p) next.push([p, lo]); if (hi < q) next.push([hi, q]); }
      runs = next;
      if (!runs.length) return runs;
    }
  }
  return runs.filter(([p, q]) => q - p > 0.08);
}
// How true the edge is at t along it: 1, falling to 0 in the last few centimetres before something
// stands against it (not at the block's own end, where the edge goes on or turns).
function trueAt(e, t) {
  for (const [p, q] of e.runs) {
    if (t < p || t > q) continue;
    const a = p > e.lo + 1e-4 ? smooth(0, 0.07, t - p) : 1, b = q < e.hi - 1e-4 ? smooth(0, 0.07, q - t) : 1;
    return Math.min(a, b);
  }
  return 0;
}

// ---- the faces ----
const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3();
class Cell {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.bare = []; this.n = 0; this.flat = []; this.face = []; this.worn = []; }
  vert(p, n, u, v, b) { this.pos.push(p.x, p.y, p.z); this.nrm.push(n.x, n.y, n.z); this.uv.push(u, v); this.bare.push(b); return this.n++; }
}

function wearBox(b, near, kind, tile, cellAt, faces, keep) {
  const K = KINDS[kind], depth = DEPTH[kind], aside = ASIDE[kind], foot = Math.max(b.min.y, heightAt((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2));
  const stands = b.min.y < heightAt((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2) + 0.25;       // (on the ground: no underside)
  const ground = Math.min(heightAt(b.min.x, b.min.z), heightAt(b.max.x, b.max.z), heightAt(b.min.x, b.max.z), heightAt(b.max.x, b.min.z)) - 0.15;
  for (let n = 0; n < 3; n++) for (const sn of [1, -1]) {
    if (n === 1 && sn < 0 && stands) continue;
    // The face's own axes: i along, j up it (or both level).
    const i = n === 0 ? 2 : 0, j = n === 1 ? 2 : 1, N = AX[n], I = AX[i], J = AX[j];
    const at = sn > 0 ? b.max[N] : b.min[N], lo = [b.min[I], b.min[J]], hi = [b.max[I], b.max[J]];
    if (n !== 1 && hi[1] < ground) continue;
    if (n !== 1) lo[1] = Math.max(lo[1], Math.min(ground, hi[1] - 0.05));
    // Blocks standing against this face hide it there.
    const over = near.filter(o => o !== b && !o.loose && o.min[N] < at + sn * EPS && o.max[N] > at + sn * EPS && o.min[I] < hi[0] && o.max[I] > lo[0] && o.min[J] < hi[1] && o.max[J] > lo[1]);
    if (over.some(o => o.min[I] <= lo[0] + 1e-3 && o.max[I] >= hi[0] - 1e-3 && o.min[J] <= lo[1] + 1e-3 && o.max[J] >= hi[1] - 1e-3)) continue;
    // Its four edges: [axis, end]; each knows where it is true and how far in its wear reaches.
    const edges = [];
    for (const [ax, o] of [[0, 1], [1, 0]]) for (const s of [-1, 1]) {
      const A = ax ? j : i, B = ax ? i : j;
      if (ax && s < 0 && n !== 1 && lo[1] > b.min.y + 1e-6) continue;    // (its foot is in the ground)
      if (ax && s < 0 && n !== 1 && stands) continue;
      const runs = free(b, near, n, sn, A, s, B);
      if (runs.length) edges.push({ ax, s, runs, side: new Map(), end: s > 0 ? hi[ax] : lo[ax], lo: b.min[AX[B]], hi: b.max[AX[B]] });
    }
    for (const e of edges) { const both = edges.some(q => q.ax === e.ax && q !== e), len = hi[e.ax] - lo[e.ax]; e.wide = Math.min(K.wide, both ? len / 2 : len); }

    faces.push({ N, I, J, sn, at, lift: (a, c, out, dir) => lift(a, c, out, dir) });

    // The relief at (a, c), from every true edge near it, and which way it faces there (into dir).
    const relief = (a, c, dir) => {
      let A = 0, wsum = 0, rel = 0, edge = 0;
      dir.set(0, 0, 0); dir[N] = sn * K.r;
      for (const e of edges) {
        const d = Math.abs((e.ax ? c : a) - e.end);
        if (d >= e.wide) continue;
        const w = trueAt(e, e.ax ? a : c);
        if (!w) continue;
        dir[e.ax ? J : I] += e.s * Math.max(0, K.r - d) * w;
        A = Math.max(A, w * (1 - smooth(0.25, 1, d / e.wide))); edge = Math.max(edge, w * (1 - d / e.wide));
        if (n === 1) {                     // (a level face takes its relief from the walls under its edges, rolled over them)
          const fx = e.ax ? a : e.end, fz = e.ax ? e.end : c, k = 1 / (d + 0.004) ** 2;
          e.u = fx + fz; e.v = at + sn * d; e.k = k; wsum += k;
        }
      }
      dir.normalize();
      bare = 0;
      if (!A) return 0;
      if (n === 1) {
        let bb = 0;
        for (const e of edges) if (e.k) { rel += e.k / wsum * depth(e.u, e.v, edge, e.v - foot); bb += e.k / wsum * bare; e.k = 0; }
        bare = bb;
      } else rel = depth(a + at, c, edge, c - foot);
      bare *= smooth(0, 0.3, A);
      return rel * A;
    };
    // A point of the face at (a, c): where it goes (out), which way it faces before its slope (dir).
    // Returns how far that is along the face's own way out. What an edge moves sideways, the whole
    // strip beside it gives with, less and less: moved by itself it would fold over its neighbours.
    const lift = (a, c, out, dir) => {
      out[N] = at; out[I] = a; out[J] = c;
      let own = 0;
      for (const e of edges) {
        const t = e.ax ? a : c, d = Math.abs((e.ax ? c : a) - e.end), X = e.ax ? J : I;
        if (d >= e.wide) continue;
        const w = trueAt(e, t), fall = 1 - smooth(0, 1, d / e.wide);
        out[X] -= e.s * Math.max(0, K.r - d) * w;
        let L = e.side.get(t);             // (the same for every point across from here: kept)
        if (L === undefined) { const rel = e.ax ? relief(a, e.end, _e) : relief(e.end, c, _e); e.side.set(t, L = rel * _e[X]); }
        out[X] += L * fall;
        if (n === 1 || e.ax || !w) continue;
        const g = w * fall * smooth(0, 0.07, c - b.min.y) * smooth(0, 0.07, b.max.y - c);   // (none at its ends, where a top or another block takes over)
        if (!g) continue;
        const s = aside(e.end + at, c), mine = Math.max(0, n === 0 ? s : -s) * 2 * g, its = Math.max(0, n === 0 ? -s : s) * 2 * g;
        own -= mine; out[I] -= e.s * its;
      }
      const rel = relief(a, c, dir);
      out[N] += sn * (own - K.r) + dir[N] * rel;
      for (const X of [N, I, J]) out[X] += dir[X] * K.r;
      return own + rel;
    };
    // Its photograph: round the corners on the walls, rolled over the long edge on a level face.
    const wideTop = n === 1 && Math.min(hi[0] - lo[0], hi[1] - lo[1]) > 1.6, longI = hi[0] - lo[0] > hi[1] - lo[1];
    const uvAt = (a, c) => {
      if (n !== 1) return [(a + at) / tile, c / tile];
      if (wideTop) return [a / tile, c / tile];
      const q = longI ? c : a, m = longI ? 1 : 0, mid = (lo[m] + hi[m]) / 2, end = q > mid ? hi[m] : lo[m];
      return [((longI ? a : c) + end) / tile, (at + sn * Math.abs(q - end)) / tile];
    };
    const flip = (n === 0 ? sn > 0 : n === 1 ? sn > 0 : sn < 0);         // (which way round its triangles go)

    // Lay a grid of lines (as, cs) into the cells: worn, or flat as the block is.
    const lay = (as, cs, list, worn) => {
      const C = cellAt((as[0] + as[as.length - 1]) / 2, (cs[0] + cs[cs.length - 1]) / 2, I, J, N, at);
      const ids = [], w = as.length, H = cs.length, tilt = [], rel = [], at3 = [], to = [], bb = [];
      if (worn) for (const c of cs) for (const a of as) { rel.push(lift(a, c, _p, _d)); bb.push(bare); at3.push(_p.x, _p.y, _p.z); to.push(_d.x, _d.y, _d.z); }
      for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) {
        const a = as[x], c = cs[y];
        let uv = uvAt(a, c);
        if (n === 1 && !wideTop) {                                       // (either side of the middle, its own edge)
          const m = longI ? cs : as, mid = (m[0] + m[m.length - 1]) / 2, half = ((longI ? lo[1] + hi[1] : lo[0] + hi[0])) / 2, t = longI ? c : a;
          if (Math.abs(t - half) < 1e-6) uv = longI ? uvAt(a, c + Math.sign(mid - half) * 1e-5) : uvAt(a + Math.sign(mid - half) * 1e-5, c);
        }
        if (!worn) { _p[N] = at; _p[I] = a; _p[J] = c; _d.set(0, 0, 0); _d[N] = sn; ids.push(C.vert(_p, _d, uv[0], uv[1], 0)); tilt.push(0, 0); continue; }
        // Its slope along and up, from the relief on either side of it (level across an edge).
        const k = y * w + x;
        const ga = x && x < w - 1 ? (rel[k + 1] - rel[k - 1]) / (as[x + 1] - as[x - 1]) : 0, gc = y && y < H - 1 ? (rel[k + w] - rel[k - w]) / (cs[y + 1] - cs[y - 1]) : 0;
        _d.fromArray(to, k * 3); _p.fromArray(at3, k * 3);
        tilt.push(-ga * 0.8, -gc * 0.8);
        _d[I] -= ga * 0.8; _d[J] -= gc * 0.8; _d.normalize();
        ids.push(C.vert(_p, _d, uv[0], uv[1], bb[k]));
      }
      if (keep) keep.push({ N, I, J, sn, at, as, cs, ids, tilt, C, list, flip });
      for (let y = 0; y < H - 1; y++) for (let x = 0; x < w - 1; x++) {
        const ma = (as[x] + as[x + 1]) / 2, mc = (cs[y] + cs[y + 1]) / 2;
        if (over.some(o => ma > o.min[I] && ma < o.max[I] && mc > o.min[J] && mc < o.max[J])) continue;
        const p = ids[y * w + x], q = ids[y * w + x + 1], r = ids[(y + 1) * w + x + 1], s = ids[(y + 1) * w + x];
        if (flip) C[list].push(p, r, q, p, s, r); else C[list].push(p, q, r, p, r, s);
      }
    };
    // The lines each way: the strips' own, the bounds of what stands against it, the cells'.
    // (and a line wherever something standing against the face ends: a post's side beside its wall is
    // part hidden, part seen, and a piece is drawn or left out whole)
    const between = (ax, p, q) => over.flatMap(o => [o.min[ax ? J : I], o.max[ax ? J : I]]).filter(v => v > p + 0.002 && v < q - 0.002);
    const lines = (l) => l.sort((p, q) => p - q).filter((v, k) => !k || v - l[k - 1] > 1e-6);
    const strip = (ax, s) => {
      const e = edges.find(q => q.ax === ax && q.s === s);
      if (!e) return null;
      const l = ACROSS.filter(d => d < e.wide - 0.004).concat(e.wide).map(d => e.end - s * d);
      return lines([...l, ...between(ax, Math.min(...l), Math.max(...l))]);
    };
    const ends = (ax, l) => lines([l[0], ...between(ax, l[0], l.at(-1)), l.at(-1)]);
    const S = [[strip(0, -1), strip(0, 1)], [strip(1, -1), strip(1, 1)]];
    const inner = [0, 1].map(ax => [S[ax][0]?.at(-1) ?? lo[ax], S[ax][1]?.[0] ?? hi[ax]]);
    const cuts = [0, 1].map(ax => {
      const [p, q] = inner[ax], X = ax ? J : I, l = [p, q];
      for (const o of over) for (const v of [o.min[X], o.max[X]]) if (v > p + 0.002 && v < q - 0.002) l.push(v);
      if (X !== 'y') for (let v = Math.ceil(p / CELL) * CELL; v < q; v += CELL) if (v > p + 0.01) l.push(v);
      return [...new Set(l)].sort((a, c) => a - c);
    });
    const finely = (l) => { const o = []; for (let k = 0; k < l.length - 1; k++) { o.push(l[k]); for (let v = Math.ceil(l[k] / K.step) * K.step; v < l[k + 1]; v += K.step) if (v > l[k] + K.step * 0.3 && v < l[k + 1] - K.step * 0.3) o.push(v); } o.push(l.at(-1)); return o; };
    const spans = (l) => l.slice(0, -1).map((v, k) => [v, l[k + 1]]);
    const cellSpans = (ax) => { const X = ax ? J : I, l = [inner[ax][0], ...cuts[ax].filter(v => X !== 'y' && Math.abs(v / CELL - Math.round(v / CELL)) < 1e-6 && v > inner[ax][0] && v < inner[ax][1]), inner[ax][1]]; return spans([...new Set(l)]).filter(([p, q]) => q - p > 1e-5); };
    // The middle, flat.
    for (const [p, q] of spans(cuts[0])) for (const [r, s] of spans(cuts[1])) if (q - p > 1e-5 && s - r > 1e-5) lay([p, q], [r, s], 'face', false);
    // The strips at its ends (with the corners), then those between them.
    for (const s of S[0]) if (s) for (const [p, q] of cellSpans(1).length ? cellSpans(1) : [[inner[1][0], inner[1][1]]]) {
      const mid = finely(cuts[1].filter(v => v >= p - 1e-6 && v <= q + 1e-6)), first = p === inner[1][0], last = q === inner[1][1];
      const c = [...(first && S[1][0] ? S[1][0].slice(0, -1) : []), ...mid, ...(last && S[1][1] ? S[1][1].slice(1) : [])];
      lay(s, c, 'worn', true);
      lay(ends(0, s), lines([...ends(1, c), ...cuts[1].filter(v => v > c[0] + 0.002 && v < c.at(-1) - 0.002)]), 'flat', false);
    }
    for (const s of S[1]) if (s) for (const [p, q] of cellSpans(0)) {
      const l = cuts[0].filter(v => v >= p - 1e-6 && v <= q + 1e-6);
      lay(finely(l), s, 'worn', true);
      lay(l, ends(1, s), 'flat', false);
    }
  }
}

// ---- the materials: the wall's own, showing the masonry where the plaster is gone ----
const mats = new Map();
function wornMaterial(m, kind) {
  if (mats.has(m)) return mats.get(m);
  const w = cloneMat(m);
  mats.set(m, w);
  if (kind === 'stone' || kind === 'boards') return w;       // (nothing under them to show)
  const T = textures().stone, prev = w.onBeforeCompile, prevKey = w.customProgramCacheKey?.bind(w), k = m.userData.tile / 1.6;
  w.onBeforeCompile = (sh, r) => {
    prev?.call(w, sh, r);
    sh.uniforms.uUnder = { value: T.map }; sh.uniforms.uUnderN = { value: T.normalMap };
    sh.vertexShader = 'attribute float bare; varying float vBare;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBare = bare;');
    sh.fragmentShader = `varying float vBare; uniform sampler2D uUnder, uUnderN; float gone;\n${NOISE_GLSL}\n` + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        gone = 0.0;
        if (vBare > 0.02) {
          vec2 q = vMapUv * ${m.userData.tile.toFixed(2)};
          float f = vBare + (cgVnoise2(q * 22.0) - 0.5) * 0.45 + (cgVnoise2(q * 70.0) - 0.5) * 0.16;
          gone = smoothstep(0.46, 0.54, f);
          vec3 under = texture2D(uUnder, vMapUv * ${k.toFixed(3)}).rgb * ${kind === 'concrete' ? 'vec3(0.62)' : 'vec3(0.72, 0.64, 0.55)'};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.57, 0.49), 0.55 * smoothstep(0.2, 0.42, f));     // (its fresh broken lip)
          diffuseColor.rgb = mix(diffuseColor.rgb, under * (0.62 + 0.38 * smoothstep(0.54, 0.8, f)), gone);         // (dark under the break)
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef USE_NORMALMAP_TANGENTSPACE
          if (gone > 0.0) normal = normalize(mix(normal, normalize(tbn * (texture2D(uUnderN, vMapUv * ${k.toFixed(3)}).xyz * 2.0 - 1.0)), gone));
        #endif`);
  };
  w.customProgramCacheKey = () => (prevKey?.() ?? '') + `|worn${kind}${k.toFixed(2)}`;
  return w;
}

// A timber house's own wall (not the crates, stairs and furniture of the same wood): flush with its outside.
const boarded = (m, b) => (m.material === M.wood || m.material === M.darkWood) && !m.userData.slab && b.max.y - b.min.y > 0.3 && built.some(h => {
  const l = [h.x - h.w / 2, h.x + h.w / 2, h.z - h.d / 2, h.z + h.d / 2], on = (p, q) => Math.abs(p - q) < 0.02;
  return b.min.x > l[0] - 0.02 && b.max.x < l[1] + 0.02 && b.min.z > l[2] - 0.02 && b.max.z < l[3] + 0.02 && (on(b.min.x, l[0]) || on(b.max.x, l[1]) || on(b.min.z, l[2]) || on(b.max.z, l[3]));
});

// Every wall of the site, once it stands (world.js): its blocks undrawn, its worn faces in their place.
// Returns the cells for cullWear, or null.
export function wearWalls(solids, scene) {
  if (!wornEdges()) return null;
  const t0 = performance.now(), blocks = [], all = [];
  for (const m of solids) {
    if (!m.isMesh || m.isInstancedMesh || !m.visible) continue;
    const mat = [].concat(m.material)[0];
    if (mat.visible === false) continue;
    const box = new THREE.Box3().setFromObject(m);
    all.push(box);
    const kind = kindOf(m.material) ?? (boarded(m, box) ? 'boards' : null), e = m.matrixWorld.elements, square = m.geometry.type === 'BoxGeometry' && Math.abs(e[0] - 1) < 1e-4 && Math.abs(e[5] - 1) < 1e-4;
    // (a roof, a turned block: its box says more than is there, so it never hides a face; a roof sits
    // on the walls, its boards hanging past their tops don't count)
    box.loose = !square;
    if (Array.isArray(m.material)) box.min.y = Math.max(box.min.y, m.position.y);
    if (kind && square && !m.children.length) blocks.push({ m, box, kind });
  }
  // The blocks round each, from a grid.
  const grid = new Map(), G = 8, keys = (b, f) => { for (let x = Math.floor((b.min.x - 0.1) / G); x <= Math.floor((b.max.x + 0.1) / G); x++) for (let z = Math.floor((b.min.z - 0.1) / G); z <= Math.floor((b.max.z + 0.1) / G); z++) f(x * 4096 + z); };
  for (const b of all) keys(b, k => { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(b); });
  const cells = new Map(), wide = new THREE.Box3();
  // The landmarks with a skin: their own kind of wear, and what the skin will be laid on.
  const skinned = built.filter(h => SKINNED.has(`${activeMap().id}/${Math.round(h.x)}_${Math.round(h.z)}`));
  patches.clear(); surfaces = new WeakMap();
  for (const { m, box, kind } of blocks) {
    const near = new Set(); wide.copy(box).expandByScalar(0.05);
    keys(box, k => { for (const o of grid.get(k)) if (o.intersectsBox(wide)) near.add(o); });
    const mat = m.material, under = skinned.find(h => box.min.x > h.x - h.w / 2 - 0.2 && box.max.x < h.x + h.w / 2 + 0.2 && box.min.z > h.z - h.d / 2 - 0.2 && box.max.z < h.z + h.d / 2 + 0.2 && box.max.y > h.y && box.min.y < h.y + h.floors * h.h + 1);
    const faces = [], keep = under ? patches.get(under) ?? patches.set(under, []).get(under) : null;
    surfaces.set(m, faces);
    wearBox(box, [...near], under && kind !== 'boards' ? 'skin' : kind, mat.userData.tile, (a, c, I, J, N, at) => {
      const p = { [I]: a, [J]: c, [N]: at }, key = `${mat.id},${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`;
      if (!cells.has(key)) cells.set(key, Object.assign(new Cell(), { mat, kind }));
      return cells.get(key);
    }, faces, keep);
    m.visible = false;
  }
  // The floors reach to a centimetre behind the walls' faces, and would show where the wear goes
  // deeper: drawn a little shorter than they are walked on.
  for (const m of solids) {
    const s = m.userData.slab;
    if (!s || !m.visible) continue;
    const g = m.geometry.clone(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + m.position.x, z = p.getZ(i) + m.position.z;
      p.setX(i, Math.min(s[1] - 0.09, Math.max(s[0] + 0.09, x)) - m.position.x); p.setZ(i, Math.min(s[3] - 0.09, Math.max(s[2] + 0.09, z)) - m.position.z);
    }
    const d = new THREE.Mesh(g, m.material);
    d.position.copy(m.position); d.castShadow = m.castShadow; d.receiveShadow = m.receiveShadow;
    scene.add(d); m.visible = false;
  }
  const out = [];
  let tris = 0;
  for (const c of cells.values()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(c.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(c.uv, 2));
    if (c.kind !== 'stone') g.setAttribute('bare', new THREE.Float32BufferAttribute(c.bare, 1));
    const flat = c.flat.length, face = c.face.length, worn = c.worn.length;
    const idx = c.flat; for (const l of [c.face, c.worn]) for (const v of l) idx.push(v);
    g.setIndex(idx);
    g.computeBoundingBox(); g.computeBoundingSphere();
    tris += worn / 3;
    const mesh = new THREE.Mesh(g, wornMaterial(c.mat, c.kind));
    mesh.castShadow = mesh.receiveShadow = true;
    const cell = { mesh, box: g.boundingBox, near: false, far: [0, flat + face], close: [flat, face + worn] };
    g.setDrawRange(...cell.far);
    // (the shadows are the blocks' own: their texel is wider than any stone stands out)
    mesh.onBeforeShadow = () => g.setDrawRange(...cell.far);
    mesh.onAfterShadow = () => g.setDrawRange(...(cell.near ? cell.close : cell.far));
    scene.add(mesh);
    out.push(cell);
  }
  out.stats = { blocks: blocks.length, cells: out.length, ktris: Math.round(tris / 1000), ms: Math.round(performance.now() - t0) };
  return out;
}

// Where a shot at `point` on wall `mesh` (its block's face, `normal` out of it) shows on the worn surface:
// moves both there. (For the bullet holes: fx/decals.js.)
let surfaces = new WeakMap();
export function toWorn(mesh, point, normal) {
  for (const f of surfaces.get(mesh) ?? []) {
    if (normal[f.N] * f.sn < 0.9 || Math.abs(point[f.N] - f.at) > 0.02) continue;
    f.lift(point[f.I], point[f.J], _p, _d);
    point.copy(_p); normal.copy(_d);
    return;
  }
}

// A landmark's skin (skins.js) laid over its worn walls: each of its flat triangles cut along the
// lines of the faces it lies on, and every piece put where that bit of wall went. Its picture stays
// where it was. mesh: the skin's, already standing in place.
const patches = new Map();
export function wearSkin(mesh, x, z, cells) {
  const h = [...patches.keys()].find(q => Math.hypot(q.x - x, q.z - z) < 0.6);
  if (!cells || !h) return;
  mesh.updateWorldMatrix(true, false);
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry, P = g.attributes.position, Q = g.attributes.normal, T = g.attributes.uv;
  const pos = [], nrm = [], uv = [], flat = [], face = [], worn = [], lists = { flat, face, worn }, V = [0, 1, 2].map(() => new THREE.Vector3()), nn = new THREE.Vector3();
  const put = (list, p, n, u, v) => { lists[list].push(pos.length / 3); pos.push(...p); nrm.push(...n); uv.push(u, v); };
  const area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let t = 0; t < P.count; t += 3) {
    for (let k = 0; k < 3; k++) V[k].fromBufferAttribute(P, t + k).applyMatrix4(mesh.matrixWorld);
    nn.copy(V[1]).sub(V[0]).cross(_p.copy(V[2]).sub(V[0])).normalize();
    let laid = false;
    for (const f of patches.get(h)) {
      const deep = (f.at - V[0][f.N]) * f.sn;
      if (nn[f.N] * f.sn < 0.99 || deep < -0.04 || deep > 0.04) continue;
      const A = V.map(q => [q[f.I], q[f.J]]), whole = area(...A), cw = whole < 0;
      if (Math.abs(whole) < 1e-9) continue;
      const lo = [0, 1].map(k => Math.min(A[0][k], A[1][k], A[2][k])), hi = [0, 1].map(k => Math.max(A[0][k], A[1][k], A[2][k])), w = f.as.length;
      if (f.as[0] >= hi[0] || f.as[w - 1] <= lo[0] || f.cs[0] >= hi[1] || f.cs.at(-1) <= lo[1]) continue;
      laid = true;
      if (deep > 0.004) continue;                              // (the floors' edges, baked just behind the wall: never seen)
      for (let y = 0; y < f.cs.length - 1; y++) for (let c = 0; c < w - 1; c++) {
        if (f.as[c] >= hi[0] || f.as[c + 1] <= lo[0] || f.cs[y] >= hi[1] || f.cs[y + 1] <= lo[1]) continue;
        const i = [y * w + c, y * w + c + 1, (y + 1) * w + c + 1, (y + 1) * w + c], q = [[f.as[c], f.cs[y]], [f.as[c + 1], f.cs[y]], [f.as[c + 1], f.cs[y + 1]], [f.as[c], f.cs[y + 1]]];
        for (const [a, b, d] of [[0, 1, 2], [0, 2, 3]]) {
          // This half-cell of the wall, cut to the skin's triangle.
          let poly = [q[a], q[b], q[d]];
          for (let k = 0; k < 3 && poly.length; k++) {
            const e0 = A[k], e1 = A[(k + 1) % 3], side = (p) => area(e0, e1, p) * (cw ? -1 : 1), next = [];
            poly.forEach((p, m) => { const r = poly[(m + 1) % poly.length], sp = side(p), sr = side(r); if (sp >= -1e-9) next.push(p); if ((sp > 1e-9 && sr < -1e-9) || (sp < -1e-9 && sr > 1e-9)) { const o = sp / (sp - sr); next.push([p[0] + (r[0] - p[0]) * o, p[1] + (r[1] - p[1]) * o]); } });
            poly = next;
          }
          if (poly.length < 3) continue;
          const cell = area(q[a], q[b], q[d]), out = poly.map(p => {
            const l = [area(q[b], q[d], p) / cell, area(q[d], q[a], p) / cell, area(q[a], q[b], p) / cell], I3 = [i[a], i[b], i[d]].map(v => f.ids[v] * 3);
            const m = [area(A[1], A[2], p) / whole, area(A[2], A[0], p) / whole, area(A[0], A[1], p) / whole];
            const mix = (src) => [0, 1, 2].map(k => l[0] * src[I3[0] + k] + l[1] * src[I3[1] + k] + l[2] * src[I3[2] + k]);
            // It keeps the way it faced, and leans only with the bumps: its baked directions are averaged
            // round the house's corners, and its brightness was set by eye with them. The wall's own
            // directions made the church's shaded side half as bright.
            _d.set(0, 0, 0); for (let k = 0; k < 3; k++) _d.addScaledVector(_e.fromBufferAttribute(Q, t + k), m[k]);
            _d.transformDirection(mesh.matrixWorld);
            [f.I, f.J].forEach((X, k) => { _d[X] += l[0] * f.tilt[i[a] * 2 + k] + l[1] * f.tilt[i[b] * 2 + k] + l[2] * f.tilt[i[d] * 2 + k]; });
            return [mix(f.C.pos), _d.normalize().toArray(), m[0] * T.getX(t) + m[1] * T.getX(t + 1) + m[2] * T.getX(t + 2), m[0] * T.getY(t) + m[1] * T.getY(t + 1) + m[2] * T.getY(t + 2)];
          });
          for (let k = 1; k < out.length - 1; k++) for (const v of f.flip ? [0, k + 1, k] : [0, k, k + 1]) put(f.list, ...out[v]);
        }
      }
    }
    if (!laid) for (let k = 0; k < 3; k++) { _d.fromBufferAttribute(Q, t + k).transformDirection(mesh.matrixWorld); put('face', V[k].toArray(), _d.toArray(), T.getX(t + k), T.getY(t + k)); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex([...flat, ...face, ...worn]);
  out.applyMatrix4(mesh.matrixWorld.clone().invert());       // (back into the skin's own frame)
  out.computeBoundingSphere();
  mesh.geometry.dispose(); mesh.geometry = out;
  const cell = { mesh, box: new THREE.Box3().setFromObject(mesh), near: false, far: [0, flat.length + face.length], close: [flat.length, face.length + worn.length] };
  out.setDrawRange(...cell.far);
  cells.push(cell);
}

// Each frame: the worn edges near you, or as far as the scope brings them.
export function cullWear(cells, viewer, zoom = 1) {
  if (!cells) return;
  const r = NEAR * Math.min(zoom, 8);
  for (const c of cells) {
    c.near = c.box.distanceToPoint(viewer) < r;
    c.mesh.geometry.setDrawRange(...(c.near ? c.close : c.far));
  }
}
