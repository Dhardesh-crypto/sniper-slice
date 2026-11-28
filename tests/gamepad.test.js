// The pad (src/core/padmap.js, src/core/gamepad.js): a Switch Pro Controller as each browser sends it,
// the layouts, the sticks, and the button names that follow.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAD, N, padFamily, browserOf, faceSwapped, normalize, hat, findHat, stick, curve, lookRate, LOOK, glyphTable, LAYOUTS, rebind, validCustom, layoutOf, REMAPPABLE, JOB_NAMES } from '../src/core/padmap.js';
import { padDefaults, PAD_KEYS } from '../src/core/settings.js';

// The Pro Controller's buttons by where they are (Switch labels): south B, east A, west Y, north X.
const POS = { south: 0, east: 1, west: 2, north: 3 };
const btn = (on) => ({ pressed: !!on, value: on ? 1 : 0 });
const UA = {
  chrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
  safari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15',
  firefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:158.0) Gecko/20100101 Firefox/158.0',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0',
};

// What each browser sends for a Pro Controller with `held` (positions above, or 'up'/'down'/'left'/'right',
// 'zl', 'zr', 'plus') held and the sticks at `axes`.
function proController(browser, held = [], axes = [0, 0, 0, 0]) {
  const h = new Set(held);
  const std = new Array(17).fill(false);
  for (const p of Object.keys(POS)) if (h.has(p)) std[POS[p]] = true;
  if (h.has('zl')) std[PAD.LT] = true;
  if (h.has('zr')) std[PAD.RT] = true;
  if (h.has('plus')) std[PAD.MENU] = true;
  for (const [k, i] of [['l', PAD.LB], ['r', PAD.RB], ['minus', PAD.VIEW], ['ls', PAD.L3], ['rs', PAD.R3]]) if (h.has(k)) std[i] = true;
  for (const d of ['up', 'down', 'left', 'right']) if (h.has(d)) std[PAD[d.toUpperCase()]] = true;
  if (browser === 'chrome') return { id: 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', mapping: 'standard', index: 0, connected: true, buttons: std.map(btn), axes };
  if (browser === 'safari') {
    // macOS names Nintendo buttons by label: index 0 is the one printed A (east), 1 is B (south), 2 X (north), 3 Y (west).
    const lab = [...std];
    [lab[0], lab[1], lab[2], lab[3]] = [std[POS.east], std[POS.south], std[POS.north], std[POS.west]];
    return { id: 'Pro Controller', mapping: 'standard', index: 0, connected: true, buttons: lab.map(btn), axes };
  }
  // Firefox's raw HID report: B A Y X L R ZL ZR − + LS RS Home Capture, the d-pad a hat on axis 9.
  const raw = std.slice(0, 12).concat([false, false]);
  const dirs = { up: 0, right: 2, down: 4, left: 6 };
  const d = ['up', 'down', 'left', 'right'].find(x => h.has(x));
  const hatV = d ? -1 + dirs[d] * 2 / 7 : 1.2857;
  return { id: '57e-2009-Pro Controller', mapping: '', index: 0, connected: true, buttons: raw.map(btn), axes: [...axes, 0, 0, 0, 0, 0, hatV] };
}
const read = (browser, held, axes) => {
  const g = proController(browser, held, axes);
  return normalize(g, { swap: faceSwapped({ family: padFamily(g.id), browser, mapping: g.mapping }) });
};

test('every make of pad is told apart by its id', () => {
  assert.equal(padFamily('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'), 'nintendo');
  assert.equal(padFamily('57e-2009-Pro Controller'), 'nintendo');
  assert.equal(padFamily('Pro Controller'), 'nintendo');
  assert.equal(padFamily('Joy-Con L+R (STANDARD GAMEPAD Vendor: 057e Product: 200e)'), 'nintendo');
  assert.equal(padFamily('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'ps');
  assert.equal(padFamily('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'), 'xbox');
  assert.equal(padFamily(''), 'xbox');
});

test('the browser is read from the user agent (Edge is Chrome, Safari is not)', () => {
  assert.equal(browserOf(UA.chrome), 'chrome');
  assert.equal(browserOf(UA.safari), 'safari');
  assert.equal(browserOf(UA.firefox), 'firefox');
  assert.equal(browserOf(UA.edge), 'chrome');
  assert.equal(browserOf('Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/142.0 Mobile/15E148 Safari/604.1'), 'safari', 'Chrome on iOS is WebKit');
});

test('each face button lands in the same place in Chrome, Safari and Firefox', () => {
  for (const b of ['chrome', 'safari', 'firefox']) {
    for (const [p, i] of Object.entries(POS)) {
      const { buttons } = read(b, [p]);
      assert.equal(buttons[i], true, `${b}: ${p} should be index ${i}`);
      assert.equal(buttons.filter(Boolean).length, 1, `${b}: only ${p}`);
    }
  }
});

test('the triggers, + and the d-pad land in place in all three (Firefox: the hat)', () => {
  for (const b of ['chrome', 'safari', 'firefox']) {
    assert.equal(read(b, ['zl']).buttons[PAD.LT], true, b);
    assert.equal(read(b, ['zr']).buttons[PAD.RT], true, b);
    assert.equal(read(b, ['plus']).buttons[PAD.MENU], true, b);
    for (const d of ['up', 'down', 'left', 'right']) {
      const out = read(b, [d]).buttons;
      assert.equal(out[PAD[d.toUpperCase()]], true, `${b} ${d}`);
      assert.equal(out.filter(Boolean).length, 1, `${b} ${d} alone`);
    }
  }
});

test('the A/B setting: auto swaps only a Nintendo pad in Safari; on / off decide outright', () => {
  assert.equal(faceSwapped({ family: 'nintendo', browser: 'safari', mapping: 'standard' }), true);
  assert.equal(faceSwapped({ family: 'nintendo', browser: 'chrome', mapping: 'standard' }), false);
  assert.equal(faceSwapped({ family: 'nintendo', browser: 'firefox', mapping: '' }), false);
  assert.equal(faceSwapped({ family: 'xbox', browser: 'safari', mapping: 'standard' }), false);
  assert.equal(faceSwapped({ family: 'nintendo', browser: 'chrome', mapping: 'standard', setting: 'on' }), true);
  assert.equal(faceSwapped({ family: 'nintendo', browser: 'safari', mapping: 'standard', setting: 'off' }), false);
  // A Safari that one day sends by position: the setting puts it right.
  const g = proController('chrome', ['east']);
  assert.equal(normalize(g, { swap: false }).buttons[1], true);
  assert.equal(normalize(g, { swap: true }).buttons[0], true);
});

test('the hat: eight ways and the rest value', () => {
  const at = (k) => -1 + k * 2 / 7;
  assert.deepEqual(hat(at(0)), [true, false, false, false]);
  assert.deepEqual(hat(at(1)), [true, false, false, true], 'up-right');
  assert.deepEqual(hat(at(2)), [false, false, false, true]);
  assert.deepEqual(hat(at(4)), [false, true, false, false]);
  assert.deepEqual(hat(at(5)), [false, true, true, false], 'down-left');
  assert.deepEqual(hat(at(6)), [false, false, true, false]);
  assert.deepEqual(hat(at(7)), [true, false, true, false], 'up-left');
  assert.deepEqual(hat(1.2857), [false, false, false, false]);
  assert.deepEqual(hat(3.2857), [false, false, false, false]);
  assert.deepEqual(hat(undefined), [false, false, false, false]);
  // Which axis: the one resting past 1; other spare axes rest at 0, which as a hat would be "down".
  assert.equal(findHat([0, 0, 0, 0, 0, 0, 1.2857]), 6);
  assert.equal(findHat([0, 0, 0, 0, 0, 0]), -1);
  const raw = { id: '57e-2009-Pro Controller', mapping: '', buttons: [], axes: [0, 0, 0, 0, 0, 0, at(0)] };
  assert.equal(normalize(raw, { hatAxis: 6 }).buttons[PAD.UP], true);
  assert.equal(normalize({ ...raw, axes: [0, 0, 0, 0, 0, 0, 0] }, {}).buttons.some(Boolean), false, 'no hat seen: spare axes at 0 are not the d-pad');
});

test('the sticks come through in place in every browser', () => {
  for (const b of ['chrome', 'safari', 'firefox']) assert.deepEqual(read(b, [], [0.1, -0.2, 0.7, 0.3]).axes, [0.1, -0.2, 0.7, 0.3], b);
});

test('stick: a radial dead zone, then no jump at its edge, full short of the rim', () => {
  assert.equal(stick(0.1, 0.1), null);
  assert.equal(stick(0.17, 0), null);
  const edge = stick(0.181, 0);
  assert.ok(edge.x > 0 && edge.x < 0.01, `just past the dead zone reads near 0, not 0.18 (got ${edge.x})`);
  assert.equal(stick(0.96, 0).x, 1);
  assert.equal(stick(1, 0).x, 1);
  const diag = stick(0.7, 0.7);
  assert.ok(Math.abs(Math.hypot(diag.x, diag.y) - 1) < 1e-9, 'a full diagonal is 1 long, not 1.4');
  assert.ok(Math.abs(diag.x - diag.y) < 1e-12, 'the direction is kept');
  const half = stick(0.57, 0);
  assert.ok(Math.abs(half.x - 0.5) < 0.01, `half way out of the dead zone reads a half (got ${half.x})`);
  // Monotonic: pushing further never reads less.
  let last = 0;
  for (let v = 0.18; v <= 1; v += 0.01) { const s = stick(v, 0)?.x ?? 0; assert.ok(s >= last - 1e-12); last = s; }
  assert.equal(stick(NaN, 0), null);
});

test('look: a curve for fine aim, the rate scaled with the zoom and the sensitivity', () => {
  assert.equal(curve(1), 1);
  assert.equal(curve(-1), -1);
  assert.ok(Math.abs(curve(0.5) - 0.287) < 0.001, 'half a push turns at 29%');
  assert.ok(curve(0.2) < 0.06, 'a light push turns slowly');
  const full = lookRate({ x: 1, y: 0 });
  assert.equal(full.yaw, LOOK.turn);
  assert.equal(full.pitch, 0);
  const s = { x: 0.6, y: -0.4 };
  const scoped = lookRate(s, { zoomScale: 0.125 }), open = lookRate(s);
  assert.ok(Math.abs(scoped.yaw / open.yaw - 0.125) < 1e-12, 'the scope at 8x turns an eighth as fast');
  assert.ok(Math.abs(scoped.pitch / open.pitch - 0.125) < 1e-12);
  assert.ok(Math.abs(lookRate(s, { sens: 2 }).yaw / open.yaw - 2) < 1e-12);
  assert.ok(Math.abs(lookRate(s, { invert: true }).pitch + open.pitch) < 1e-12);
  assert.deepEqual(lookRate(null), { yaw: 0, pitch: 0 });
});

test('the names: a Switch pad in the Slackwater layout', () => {
  const t = glyphTable('nintendo', 'slackwater');
  assert.equal(t.C, 'B', 'crouch: the bottom button, Slackwater\'s lie down');
  assert.equal(t.Z, 'B (HOLD)');
  assert.equal(t.F, 'A', 'takedown: the right button, Slackwater\'s knife');
  assert.equal(t.SPACE, 'A');
  assert.equal(t.R, 'Y', 'reload: the left button, as in Slackwater');
  assert.equal(t.E, 'X', 'interact: the top button, Slackwater\'s climb in and out');
  assert.equal(t.RMB, 'ZL'); assert.equal(t.LMB, 'ZR'); assert.equal(t.G, 'R'); assert.equal(t.B, 'L');
  assert.equal(t.ESC, '+'); assert.equal(t.M, '−'); assert.equal(t.SHIFT, 'L-STICK'); assert.equal(t.V, 'R-STICK');
  assert.equal(t.OK, 'B', 'menus confirm with the bottom button, as Slackwater\'s do');
  assert.equal(t.BACK, 'A');
});

test('the names: the classic layout on an Xbox pad is the old table', () => {
  const t = glyphTable('xbox', 'classic');
  const old = { E: 'X', F: 'R3', G: 'RB', K: 'Y (HOLD)', SPACE: 'A', R: 'Y', B: 'LB', M: 'VIEW', V: 'R3', C: 'B', Z: 'B (HOLD)', SHIFT: 'L3', RMB: 'LT', LMB: 'RT', ESC: 'MENU' };
  for (const [k, v] of Object.entries(old)) assert.equal(t[k], v, k);
  assert.equal(glyphTable('ps', 'classic').E, '□');
});

test('every layout gives each face button a job and has every job somewhere', () => {
  for (const [name, L] of Object.entries(LAYOUTS)) {
    for (const i of REMAPPABLE) assert.ok(L[i], `${name}: button ${i}`);
    const jobs = new Set(Object.values(L));
    assert.ok(jobs.has('stance'), `${name}: stance`);
    assert.ok(jobs.has('reload') || jobs.has('melee'), `${name}: reload`);
    assert.ok(jobs.has('interact') || jobs.has('use'), `${name}: interact`);
    assert.ok(jobs.has('act') || (jobs.has('climb') && (jobs.has('takedown') || jobs.has('melee'))), `${name}: climb and takedown`);
    assert.ok(['binoculars', 'binohold'].some(j => jobs.has(j)), `${name}: binoculars`);
    for (const k of ['E', 'F', 'SPACE', 'R', 'K', 'C', 'Z']) assert.ok(glyphTable('nintendo', name)[k], `${name}: {${k}} named`);
  }
});

// The whole pad layer with a stand-in navigator, as the game drives it.
async function rig(browser, settings = {}) {
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent: UA[browser], getGamepads: () => [state.pad] }, configurable: true, writable: true });
  const { Gamepad } = await import('../src/core/gamepad.js');
  const state = { pad: proController(browser, []) };
  const inp = { padHeld: new Set(), pressed: new Set(), locked: true, settings, device: 'kb', setDevice(d) { this.device = d; }, unlock() { this.locked = false; }, onDevice: null };
  const g = new Gamepad(inp);
  const frame = (held = [], axes, aiming = false, dt = 1 / 60, ctx = {}) => { state.pad = proController(browser, held, axes); inp.pressed.clear(); g.poll(dt, { aiming, ...ctx }); return { pressed: new Set(inp.pressed), held: new Set(inp.padHeld) }; };
  return { g, inp, frame };
}
const tap = (f, held) => { f([]); const a = f(held); const b = f([]); return new Set([...a.pressed, ...b.pressed]); };

