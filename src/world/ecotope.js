// What grows on a site, and why there (after the "ecotope" idea: the smallest patch of ground whose
// conditions are the same). A map that asks for it (`ecotope`, the railway first) gets a fine picture of
// its site, half a metre to the cell, with for every spot:
//   sun     how much of the day the sun reaches it, past the walls and roofs (0…1);
//   rain    whether rain does: 0 under a roof or a canopy;
//   tread   how much it is walked: the guards' beats (map.routes), the posts where men stand, the map's
//           own `trails`, and the way people really go from each door to the nearest of those;
//   wall    how near the foot of a wall is, where no boot comes and the rain runs down.
// From those: what the ground looks like (terrain.js blends in `texture`: green, bare, moss), what stands
// on it (`plants`: grass and flowers in the sun, ferns in the damp shade, nothing on a path or under a
// roof) and how high moss climbs a wall that never dries.
// The first half is pure (no three.js: tests/ecotope.test.js); ecotope-view.js draws it.
import { fbm, valueNoise, makeRng, smoothstep, clamp } from './noise.js';

export const CELL = 0.5;       // m

// site: { box: [x0, z0, x1, z1], solids: [{ x0, z0, x1, z1, top }] (metres above the ground there),
//   roofs: [the same: what hangs overhead], suns: [[x, y, z], …] (toward the sun, over the day),
//   lines: [{ pts, w, k }] (walked ways: half width, how hard), posts: [[x, z, r]], doors: [[x, z]],
//   soil(x, z): 0 stones … 1 earth }
export function survey({ box: [x0, z0, x1, z1], solids = [], roofs = [], suns = [], lines = [], posts = [], doors = [], soil = () => 1, stay = 0.5 }) {
  const nx = Math.ceil((x1 - x0) / CELL), nz = Math.ceil((z1 - z0) / CELL), n = nx * nz;
  const solid = new Uint8Array(n), top = new Float32Array(n), over = new Uint8Array(n);
  const fill = (b, f) => {
    // (every cell it takes up a quarter metre of or more, and at least one: a house's wall is thinner than a cell)
    const i0 = Math.floor((b.x0 - x0) / CELL + 0.5), i1 = Math.max(i0 + 1, Math.ceil((b.x1 - x0) / CELL - 0.5));
    const j0 = Math.floor((b.z0 - z0) / CELL + 0.5), j1 = Math.max(j0 + 1, Math.ceil((b.z1 - z0) / CELL - 0.5));
    for (let j = Math.max(0, j0); j < Math.min(nz, j1); j++) for (let i = Math.max(0, i0); i < Math.min(nx, i1); i++) f(j * nx + i);
  };
  for (const b of solids) fill(b, (k) => { solid[k] = 1; top[k] = Math.max(top[k], b.top); });
  for (const b of roofs) fill(b, (k) => { over[k] = 1; top[k] = Math.max(top[k], b.top); });

  // The sun: from each spot toward where it stands at several hours, is there anything taller in the way?
  const sun = new Float32Array(n), step = CELL * 1.4;
  const rays = suns.filter(s => s[1] > 0.02).map(([x, y, z]) => { const h = Math.hypot(x, z) || 1e-6; return { dx: x / h * step / CELL, dz: z / h * step / CELL, up: y / h * step }; });
  let tallest = 0;
  for (let k = 0; k < n; k++) if (top[k] > tallest) tallest = top[k];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    if (solid[k]) continue;
    let lit = 0;
    for (const r of rays) {
      let h = 0, u = i + 0.5, v = j + 0.5, clear = 1;
      while ((h += r.up) < tallest) {
        u += r.dx; v += r.dz;
        if (u < 0 || v < 0 || u >= nx || v >= nz) break;
        if (top[(v | 0) * nx + (u | 0)] > h) { clear = 0; break; }
      }
      lit += clear;
    }
    sun[k] = rays.length ? lit / rays.length : 1;
  }

  // How far the nearest wall stands (chamfered: near enough to a circle).
  const wall = new Float32Array(n).fill(1e3);
  for (let k = 0; k < n; k++) if (solid[k] && top[k] > 0.4) wall[k] = 0;
  const relax = (k, i, j, di, dj, c) => { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < nx && b < nz) wall[k] = Math.min(wall[k], wall[b * nx + a] + c); };
  const D = CELL * Math.SQRT2;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; relax(k, i, j, -1, 0, CELL); relax(k, i, j, 0, -1, CELL); relax(k, i, j, -1, -1, D); relax(k, i, j, 1, -1, D); }
  for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; relax(k, i, j, 1, 0, CELL); relax(k, i, j, 0, 1, CELL); relax(k, i, j, 1, 1, D); relax(k, i, j, -1, 1, D); }

  // The walked ways, and from every door the way people take to the nearest of them.
  const all = [...lines, ...desire({ x0, z0, nx, nz, solid, lines, doors })];
  const tread = new Float32Array(n);
  const wear = (x, z, f) => { const i = Math.floor((x - x0) / CELL), j = Math.floor((z - z0) / CELL); if (i >= 0 && j >= 0 && i < nx && j < nz) f(j * nx + i); };
  for (const { pts, w = 0.5, k = 1 } of all) for (let s = 0; s < pts.length - 1; s++) {
    const [ax, az] = pts[s], [bx, bz] = pts[s + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9, R = w + 2.2;
    for (let z = Math.min(az, bz) - R; z <= Math.max(az, bz) + R; z += CELL) for (let x = Math.min(ax, bx) - R; x <= Math.max(ax, bx) + R; x += CELL) wear(x, z, (c) => {
      const px = x0 + (c % nx + 0.5) * CELL, pz = z0 + (Math.floor(c / nx) + 0.5) * CELL;
      const t = clamp(((px - ax) * dx + (pz - az) * dz) / L2, 0, 1);
      // Nobody walks a ruler's line: the way wanders a little and is broader in places.
      const ox = (valueNoise(px * 0.16 + 9, pz * 0.16) - 0.5) * 1.3, oz = (valueNoise(px * 0.16, pz * 0.16 + 31) - 0.5) * 1.3;
      const d = Math.hypot(px + ox - ax - t * dx, pz + oz - az - t * dz), ww = w * (0.75 + 0.6 * valueNoise(px * 0.23 + 4, pz * 0.23));
      tread[c] = Math.max(tread[c], k * (1 - smoothstep(ww * 0.7, ww * 0.7 + 0.8, d)));
    });
  }
  for (const [px, pz, r = 1.2, k = 0.9] of posts) for (let z = pz - r - 1; z <= pz + r + 1; z += CELL) for (let x = px - r - 1; x <= px + r + 1; x += CELL)
    wear(x, z, (c) => { tread[c] = Math.max(tread[c], k * (1 - smoothstep(r * 0.4, r + 0.8, Math.hypot(x - px, z - pz)))); });

  // Together: how much grows (green), how bare it lies, and how damp it stays (moss, ferns).
  const green = new Float32Array(n), bare = new Float32Array(n), damp = new Float32Array(n), foot = new Float32Array(n);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    if (solid[k]) continue;
    const x = x0 + (i + 0.5) * CELL, z = z0 + (j + 0.5) * CELL, rain = over[k] ? 0 : 1, earth = soil(x, z);
    foot[k] = 1 - smoothstep(0.3, 1.5, wall[k] - 0.2 + (valueNoise(x * 0.5, z * 0.5) - 0.5) * 0.7);
    // Patches: ground nobody crosses greens over, in islands; the foot of a wall always does.
    const patch = smoothstep(0.62 - stay * 0.3, 0.72 - stay * 0.12, fbm(x * 0.055 + 3, z * 0.055 - 7, 3) + (valueNoise(x * 0.45, z * 0.45) - 0.5) * 0.16);
    const alive = rain * (1 - tread[k]) * (0.2 + 0.8 * earth);
    green[k] = alive * clamp(Math.max(patch * 0.85, foot[k]) * (0.55 + 0.45 * sun[k]), 0, 1);
    damp[k] = rain * (1 - 0.8 * tread[k]) * (1 - smoothstep(0.1, 0.55, sun[k])) * (0.35 + 0.65 * foot[k]);
    bare[k] = Math.max(tread[k], rain ? 0 : 0.7);
  }
  return { x0, z0, nx, nz, solid, over, sun, wall, tread, green, bare, damp, foot, ways: all };
}

