// How the trees stand in each kind of country (planting.js's patterns), from how the real places
// look. Each recipe gets the kit and `c`: { rng, at (biomes.js's `at`), roads, hedges, waters, sea,
// height, relief, contour, slope, o (the biome's numbers), HX, HZ }. The reference, in short:
//   Tuscany, 1944: mixed farming, not monoculture. Olives on a planted grid (7–8 m, rows along the
//     contour), fields with rows of trees through them; cypress in avenues on the drives (in runs,
//     both sides) and in small clumps on knolls; umbrella pines alone or in twos to fours on crests;
//     oak (the beech model) only where the plough can't go: gullies and steep slopes.
//   Liguria: the hillside terraced from just above the shore, olives along each terrace; pines on
//     the rocky spurs and the steep ground; maquis between (ground.js's bushes).
//   Coast cliffs: nothing tall near the edge; pines inland, in the hollows, bent away from the sea.
//   Heath: open heather; straight-edged plantation blocks of spruce (the fir model) a few rows
//     deep; birch woods with saplings spreading out in front; a lone birch or pine far apart.
//   Hedged fields (the Po plain): trees standing in the hedges every 10 m or so; rows of poplars
//     (the birch model) along the tracks; a copse here and there, willows round the water.
//   Limestone ridge: hardly a tree; small olive groves in the hollows where the soil gathers,
//     pines in twos and threes on the crests, cypress by the tracks.
//   Alpine: closed woods with hard edges and clearings, spruce and fir on the north slopes and
//     low down, larch on the sunny ones and at the tree line; alder (the birch) along the river.
import { fbm, smoothstep } from './noise.js';

const dry = (at, m = 0.4) => at.water == null || at.y > at.water + m;

// Pines in twos to fours (or any kind in a clump) on the crests: `tries` spots, kept where `ok`.
function crestGroups(k, c, name, tries, { n = [2, 4], r = 12, sp = 9, ok }) {
  for (let i = 0; i < tries; i++) {
    const x = (c.rng() * 2 - 1) * c.HX, z = (c.rng() * 2 - 1) * c.HZ;
    if (ok(x, z)) k.group(name, x, z, n[0] + Math.floor(c.rng() * (n[1] - n[0] + 1)), r, { sp });
  }
}