test('the Slackwater layout plays the same in Chrome, Safari and Firefox', async () => {
  for (const b of ['chrome', 'safari', 'firefox']) {
    const { frame, g } = await rig(b, { padLayout: 'slackwater' });
    frame([]);
    assert.equal(g.kind, 'nintendo', b);
    assert.ok(tap(frame, ['west']).has('KeyR'), `${b}: Y reloads`);
    assert.ok(tap(frame, ['south']).has('KeyC'), `${b}: B crouches`);
    const act = tap(frame, ['east']);
    assert.ok(act.has('KeyF') && act.has('Space'), `${b}: A takes down and climbs`);
    assert.ok(tap(frame, ['north']).has('KeyE'), `${b}: X interacts`);
    assert.ok(frame(['zr']).held.has('Mouse0'), `${b}: ZR fires`);
    assert.ok(frame(['zl']).held.has('Mouse2'), `${b}: ZL aims`);
    frame([]);
  }
});

test('held buttons: a long B is prone, not crouch; a long Y detonates, not reloads', async () => {
  const { frame } = await rig('chrome', { padLayout: 'slackwater' });
  frame([]);
  const seen = new Set();
  for (let i = 0; i < 30; i++) for (const c of frame(['south']).pressed) seen.add(c);
  for (const c of frame([]).pressed) seen.add(c);
  assert.ok(seen.has('KeyZ') && !seen.has('KeyC'), [...seen].join());
  seen.clear();
  for (let i = 0; i < 30; i++) for (const c of frame(['west']).pressed) seen.add(c);
  for (const c of frame([]).pressed) seen.add(c);
  assert.ok(seen.has('KeyK') && !seen.has('KeyR'), [...seen].join());
});