// Where a path wears itself: from every door the cheapest way over open ground to the nearest walked
// line (Dijkstra out from the lines, on a 1 m grid; ground already walked is easier, so ways join up).
function desire({ x0, z0, nx, nz, solid, lines, doors }) {
  if (!doors.length || !lines.length) return [];
  const F = 2, mx = Math.ceil(nx / F), mz = Math.ceil(nz / F), m = mx * mz, S = CELL * F;
  const block = new Uint8Array(m);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (solid[j * nx + i]) block[(j / F | 0) * mx + (i / F | 0)] = 1;
  const cell = (x, z) => { const i = Math.floor((x - x0) / S), j = Math.floor((z - z0) / S); return i >= 0 && j >= 0 && i < mx && j < mz ? j * mx + i : -1; };
  const cost = new Float64Array(m).fill(Infinity), from = new Int32Array(m).fill(-1), heap = [];
  const push = (k, c) => { let i = heap.push([c, k]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const r = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; for (let i = 0; ;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; };
  for (const { pts } of lines) for (let s = 0; s < pts.length - 1; s++) {
    const [a, b] = [pts[s], pts[s + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), q = Math.max(1, Math.ceil(L / S * 2));
    for (let i = 0; i <= q; i++) { const k = cell(a[0] + (b[0] - a[0]) * i / q, a[1] + (b[1] - a[1]) * i / q); if (k >= 0 && cost[k] > 0) { cost[k] = 0; push(k, 0); } }
  }
  while (heap.length) {
    const [c, k] = pop();
    if (c > cost[k]) continue;
    const i = k % mx, j = (k - i) / mx;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = i + di, b = j + dj, t = b * mx + a;
      if ((!di && !dj) || a < 0 || b < 0 || a >= mx || b >= mz || block[t]) continue;
      if (di && dj && (block[j * mx + a] || block[b * mx + i])) continue;       // (not through a corner)
      const w = c + Math.hypot(di, dj);
      if (w < cost[t]) { cost[t] = w; from[t] = k; push(t, w); }
    }
  }
  const out = [];
  for (const [dx, dz] of doors) {
    // (the door's own cell is in the wall: start from the open one beside it that is best off)
    let k = -1;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const c = cell(dx + i * S, dz + j * S); if (c >= 0 && !block[c] && cost[c] < (k < 0 ? 60 : cost[k])) k = c; }
    if (k < 0) continue;                                                       // (no way out within 60 m)
    const p = [[dx, dz]];
    for (; k >= 0; k = from[k]) p.push([x0 + (k % mx + 0.5) * S, z0 + (Math.floor(k / mx) + 0.5) * S]);
    // The grid's steps smoothed into a walk.
    let q = p;
    for (let r = 0; r < 6; r++) q = q.map((v, i) => (i === 0 || i === q.length - 1 ? v : [(q[i - 1][0] + v[0] * 2 + q[i + 1][0]) / 4, (q[i - 1][1] + v[1] * 2 + q[i + 1][1]) / 4]));
    if (q.length > 1) out.push({ pts: q, w: 0.5, k: 0.95 });
  }
  return out;
}

// What stands there: [{ kind, x, z, s, a }], every plant with its reason.
export function plants(S, { seed = 5, most = 16000 } = {}) {
  const rng = makeRng(seed), out = [];
  const add = (kind, i, j, s) => out.push({ kind, x: S.x0 + (i + rng()) * CELL, z: S.z0 + (j + rng()) * CELL, s, a: rng() * Math.PI * 2 });
  for (let j = 0; j < S.nz; j++) for (let i = 0; i < S.nx; i++) {
    const k = j * S.nx + i, g = S.green[k];
    if (S.solid[k] || S.over[k] || S.tread[k] > 0.35 || g < 0.12) continue;
    const x = S.x0 + i * CELL, z = S.z0 + j * CELL, foot = S.foot[k], sunny = S.sun[k], shade = S.damp[k];
    const drift = fbm(x * 0.09 + 40, z * 0.09, 2);                                 // (each kind in its own drifts)
    if (shade > 0.3 && rng() < shade * 0.24) add('fern', i, j, 0.55 + rng() * 0.75); // damp, never dry: ferns
    if (rng() < g * (foot > 0.4 ? 0.62 : 0.34) * (shade > 0.5 ? 0.5 : 1)) add(foot > 0.45 && rng() < 0.5 ? 'tall' : 'tuft', i, j, 0.55 + 0.6 * rng() + 0.25 * foot);
    if (sunny > 0.7 && drift > 0.54 && rng() < g * 0.022) add('poppy', i, j, 0.6 + rng() * 0.4);   // dry, sunny, disturbed: poppies
    if (sunny > 0.3 && sunny <= 0.8 && drift < 0.44 && rng() < g * 0.05) add('anemone', i, j, 0.9 + rng() * 0.5);
    if (foot > 0.5 && sunny > 0.4 && rng() < 0.012) add('bush', i, j, 0.35 + rng() * 0.4);          // a seedling nobody pulled out
  }
  while (out.length > most) out.splice(Math.floor(rng() * out.length), 1);
  return out;
}

// The ground's share, for the shader: green, bare, moss (0…255), and how far inside the site it is.
export function groundImage(S, edge = 7) {
  const d = new Uint8Array(S.nx * S.nz * 4), b = (v) => Math.round(clamp(v, 0, 1) * 255);
  for (let j = 0; j < S.nz; j++) for (let i = 0; i < S.nx; i++) {
    const k = j * S.nx + i, r = Math.min(i, j, S.nx - 1 - i, S.nz - 1 - j) * CELL;
    d.set([b(S.green[k]), b(S.bare[k]), b(S.damp[k]), b(smoothstep(0.5, edge, r))], k * 4);
  }
  // Under a wall it goes on as it is beside it: the picture is read smoothly, and would fade out at the wall's foot.
  const known = S.solid.map(v => 1 - v);
  for (let pass = 0; pass < 2; pass++) {
    const was = known.slice();
    for (let j = 1; j < S.nz - 1; j++) for (let i = 1; i < S.nx - 1; i++) {
      const k = j * S.nx + i;
      if (was[k]) continue;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const t = k + b * S.nx + a;
        if (!was[t] || S.over[t]) continue;      // (what is outside, not the floor within)
        known[k] = 1;
        for (const c of [0, 2]) d[k * 4 + c] = Math.max(d[k * 4 + c], d[t * 4 + c]);
      }
    }
  }
  return d;
}
