// Planting in patterns, the way trees stand in a real landscape, instead of one at a time at random
// inside a noise mask (which from any height read as savanna: lone trees dotted evenly over bare
// grass). Pure (no three.js: tests/planting.test.js). A recipe (biomes.js, or a map's own `plant`)
// calls these; each adds candidates { name, x, z, s, sp, lean } that vegetation.js then plants,
// in the order given, skipping any that land on a road, in a clearing, in water or too close to a
// tree already planted (sp: that candidate's own spacing):
//   woods(pick, mask)       a wood: closed in its core (older, bigger trees), thinner and younger at
//                           a ragged edge, the odd sapling out in front of it; mask 0…1, the edge
//                           at 0.5, so a soft noise turns into a wood with a shape and open land
//                           round it, not a sprinkling;
//   line(pick, pts)         a row along a polyline (an avenue on a drive, the trees in a hedge,
//                           poplars on a ditch), in runs with gaps, on one side or both;
//   grid(pick, rect)        an orchard on a planted grid, its rows turned (to the contour, the
//                           field), a few trees missing and none quite on the mark;
//   group(pick, x, z, n, r) a clump (pines on a crest, cypresses on a knoll);
//   lone(pick, p, n)        n tries at single trees, each kept with probability p(x, z);
//   parcels(size, fn)       the land cut into fields of about `size` metres, uneven and turned a
//                           little, each with its own hash 0…1: fn(parcel) decides what grows there.
// pick: a kind's name, or (x, z, m) → name | { name, lean } | null.
import { valueNoise, smoothstep, clamp } from './noise.js';

const hash = (i, j, seed = 0) => { const v = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return v - Math.floor(v); };