test('scoped: A does not fire (no Space), the right stick zooms, the d-pad zeroes', async () => {
  const { frame } = await rig('chrome', { padLayout: 'slackwater' });
  frame([], undefined, true);
  const a = frame(['east'], undefined, true);
  assert.ok(!a.pressed.has('Space') && !a.held.has('Space'), 'Space would fire while scoped');
  frame([], undefined, true);
  assert.ok(frame(['up'], undefined, true).pressed.has('PageUp'));
});

test('a button down when the pad is first seen is not believed until it is let go', async () => {
  const { frame } = await rig('firefox');
  for (let i = 0; i < 10; i++) { const f = frame(['zr', 'plus']); assert.ok(!f.held.has('Mouse0'), 'a phantom ZR must not fire'); }
  frame([]);
  assert.ok(frame(['zr']).held.has('Mouse0'), 'once let go, it works');
});

test('the classic layout is still there', async () => {
  const { frame } = await rig('chrome', { padLayout: 'classic' });
  frame([]);
  assert.ok(tap(frame, ['north']).has('KeyR'), 'top reloads');
  assert.ok(tap(frame, ['east']).has('KeyC'), 'right crouches');
  assert.ok(tap(frame, ['south']).has('Space'));
  assert.ok(tap(frame, ['west']).has('KeyE'));
});