export const RECIPES = {
  tuscan: {
    kinds: ['olive', 'cypress', 'pine', 'beech'],
    plant(k, c) {
      const { rng, relief, slope, contour } = c;
      // Cypress avenues on the drives and roads: both sides, in runs (the stretch to a farm or a
      // villa), gaps where one died.
      c.roads.forEach((r, i) => {
        if (r.kind === 'path') return;
        k.line('cypress', r.path.pts, { step: 8, offset: r.width / 2 + 2.4, sides: [-1, 1], runs: r.kind === 'road' ? 0.3 : 0.45, runLen: 90, gap: 0.06, gapLen: [1, 2], jitter: 0.35, s: [0.6, 1], sp: 5, seed: i + 1 });
      });
      // A map whose main road is its roadCenterZ (Vineyard, Bell Tower): that road too.
      if (c.map.roadCenterZ && !c.roads.some(r => r.kind === 'road')) {
        let seg = [];
        const flush = () => { if (seg.length > 2) k.line('cypress', seg, { step: 8, offset: 4.9, sides: [-1, 1], runs: 0.45, runLen: 90, gap: 0.06, gapLen: [1, 2], jitter: 0.35, s: [0.6, 1], sp: 5, seed: 9 }); seg = []; };
        for (let x = -c.HX; x <= c.HX; x += 6) { const z = c.map.roadCenterZ(x); if (Number.isFinite(z)) seg.push([x, z]); else flush(); }
        flush();
      }
      // Umbrella pines in twos to fours on the crests and spurs; cypresses in clumps on knolls.
      crestGroups(k, c, 'pine', 260, { n: [2, 4], r: 13, sp: 9, ok: (x, z) => relief(x, z, 30) > 1.8 && slope(x, z) < 0.4 && rng() < 0.55 });
      crestGroups(k, c, 'cypress', 90, { n: [3, 5], r: 5, sp: 2.8, ok: (x, z) => relief(x, z, 22) > 2.5 && rng() < 0.4 });
      // Oak where nothing is farmed: the gullies and the steep slopes, as woods with edges.
      k.woods('beech', (x, z) => {
        const g = smoothstep(0.8, 3.2, -relief(x, z, 28)), st = smoothstep(0.42, 0.65, slope(x, z));
        return Math.max(g, st * 0.85) * (0.5 + 0.65 * fbm(x * 0.008 + 40, z * 0.008, 2));
      }, { spacing: 5, rag: 0.16, front: 0.04, seed: 3 });
      // The farmland: olive groves on the planted grid, their rows along the contour; fields of
      // wheat with rows of trees through them (vines trained on them, 1944); the rest open.
      k.parcels(95, (P) => {
        if (P.hash < 0.28) k.grid('olive', { x: P.x, z: P.z, w: P.w, d: P.d, angle: contour(P.x, P.z), dx: 7.5, dz: 8, miss: 0.08,
          inside: (x, z) => slope(x, z) < 0.32 && relief(x, z, 25) > -1.2 });
        else if (P.hash < 0.4) k.grid((x, z) => (rng() < 0.7 ? 'olive' : 'beech'), { x: P.x, z: P.z, w: P.w, d: P.d, angle: contour(P.x, P.z), dx: 10, dz: 24, miss: 0.25,
          inside: (x, z) => slope(x, z) < 0.3, s: [0.3, 0.8] });
      }, { seed: 2 });
      // And now and then a lone tree in the open.
      k.lone(() => (rng() < 0.5 ? 'pine' : 'beech'), (x, z) => (slope(x, z) < 0.25 ? 0.6 : 0.2), 45, { sp: 15 });
    },
  },

  liguria: {
    kinds: ['olive', 'pine', 'cypress'],
    plant(k, c) {
      const { rng, relief, slope, contour } = c;
      // The terraces: olives along the contour over most of the hillside.
      k.parcels(70, (P) => {
        if (P.hash < 0.64) k.grid('olive', { x: P.x, z: P.z, w: P.w * 1.1, d: P.d * 1.1, angle: contour(P.x, P.z), dx: 6, dz: 6.5, miss: 0.12,
          inside: (x, z) => { const s = slope(x, z); return s > 0.05 && s < 0.62 && relief(x, z, 20) < 3.5; } });
      }, { seed: 5, turn: 0.08 });
      // Pines on the rocky spurs and the steep ground.
      k.woods('pine', (x, z) => Math.max(smoothstep(2.5, 6, relief(x, z, 30)), smoothstep(0.55, 0.85, slope(x, z))) * (0.6 + 0.5 * fbm(x * 0.01 + 8, z * 0.01, 2)),
        { spacing: 9, rag: 0.2, front: 0.12, seed: 6 });
      crestGroups(k, c, 'cypress', 40, { n: [1, 3], r: 4, sp: 3, ok: (x, z) => relief(x, z, 20) > 1 && slope(x, z) < 0.3 && rng() < 0.5 });
    },
  },

  coast: {
    kinds: ['pine'],
    plant(k, c) {
      const sea = c.sea ?? 0, dune = c.o.dune ?? 7, R = 90;
      let lean = null;
      // Far enough from the sea (nothing lower than it within R m), and which way the sea lies.
      const inland = (x, z) => {
        let lo = Infinity, dx = 0, dz = 0;
        for (let a = 0; a < 8; a++) { const ax = Math.cos(a * Math.PI / 4), az = Math.sin(a * Math.PI / 4), h = c.height(x + ax * R, z + az * R); if (h < lo) { lo = h; dx = ax; dz = az; } }
        lean = [-dx * 0.16, -dz * 0.16];
        return lo > sea + 1.5;
      };
      k.woods(() => ({ name: 'pine', lean }), (x, z) => {
        const at = c.at(x, z);
        if (at.y < sea + dune + 3 || at.up < 0.8 || !inland(x, z)) return 0;
        return smoothstep(0.4, 3, -c.relief(x, z, 30)) * 0.6 + smoothstep(0.52, 0.7, fbm(x * 0.008 + 4, z * 0.008, 3)) * 0.55;
      }, { spacing: 7, front: 0.1, edge: 0.08, seed: 11 });
    },
  },

  heath: {
    kinds: ['birch', 'pine', 'fir'],
    plant(k, c) {
      const { rng } = c, wet = c.o.wet ?? 1.2;
      // Plantation blocks: straight edges, a few rows deep, square to the field.
      k.parcels(150, (P) => {
        if (P.hash >= 0.2) return;
        const rows = 3 + Math.floor(P.hash * 40) % 6;
        k.grid('fir', { x: P.x, z: P.z, w: P.w, d: rows * 4.5, angle: P.angle * 0.2, dx: 4, dz: 4.5, miss: 0.04, jitter: 0.25, s: [0.45, 0.75],
          inside: (x, z) => { const at = c.at(x, z); return at.up > 0.9 && dry(at, wet); } });
      }, { seed: 9 });
      // Birch woods, their saplings spreading out over the heath in front of them.
      k.woods('birch', (x, z) => {
        const at = c.at(x, z);
        if (at.up < 0.85 || !dry(at, wet)) return 0;
        return smoothstep(0.5, 0.72, fbm(x * 0.009 + 7, z * 0.009, 3));
      }, { spacing: 5, front: 0.2, edge: 0.12, seed: 12 });
      k.lone(() => (rng() < 0.7 ? 'birch' : 'pine'), (x, z) => { const at = c.at(x, z); return at.up > 0.9 && dry(at, wet) ? 1 : 0; }, 70, { sp: 25 });
    },
  },

  bocage: {
    kinds: ['beech', 'birch'],
    plant(k, c) {
      const { rng } = c;
      // Trees standing in the hedges.
      c.hedges.forEach((h, i) => k.line(() => (rng() < 0.65 ? 'beech' : 'birch'), h, { step: 11, jitter: 2.5, gap: 0.18, gapLen: [1, 3], s: [0.3, 1], sp: 6, seed: i }));
      // Rows of poplars along the tracks and lanes, in runs, on one side.
      c.roads.forEach((r, i) => { if (r.kind !== 'road') k.line('birch', r.path.pts, { step: 7, offset: r.width / 2 + 2, sides: [1], runs: 0.45, runLen: 80, s: [0.6, 1], sp: 4.5, seed: 20 + i }); });
      // A copse here and there; willows round the water.
      k.woods(() => (rng() < 0.7 ? 'beech' : 'birch'), (x, z) => {
        const at = c.at(x, z);
        if (at.up < 0.85) return 0;
        const shore = at.water != null && at.y > at.water + 0.4 && at.y < at.water + 2.5 ? 0.8 : 0;
        return Math.max(shore, smoothstep(0.66, 0.78, fbm(x * 0.01 + 2, z * 0.01, 3)));
      }, { spacing: 5.5, front: 0.06, seed: 14 });
    },
  },

  limestone: {
    kinds: ['olive', 'cypress', 'pine'],
    plant(k, c) {
      const { rng, relief, slope, contour } = c;
      // Small olive groves in the hollows, where the soil gathers.
      k.parcels(90, (P) => {
        if (P.hash < 0.4 && relief(P.x, P.z, 35) < -0.4 && slope(P.x, P.z) < 0.3)
          k.grid('olive', { x: P.x, z: P.z, w: P.w * 0.7, d: P.d * 0.7, angle: contour(P.x, P.z), dx: 8, dz: 8.5, miss: 0.15, inside: (x, z) => slope(x, z) < 0.35 });
      }, { seed: 13 });
      crestGroups(k, c, 'pine', 170, { n: [2, 3], r: 11, sp: 8, ok: (x, z) => relief(x, z, 30) > 2 && slope(x, z) < 0.45 && rng() < 0.4 });
      c.roads.forEach((r, i) => k.line('cypress', r.path.pts, { step: 9, offset: r.width / 2 + 2.2, sides: [-1, 1], runs: 0.2, runLen: 60, s: [0.6, 1], sp: 5, seed: 30 + i }));
    },
  },

  alpine: {
    kinds: ['larch', 'fir', 'birch'],
    plant(k, c) {
      const o = c.o, thin = (1 - (o.density ?? 1)) * 0.22;
      // Closed woods with hard edges and clearings: spruce and fir on the north-facing slopes and
      // low down, larch on the sunny side and toward the tree line.
      k.woods((x, z, m) => {
        const north = c.height(x, z + 5) - c.height(x, z - 5) > 0.8, low = c.height(x, z) < o.treeLine - 55;
        return (north || low) && m > 0.58 ? 'fir' : 'larch';
      }, (x, z) => {
        const at = c.at(x, z);
        if (at.up < 0.72 || !dry(at, 0.6) || (c.sea != null && at.y < c.sea + 4)) return 0;
        const line = 1 - smoothstep(o.treeLine - 35, o.treeLine, at.y + (fbm(x * 0.01, z * 0.01, 2) - 0.5) * 30);
        const stand = smoothstep(0.28, 0.5, fbm(x * 0.009 + 21, z * 0.009 - 5, 3));
        return line * stand - thin;
      }, { spacing: 4.5, rag: 0.2, front: 0.06, seed: 15 });
      // Alder along the river (the birch model), a belt on the low banks.
      if (c.sea != null) k.woods('birch', (x, z) => {
        const at = c.at(x, z);
        return at.y > c.sea + 0.6 && at.y < c.sea + 5 && at.up > 0.8 ? 0.75 * smoothstep(0.3, 0.5, fbm(x * 0.02 + 3, z * 0.02, 2)) + 0.2 : 0;
      }, { spacing: 4.5, front: 0.1, seed: 16 });
    },
  },
};

// The recipe a map plants with: its own (`plant`: a recipe's name or { kinds, plant }), its
// biome's, or Tuscany's; null for a map with its own `forest` (the Black Pine woods: vegetation.js
// plants those as before).
export function recipeOf(map, biomeKind) {
  if (map?.forest && !map.plant) return null;
  const r = map?.plant ?? biomeKind ?? 'tuscan';
  return typeof r === 'string' ? RECIPES[r] ?? null : r;
}
