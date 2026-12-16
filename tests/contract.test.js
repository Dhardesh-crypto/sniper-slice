// The daily contract (core/contract.js): the same for everyone, whatever the link says.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
const { contractFor, readLink, linkTo, scoreContract, dayOf, dayBefore, kitText, BONUS } = await import('../src/core/contract.js');
const { Profile, setTerms } = await import('../src/core/profile.js');
const { perk } = await import('../src/core/perks.js');
const { level, equalTerms, DIFFICULTY } = await import('../src/core/difficulty.js');
const { CAMPAIGN } = await import('../src/missions/campaign.js');
const { CATALOG, buildWeapon } = await import('../src/weapons/defs.js');

const days = Array.from({ length: 900 }, (_, i) => dayOf(Date.parse('2026-12-01T00:00:00Z') + i * 864e5));

test('a date always gives the same contract, and days differ', () => {
  assert.deepEqual(contractFor('2026-12-16'), contractFor('2026-12-16'));
  assert.equal(new Set(days.map(d => contractFor(d).seed)).size, days.length);
});

test('no mission two days running, and all of them come round', () => {
  const ids = days.map(d => contractFor(d).mission);
  ids.forEach((id, i) => assert.notEqual(id, ids[i - 1], days[i]));
  for (const m of CAMPAIGN) assert.ok(ids.filter(x => x === m.id).length >= 95, m.id);
});

test('the kit exists, and the bonus can be asked of it', () => {
  for (const c of days.map(contractFor)) {
    assert.equal(CATALOG[c.kit.rifle].slot, 'rifle'); assert.equal(CATALOG[c.kit.pistol].slot, 'pistol');
    buildWeapon(c.kit.rifle, c.kit.fit[c.kit.rifle]);
    assert.ok(!kitText(c.kit).includes('undefined'));
    const b = BONUS[c.bonus];
    assert.ok(!b.not?.includes(c.mission)); assert.ok(!b.rifles || b.rifles.includes(c.kit.rifle));
  }
  for (const k of Object.keys(BONUS)) assert.ok(days.some(d => contractFor(d).bonus === k), k);
});

test('a link reads back; a bad one is ignored', () => {
  const today = '2026-12-16', read = (s) => readLink(s, today);
  assert.deepEqual(read(new URL(linkTo('https://x.test/', today, 9450)).search), { day: today, beat: 9450 });
  assert.deepEqual(read('?contract=2026-12-10'), { day: '2026-12-10', beat: null });
  for (const bad of ['', '?beat=5', '?contract=', '?contract=2026-12-17', '?contract=2026-02-31', '?contract=1999-01-01', '?contract=<b>']) assert.equal(read(bad), null, bad);
  for (const beat of ['-5', '1e9', '<img>', '0', '123456', '9.5']) assert.equal(read(`?contract=${today}&beat=${encodeURIComponent(beat)}`).beat, null, beat);
});

const clean = { stats: { spotted: 0, bodiesFound: 0, longest: 0, headshots: 0, kills: 1 }, rating: 'GHOST', alarms: 0, time: 600, bonus: 'ghost' };
test('the score: what it takes off, what it adds, and never below zero', () => {
  assert.equal(scoreContract(clean).total, 11500);
  assert.equal(scoreContract({ ...clean, bonus: 'heads' }).total, 10000);
  assert.equal(scoreContract({ ...clean, optional: 2, side: 1 }).total, 11500 + 800 + 750);
  assert.equal(scoreContract({ ...clean, time: 15 * 60 + 100 }).total, 11500 - 200);
  assert.equal(scoreContract({ ...clean, stats: { ...clean.stats, reloads: 2 } }).total, 11500 - 1000);
  const awful = scoreContract({ stats: { spotted: 99, bodiesFound: 99, longest: 0, headshots: 0, kills: 99, reloads: 99 }, rating: 'LOUD', alarms: 99, time: 1e5, bonus: 'ghost' });
  assert.equal(awful.total, 0);
  for (const s of [scoreContract(clean), awful]) assert.equal(s.total, s.rows.reduce((t, r) => t + r[1], 0));
});

test('days in a row: once a day, broken by a gap, only on the day itself', () => {
  store.clear();
  const p = new Profile();
  assert.deepEqual(p.addContract('2026-12-15', 9000, true), { was: null, best: 9000, run: 1 });
  assert.deepEqual(p.addContract('2026-12-16', 8000, true), { was: null, best: 8000, run: 2 });
  assert.deepEqual(p.addContract('2026-12-16', 7000, true), { was: 8000, best: 8000, run: 2 });
  p.addContract('2026-12-14', 9999, false);
  assert.equal(p.contractRun('2026-12-16'), 2); assert.equal(p.contractRun('2026-12-17'), 2); assert.equal(p.contractRun('2026-12-18'), 0);
  assert.equal(p.addContract('2026-12-19', 1, true).run, 1);
  assert.equal(dayBefore('2027-01-01'), '2026-12-31');
});

test('equal terms: the day\'s kit, no perks, normal difficulty; your own are untouched', () => {
  store.clear();
  const mine = new Profile(); mine.addPerk('softStep'); mine.setWeapon('rifle', 'enfield');
  const c = contractFor('2026-12-16');
  setTerms({ loadout: structuredClone(c.kit) }); equalTerms(true);
  const p = new Profile();
  assert.deepEqual(p.loadout, c.kit); assert.equal(perk('softStep'), false);
  p.addWeapon('piat'); p.setWeapon('heavy', 'piat'); assert.equal(p.loadout.heavy, 'piat');
  p.addPerk('keenEye'); assert.equal(perk('keenEye'), false, 'kept for later, not used now');
  assert.equal(level({ guards: 'easy' }, 'guards'), DIFFICULTY.guards.normal);
  setTerms(null); equalTerms(false);
  const after = new Profile();
  assert.equal(after.loadout.rifle, 'enfield'); assert.equal(after.loadout.heavy, null);
  assert.ok(after.ownsWeapon('piat')); assert.ok(perk('softStep') && perk('keenEye'));
  assert.equal(level({ guards: 'easy' }, 'guards'), DIFFICULTY.guards.easy);
});