test('+ pauses; the sticks move and look past the dead zone only', async () => {
  const { frame, inp } = await rig('safari');
  frame([]);
  frame(['plus']);
  assert.equal(inp.locked, false);
  inp.locked = true;
  frame([], [0.1, 0.1, 0.05, 0]);
  assert.equal(inp.padMove, null); assert.equal(inp.padLook, null);
  frame([], [0, -1, 0.8, 0]);
  assert.ok(inp.padMove.y < -0.99 && Math.abs(inp.padLook.x - 0.79) < 0.01);
});

test('N covers Home', () => assert.ok(PAD.HOME < N));

test('remap: giving a button a job swaps it with the button that had it; every job stays once', () => {
  const L = rebind(LAYOUTS.slackwater, PAD.A, 'reload');
  assert.equal(L[PAD.A], 'reload');
  assert.equal(L[PAD.X], 'stance', 'the left button takes the bottom one\'s old job');
  assert.equal(L[PAD.B], 'act'); assert.equal(L[PAD.Y], 'interact');
  assert.deepEqual(Object.values(L).sort(), Object.values(LAYOUTS.slackwater).sort());
  assert.ok(validCustom(L));
  assert.deepEqual(rebind(L, PAD.A, 'reload'), L, 'the job it already has: nothing moves');
  assert.deepEqual(rebind(LAYOUTS.slackwater, PAD.A, 'climb'), rebind(LAYOUTS.slackwater, PAD.A, 'stance'), 'a job the layout lacks changes nothing');
  assert.equal(rebind(LAYOUTS.slackwater, PAD.R3, 'interact')[PAD.Y], 'shoulder', 'the stick click can take a face job');
  assert.equal(LAYOUTS.slackwater[PAD.A], 'stance', 'the built-in layout is not changed');
});