// open(x, z) 0…1: how far a wood may grow there (1 everywhere unless given: vegetation.js keeps the
// woods off the target area and the line from the start to it, the sniper's long look).
export function makeKit({ rng, HX, HZ, open = null }) {
  const out = [];
  const put = (pick, x, z, m, s, sp) => {
    const p = typeof pick === 'function' ? pick(x, z, m) : pick;
    if (!p) return;
    const o = typeof p === 'string' ? { name: p } : p;
    out.push({ name: o.name, x, z, s: clamp(o.s ?? s, 0, 1), sp: o.sp ?? sp, lean: o.lean ?? null });
  };

  function woods(pick, mask, { spacing = 4, rag = 0.22, edge = 0.1, front = 0.05, box = [-HX, -HZ, HX, HZ], seed = 0 } = {}) {
    for (let z = box[1]; z < box[3]; z += spacing) for (let x = box[0]; x < box[2]; x += spacing) {
      const px = x + (rng() - 0.5) * spacing * 0.9, pz = z + (rng() - 0.5) * spacing * 0.9;
      const m = mask(px, pz) * (open ? open(px, pz) : 1);
      if (!(m > 0.5 - edge * 2 - rag)) continue;
      const e = m + (valueNoise(px * 0.07 + seed, pz * 0.07 - seed) - 0.5) * 2 * rag;   // (a ragged edge, bays and spurs)
      let keep, s;
      if (e >= 0.5 + edge) { keep = rng() < 0.93; s = 0.4 + rng() * 0.6; }          // the core: closed, old trees
      else if (e >= 0.5) { keep = rng() < 0.6; s = rng() * 0.65; }                  // the edge: thinner, younger
      else if (e >= 0.5 - edge * 2) { keep = rng() < front; s = rng() * 0.4; }      // a sapling or two out in front
      else continue;
      if (keep) put(pick, px, pz, m, s, spacing * 0.72);
    }
  }

  function line(pick, pts, { step = 8, jitter = 0.8, offset = 0, sides = [0], gap = 0.12, gapLen = [2, 5], runs = 1, runLen = 110, s = [0.55, 1], sp = null, seed = 0 } = {}) {
    let d = 0, skip = 0, next = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 1e-6) continue;
      const tx = (x1 - x0) / len, tz = (z1 - z0) / len;
      while (next <= d + len) {
        const t = (next - d) / len, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
        const inRun = runs >= 1 || hash(Math.floor(next / runLen), 0, seed) < runs;   // (stretches of about runLen m, that share of them planted)
        if (skip > 0) skip--;
        else if (rng() < gap) skip = gapLen[0] + Math.floor(rng() * (gapLen[1] - gapLen[0] + 1));
        else if (inRun) for (const side of sides) {
          const along = (rng() - 0.5) * jitter * 2, across = (rng() - 0.5) * jitter;
          put(pick, x + tx * along - tz * (side * offset + across), z + tz * along + tx * (side * offset + across), 1, s[0] + rng() * (s[1] - s[0]), sp ?? step * 0.6);
        }
        next += step;
      }
      d += len;
    }
  }

  // An orchard: centre (x, z), w × d metres, turned by `angle` (its rows run along the turned x).
  function grid(pick, { x, z, w, d, angle = 0, dx = 7, dz = 7, miss = 0.07, jitter = 0.35, inside = null, s = [0.35, 0.9] }) {
    const c = Math.cos(angle), sn = Math.sin(angle);
    for (let v = -d / 2 + dz / 2; v <= d / 2; v += dz) for (let u = -w / 2 + dx / 2; u <= w / 2; u += dx) {
      if (rng() < miss) continue;
      const uu = u + (rng() - 0.5) * jitter * 2, vv = v + (rng() - 0.5) * jitter * 2;
      const px = x + uu * c - vv * sn, pz = z + uu * sn + vv * c;
      if (inside && !inside(px, pz)) continue;
      put(pick, px, pz, 1, s[0] + rng() * (s[1] - s[0]), Math.min(dx, dz) * 0.7);
    }
  }

  function group(pick, x, z, n, r, { sp = r * 0.6, s = [0.4, 1] } = {}) {
    for (let i = 0, tries = 0; i < n && tries < n * 8; tries++) {
      const a = rng() * Math.PI * 2, q = i === 0 ? 0 : r * Math.sqrt(rng());
      put(pick, x + Math.cos(a) * q, z + Math.sin(a) * q, 1, s[0] + rng() * (s[1] - s[0]), sp);
      i++;
    }
  }

  function lone(pick, p, n, { sp = 12, s = [0.5, 1], box = [-HX, -HZ, HX, HZ] } = {}) {
    for (let i = 0; i < n; i++) {
      const x = box[0] + rng() * (box[2] - box[0]), z = box[1] + rng() * (box[3] - box[1]);
      if (rng() < p(x, z)) put(pick, x, z, 1, s[0] + rng() * (s[1] - s[0]), sp);
    }
  }

  // Fields: an uneven grid of about `size` m, each cell's corner pushed about, the field inset
  // from its neighbours (a hedge, a wall, a track between) and turned a little.
  function parcels(size, fn, { seed = 0, turn = 0.25, box = [-HX, -HZ, HX, HZ] } = {}) {
    for (let j = Math.floor(box[1] / size); j * size < box[3]; j++) for (let i = Math.floor(box[0] / size); i * size < box[2]; i++) {
      const h = hash(i, j, seed), h2 = hash(j, i, seed + 3), h3 = hash(i + 7, j - 3, seed + 5);
      const w = size * (0.62 + 0.3 * h2), d = size * (0.58 + 0.3 * h3);
      const x = (i + 0.5) * size + (h2 - 0.5) * (size - w), z = (j + 0.5) * size + (h3 - 0.5) * (size - d);
      fn({ x, z, w, d, angle: (h - 0.5) * 2 * turn, hash: h, i, j });
    }
  }

  return { out, woods, line, grid, group, lone, parcels, hash };
}

// What a recipe can ask about the land, from heightAt alone (the terrain module passes its own).
export function landHelpers(height) {
  // How far a spot stands above (+) or sits below (−) the ground r metres round it: a crest, a knoll,
  // a spur > 0; a gully, a hollow < 0.
  const relief = (x, z, r = 25) => height(x, z) - (height(x + r, z) + height(x - r, z) + height(x, z + r) + height(x, z - r)) / 4;
  // The direction along the contour (radians, for an orchard's rows): across the fall line.
  const contour = (x, z) => {
    const gx = height(x + 2, z) - height(x - 2, z), gz = height(x, z + 2) - height(x, z - 2);
    return Math.atan2(gz, gx) + Math.PI / 2;
  };
  const slope = (x, z) => { const gx = (height(x + 1.5, z) - height(x - 1.5, z)) / 3, gz = (height(x, z + 1.5) - height(x, z - 1.5)) / 3; return Math.hypot(gx, gz); };
  return { relief, contour, slope, band: (v, a, b, soft = 0.1) => smoothstep(a - soft, a + soft, v) * (1 - smoothstep(b - soft, b + soft, v)) };
}
