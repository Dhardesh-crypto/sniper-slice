// Planting in patterns (src/world/planting.js) and the recipes that use it (recipes.js): pure, no
// three.js. What makes it read as a landscape and not a sprinkling: woods with a closed core and
// open ground round them, rows that follow their line, orchards on their grid.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeKit, landHelpers } from '../src/world/planting.js';
import { RECIPES, recipeOf } from '../src/world/recipes.js';
import { makeRng } from '../src/world/noise.js';

const kit = (o = {}) => makeKit({ rng: makeRng(7), HX: 200, HZ: 200, ...o });

test('woods: closed inside the mask, almost nothing out in the open, bigger trees in the core', () => {
  const k = kit();
  k.woods('beech', (x) => Math.min(1, Math.max(0, 0.5 - x / 60)), { spacing: 4 });
  const west = k.out.filter(t => t.x < -20), east = k.out.filter(t => t.x > 30);
  assert.ok(west.length > 1500, `a closed wood: ${west.length}`);
  assert.equal(east.length, 0, 'no trees out in the open');
  const core = west.filter(t => t.x < -60), avg = (a) => a.reduce((s, t) => s + t.s, 0) / a.length;
  const edge = k.out.filter(t => t.x > -4);
  assert.ok(edge.length > 0 && avg(core) > avg(edge) + 0.15, `older in the core (${avg(core).toFixed(2)}) than at the edge (${avg(edge).toFixed(2)})`);
});

test('woods: open() keeps them off where it says', () => {
  const k = kit({ open: (x, z) => (Math.hypot(x, z) < 80 ? 0 : 1) });
  k.woods('fir', () => 1, { spacing: 5 });
  assert.ok(k.out.length > 500);
  assert.ok(k.out.every(t => Math.hypot(t.x, t.z) > 60), 'none in the cleared circle');
});

test('line: trees along the polyline at its offset, on both sides, with gaps', () => {
  const k = kit();
  k.line('cypress', [[-150, 10], [150, 10]], { step: 8, offset: 5, sides: [-1, 1], gap: 0.1, jitter: 0.3 });
  assert.ok(k.out.length > 40 && k.out.length < 76, `${k.out.length} trees`);
  for (const t of k.out) assert.ok(Math.abs(Math.abs(t.z - 10) - 5) < 0.5, `off the avenue line: ${t.z}`);
  assert.ok(k.out.some(t => t.z > 10) && k.out.some(t => t.z < 10), 'both sides');
});

test('grid: an orchard on its turned grid, rows straight, a few missing', () => {
  const k = kit(), a = 0.4;
  k.grid('olive', { x: 0, z: 0, w: 70, d: 56, angle: a, dx: 7, dz: 8, miss: 0.08, jitter: 0 });
  const full = 10 * 7;
  assert.ok(k.out.length < full && k.out.length > full * 0.8, `${k.out.length} of ${full}`);
  for (const t of k.out) {                     // back into the grid's own frame: on the 7 × 8 marks
    const u = t.x * Math.cos(a) + t.z * Math.sin(a), v = -t.x * Math.sin(a) + t.z * Math.cos(a);
    const du = ((u - 3.5) / 7) % 1, dv = (v / 8) % 1;
    assert.ok(Math.min(Math.abs(du), 1 - Math.abs(du)) < 1e-6 && Math.min(Math.abs(dv), 1 - Math.abs(dv)) < 1e-6, 'on the grid');
  }
});

test('parcels: the land covered by uneven fields, each with its hash', () => {
  const k = kit(), ps = [];
  k.parcels(100, (p) => ps.push(p));
  assert.equal(ps.length, 16);
  for (const p of ps) { assert.ok(p.w < 100 && p.w > 55 && p.d < 100 && p.d > 50); assert.ok(p.hash >= 0 && p.hash < 1); }
  assert.ok(new Set(ps.map(p => p.hash.toFixed(3))).size > 12, 'each its own');
});

test('land helpers: a crest stands up, a gully sits down, rows run along the contour', () => {
  const ridge = (x, z) => 20 - Math.abs(x) * 0.2;              // a ridge along z
  const L = landHelpers(ridge);
  assert.ok(L.relief(0, 0) > 2 && Math.abs(L.relief(40, 0)) < 1e-9);
  const gully = landHelpers((x) => Math.abs(x) * 0.2);
  assert.ok(gully.relief(0, 0) < -2);
  const plane = landHelpers((x) => x * 0.3);                   // falls toward −x: the contour runs along z
  assert.ok(Math.abs(Math.cos(plane.contour(10, 10))) < 1e-6);
  assert.ok(Math.abs(plane.slope(0, 0) - 0.3) < 1e-6);
});

test('recipes: every biome has one, the forest map keeps its own woods, a map can name its own', () => {
  for (const k of ['tuscan', 'liguria', 'coast', 'heath', 'bocage', 'limestone', 'alpine']) assert.ok(RECIPES[k].kinds.length && RECIPES[k].plant, k);
  assert.equal(recipeOf({}, null), RECIPES.tuscan);
  assert.equal(recipeOf({ biome: 'heath' }, 'heath'), RECIPES.heath);
  assert.equal(recipeOf({ forest: { counts: {} } }, null), null);
  assert.equal(recipeOf({ plant: 'liguria' }, null), RECIPES.liguria);
});

test('recipes: tuscan farmland on a gentle hill: olive groves on the grid, avenues on the road, woods only in the gully', () => {
  const height = (x, z) => 30 + x * 0.05 - 8 * Math.exp(-((z - 120) ** 2) / 300);   // a gentle slope, a gully along z = 120
  const k = makeKit({ rng: makeRng(3), HX: 300, HZ: 300 });
  const c = { rng: makeRng(4), height, ...landHelpers(height), map: {}, roads: [{ kind: 'road', width: 5, path: { pts: [[-300, -100], [300, -100]] } }], hedges: [], sea: null, o: {}, HX: 300, HZ: 300,
    at: (x, z) => ({ x, z, y: height(x, z), up: 1, water: null, sea: null }) };
  RECIPES.tuscan.plant(k, c);
  const by = (n) => k.out.filter(t => t.name === n);
  assert.ok(by('olive').length > 300, `olives: ${by('olive').length}`);
  const avenue = by('cypress').filter(t => Math.abs(Math.abs(t.z + 100) - 4.9) < 1);
  assert.ok(avenue.length > 15, `cypresses on the road: ${avenue.length}`);
  const oak = by('beech').filter(t => t.s < 1);
  const inGully = oak.filter(t => Math.abs(t.z - 120) < 30).length;
  assert.ok(inGully > oak.length * 0.6, `oak mostly in the gully: ${inGully} of ${oak.length}`);
});