test('remap: a broken or foreign saved layout falls back to the default', () => {
  assert.equal(validCustom(null), false);
  assert.equal(validCustom({ 0: 'stance', 1: 'stance', 2: 'reload', 3: 'interact', 11: 'shoulder', 4: 'binohold' }), false, 'a job twice');
  assert.equal(validCustom({ 0: 'stance', 1: 'act', 2: 'reload', 3: 'interact', 11: 'fly', 4: 'binohold' }), false);
  assert.equal(validCustom({ 0: 'stance', 1: 'act', 2: 'reload', 3: 'interact', 11: 'shoulder' }), false, 'a save from before LB was remappable');
  assert.ok(validCustom({ 0: 'stance', 1: 'act', 2: 'reload', 3: 'interact', 11: 'shoulder', 4: 'binohold' }));
  assert.equal(validCustom({ 0: 'stance', 1: 'act', 2: 'reload', 3: 'interact', 11: 'takedown', 4: 'binohold' }), false, 'jobs from two layouts mixed');
  assert.equal(layoutOf('custom', null), LAYOUTS.se5, 'the default');
  const mine = rebind(LAYOUTS.classic, PAD.B, 'reload');
  assert.equal(layoutOf('custom', mine), mine);
  assert.equal(layoutOf('classic', mine), LAYOUTS.classic, 'only "custom" uses it');
  assert.equal(glyphTable('nintendo', 'custom', rebind(LAYOUTS.slackwater, PAD.A, 'reload')).R, 'B', 'the names follow the remap');
  for (const i of REMAPPABLE) assert.ok(JOB_NAMES[LAYOUTS.classic[i]] && JOB_NAMES[LAYOUTS.slackwater[i]]);
});

