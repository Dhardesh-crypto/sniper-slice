// What grows where on a site, and why (src/world/ecotope.js): one house, a canopy, a beat past it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { survey, plants, CELL } from '../src/world/ecotope.js';

// The sun stands to the -z side all day; the house's +z side never sees it.
const suns = [-50, -25, 0, 25, 50].map(a => { const r = a * Math.PI / 180, c = Math.cos(0.6); return [Math.sin(r) * c, Math.sin(0.6), -Math.cos(r) * c]; });
const S = survey({
  box: [-30, -30, 30, 30], suns, stay: 0.6,
  solids: [{ x0: -8, z0: -5, x1: 8, z1: 5, top: 7 }], roofs: [{ x0: 15, z0: -4, x1: 25, z1: 4, top: 4 }],
  lines: [{ pts: [[-28, 20], [28, 20]], w: 0.6 }], doors: [[0, 5]],
});
const at = (f, x, z) => S[f][Math.floor((z + 30) / CELL) * S.nx + Math.floor((x + 30) / CELL)];
const P = plants(S);
const near = (x, z, r, kind) => P.filter(p => Math.hypot(p.x - x, p.z - z) < r && (!kind || p.kind === kind)).length;

test('ecotope: the wall away from the sun is shaded and damp, the sunny one dry', () => {
  assert.ok(at('sun', -5, 6) < 0.2 && at('sun', -5, -6) > 0.9);
  assert.ok(at('damp', -5, 5.6) > 0.5 && at('damp', -5, -5.6) < 0.05);
});
test('ecotope: ferns only in the shade, poppies only in the sun', () => {
  const ferns = P.filter(p => p.kind === 'fern'), poppies = P.filter(p => p.kind === 'poppy');
  assert.ok(ferns.length > 5 && ferns.every(p => at('sun', p.x, p.z) < 0.6), `${ferns.length} ferns`);
  assert.ok(poppies.every(p => at('sun', p.x, p.z) > 0.6));
});
test('ecotope: a way is worn from the door to the beat, and nothing stands on it or in the house', () => {
  const way = S.ways.at(-1).pts;
  assert.deepEqual(way[0], [0, 5]);
  assert.ok(Math.abs(way.at(-1)[1] - 20) < 1.5, 'it reaches the beat');
  assert.ok(at('tread', way[8][0], way[8][1]) > 0.4 || at('tread', way[9][0], way[9][1]) > 0.4);
  assert.ok(P.every(p => !S.solid[Math.floor((p.z + 30) / CELL) * S.nx + Math.floor((p.x + 30) / CELL)]));
  assert.ok(P.every(p => at('tread', p.x, p.z) <= 0.35));
});
test('ecotope: no rain, no growth under a roof', () => assert.equal(near(20, 0, 3.5), 0));
test('ecotope: growth gathers at the foot of a wall', () => {
  const foot = P.filter(p => p.z < -5 && p.z > -6 && Math.abs(p.x) < 8).length / 16, open = P.filter(p => p.z < -14 && p.z > -28 && Math.abs(p.x) < 28).length / (56 * 14);
  assert.ok(foot > open * 1.5, `${foot.toFixed(2)} a square metre at the wall, ${open.toFixed(2)} in the open`);
});
test('ecotope: the same site grows the same every time', () => assert.deepEqual(plants(S), P));
test('ecotope: a wall thinner than a cell still stands, wherever it falls', () => {
  for (let o = 0; o < 0.5; o += 0.07) {
    const T = survey({ box: [0, 0, 10, 10], solids: [{ x0: 0, z0: 5 + o, x1: 10, z1: 5.2 + o, top: 3 }] });
    assert.ok(T.wall[5 * T.nx + 5] < 6 && T.solid.reduce((s, v) => s + v, 0) === 20, `at ${o.toFixed(2)}`);
  }
});