test('the response curve setting: 1 is straight, more is finer near the centre, full is full', () => {
  const s = { x: 0.5, y: 0 };
  assert.ok(Math.abs(lookRate(s, { expo: 1 }).yaw - 0.5 * LOOK.turn) < 1e-12);
  assert.ok(lookRate(s, { expo: 3 }).yaw < lookRate(s, { expo: 1.8 }).yaw);
  assert.equal(lookRate({ x: 1, y: 0 }, { expo: 3 }).yaw, LOOK.turn);
});

test('the controller settings: every one has a default, the reset gives them back', () => {
  const d = padDefaults();
  for (const k of PAD_KEYS) assert.ok(k in d, k);
  assert.equal(d.padLayout, 'se5'); assert.equal(d.padDeadL, 0.18); assert.equal(d.padCurve, 1.8); assert.equal(d.padScopeSens, 1); assert.equal(d.padCustom, null);
});

test('the dead zone and the remap from the settings reach the pad', async () => {
  const st = { padDeadL: 0.3, padDeadR: 0.05 };
  const { frame, inp } = await rig('chrome', st);
  frame([]);
  frame([], [0.25, 0, 0.1, 0]);
  assert.equal(inp.padMove, null, 'left at 0.25 is inside a 0.3 dead zone');
  assert.ok(inp.padLook && inp.padLook.x > 0, 'right at 0.1 is past a 0.05 one');
  st.padLayout = 'custom'; st.padCustom = rebind(LAYOUTS.slackwater, PAD.A, 'reload');
  frame([]);
  assert.ok(tap(frame, ['south']).has('KeyR'), 'remapped: the bottom button reloads');
  assert.ok(tap(frame, ['west']).has('KeyC'), 'and the left one crouches');
});

test('the names: a Switch pad in the Sniper Elite 5 layout (the default)', () => {
  const t = glyphTable('nintendo');
  assert.equal(t.SPACE, 'B', 'vault and climb: the bottom button (Xbox A)');
  assert.equal(t.C, 'A', 'crouch: the right button (Xbox B)'); assert.equal(t.Z, 'A (HOLD)');
  assert.equal(t.R, 'Y', 'reload: the left button (Xbox X)'); assert.equal(t.F, 'Y', 'the non-lethal takedown with it');
  assert.equal(t.E, 'X', 'interact: the top button (Xbox Y)');
  assert.equal(t.B, 'R-STICK', 'binoculars on the right stick\'s click');
  assert.equal(t.Q, 'L (HOLD)', 'the item wheel on L held');
  assert.equal(t.G, 'R'); assert.equal(t.RMB, 'ZL'); assert.equal(t.LMB, 'ZR'); assert.equal(t.SHIFT, 'L-STICK');
  assert.equal(t.ZERO, 'd-pad ← / →', 'zero: left and right while scoped'); assert.equal(t.V, 'd-pad ↑ / ↓'); assert.equal(t.OBJ, 'Y', 'objectives in the map: the left button (Xbox X)');
  assert.equal(t.BINO, 'Click R-STICK', 'the training says click, not hold'); assert.equal(glyphTable('nintendo', 'slackwater').BINO, 'Hold L');
  const x = glyphTable('xbox');
  assert.deepEqual([x.SPACE, x.C, x.R, x.E, x.B, x.Q], ['A', 'B', 'X', 'Y', 'R3', 'LB (HOLD)']);
});

test('Sniper Elite 5: the face buttons, the same in all three browsers', async () => {
  for (const b of ['chrome', 'safari', 'firefox']) {
    const { frame } = await rig(b);
    frame([]);
    assert.ok(tap(frame, ['south']).has('Space'), `${b}: bottom climbs`);
    assert.ok(tap(frame, ['east']).has('KeyC'), `${b}: right crouches`);
    const x = tap(frame, ['west']);
    assert.ok(x.has('KeyR') && !x.has('KeyF'), `${b}: left reloads`);
    assert.ok(tap(frame, ['north']).has('KeyE'), `${b}: top interacts`);
  }
});

test('Sniper Elite 5: the left button takes a guard down while one is offered, else reloads', async () => {
  const { frame } = await rig('chrome');
  const melee = { melee: true };
  frame([], undefined, false, 1 / 60, melee);
  const a = frame(['west'], undefined, false, 1 / 60, melee), b = frame([], undefined, false, 1 / 60, melee);
  assert.ok(a.pressed.has('KeyF'), 'pressed: the takedown, at once');
  assert.ok(!a.pressed.has('KeyR') && !b.pressed.has('KeyR'), 'and not a reload as well');
});

test('Sniper Elite 5: the top button held with nothing to use swaps the shoulder; with something, it is E', async () => {
  const run = async (ctx) => {
    const { frame } = await rig('chrome');
    frame([], undefined, false, 1 / 60, ctx);
    const seen = new Set(), held = new Set();
    for (let i = 0; i < 40; i++) { const f = frame(['north'], undefined, false, 1 / 60, ctx); f.pressed.forEach(c => seen.add(c)); f.held.forEach(c => held.add(c)); }
    frame([], undefined, false, 1 / 60, ctx);
    return { seen, held };
  };
  const free = await run({}), busy = await run({ use: true });
  assert.ok(free.seen.has('PadShoulder'));
  assert.ok(!busy.seen.has('PadShoulder') && busy.held.has('KeyE'), 'searching a body is held too: no swap then');
});

test('Sniper Elite 5: binoculars clicked on and off on the right stick; aiming puts them down', async () => {
  const { frame } = await rig('chrome');
  frame([]);
  frame(['rs']); frame([]);
  assert.ok(frame([]).held.has('KeyB'), 'up, and stay up');
  frame(['rs']); frame([]);
  assert.ok(!frame([]).held.has('KeyB'), 'a second click: down');
  frame(['rs']); frame([]);
  frame(['zl']); frame([]);
  assert.ok(!frame([]).held.has('KeyB'), 'ZL put them down');
});

test('Sniper Elite 5: L held is the item wheel', async () => {
  const { frame } = await rig('chrome');
  frame([]);
  assert.ok(frame(['l']).held.has('KeyQ'));
});

test('Sniper Elite 5 d-pad: each way a weapon, never a reload; held ↑ the next round; scoped, zoom and zero', async () => {
  const { frame } = await rig('chrome');
  const tapWith = (k, ctx, aiming = false) => { frame([], undefined, aiming, 1 / 60, ctx); const a = frame([k], undefined, aiming, 1 / 60, ctx); const b = frame([], undefined, aiming, 1 / 60, ctx); return new Set([...a.pressed, ...b.pressed]); };
  assert.ok(tapWith('up', { weapon: 'pistol' }).has('Digit1'), '↑ the rifle');
  const again = tapWith('up', { weapon: 'rifle' });
  assert.ok(!again.has('KeyX') && !again.has('KeyR') && !again.has('Digit1'), '↑ with the rifle in hand: nothing (it read as a reload)');
  frame([]); const held = new Set(); for (let i = 0; i < 30; i++) frame(['up'], undefined, false, 1 / 60, { weapon: 'rifle' }).pressed.forEach(c => held.add(c)); frame([]);
  assert.ok(held.has('KeyX') && !held.has('Digit1'), '↑ held: the next round');
  assert.ok(tapWith('left', { weapon: 'rifle' }).has('Digit2'), '← the pistol');
  assert.ok(tapWith('right', { weapon: 'rifle', heavy: true }).has('Digit3'), '→ the heavy weapon');
  assert.equal(tapWith('right', { weapon: 'rifle', heavy: false }).size, 0, '→ without a heavy weapon: nothing');
  assert.equal(tapWith('left', { weapon: 'pistol' }).size, 0, '← with the pistol in hand: nothing');
  assert.ok(tapWith('down', {}).has('KeyH'), '↓ heals');
  assert.ok(tapWith('up', {}, true).has('Equal'), 'scoped ↑: zoom in');
  assert.ok(tapWith('down', {}, true).has('Minus'), 'scoped ↓: zoom out');
  assert.ok(tapWith('right', {}, true).has('PageUp'), 'scoped →: zero up');
  assert.ok(tapWith('left', {}, true).has('PageDown'), 'scoped ←: zero down');
  const z = tapWith('left', { weapon: 'rifle' }, true);
  assert.ok(!z.has('Digit2') && !z.has('PadWheel'), 'scoped ← is only the zero');
  // Held ← opens the weapon wheel (unscoped); a ← that was zeroing doesn't when the scope comes down.
  frame([]);
  let wheel = false;
  for (let i = 0; i < 30; i++) if (frame(['left']).held.has('PadWheel')) wheel = true;
  frame([]);
  assert.ok(wheel, '← held: the weapon wheel');
  frame([], undefined, true); frame(['left'], undefined, true);
  let after = false;
  for (let i = 0; i < 30; i++) { const f = frame(['left'], undefined, false); if (f.held.has('PadWheel') || f.pressed.has('Digit2')) after = true; }
  frame([]);
  assert.ok(!after, 'the zeroing press is not also the wheel or the pistol');
});

test('Sniper Elite 5: R scoped holds the breath, and stays breath even if ZL is let go mid-hold', async () => {
  const { frame } = await rig('chrome');
  frame([], undefined, true);
  assert.ok(frame(['r'], undefined, true).held.has('ShiftLeft'), 'scoped R: breath');
  assert.ok(!frame(['r'], undefined, true).held.has('KeyG'), 'not the item');
  const after = frame(['r'], undefined, false);
  assert.ok(after.held.has('ShiftLeft') && !after.held.has('KeyG'), 'ZL let go, R still down: still breath, no throw');
  frame([]);
  assert.ok(frame(['r']).held.has('KeyG'), 'unscoped R: the item, as ever');
});

test('Sniper Elite 5: through the binoculars the d-pad zooms instead of changing weapon', async () => {
  const { frame } = await rig('chrome');
  frame([]); frame(['rs']); frame([]);
  frame([], undefined, false, 1 / 60, { weapon: 'pistol' });
  const a = frame(['up'], undefined, false, 1 / 60, { weapon: 'pistol' }), b = frame([], undefined, false, 1 / 60, { weapon: 'pistol' });
  const got = new Set([...a.pressed, ...b.pressed]);
  assert.ok(got.has('Equal') && !got.has('Digit1'), [...got].join());
});
