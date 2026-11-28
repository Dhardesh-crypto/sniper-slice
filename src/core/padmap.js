// What a pad sends, made into one layout the game reads (core/gamepad.js), and what its buttons are
// called. No DOM here, so tests/gamepad.test.js can try every browser's way of sending a pad.
//
// The layout the game reads is the W3C "standard" one, by POSITION: 0 the bottom face button, 1 the
// right, 2 the left, 3 the top (Xbox A B X Y, PlayStation ✕ ○ □ △, Switch B A Y X). Slackwater (Godot)
// works by position too, so a hand that knows it there finds the same button here.
// A Switch Pro Controller arrives three ways:
//   Chrome     "standard", by position. Nothing to do.
//   Safari     "standard", but macOS's GameController names Nintendo buttons by LABEL: index 0 is the
//              button printed A (on the right). So A/B and X/Y come swapped, and are swapped back.
//   Firefox    "standard" in recent versions; older ones send the raw HID report: B A Y X L R ZL ZR
//              − + LS RS Home Capture (the face buttons already by position), the d-pad as one hat
//              axis. Firefox has also been seen calling an untouched Pro Controller pressed: buttons
//              held when a pad is first seen are ignored until let go (gamepad.js).
// Which browser sends which is from reports, not a shelf of controllers: the "Switch pad A/B" setting
// overrides the guess (auto / as sent / swapped).
export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15, HOME: 16 };
export const N = 17;

export function padFamily(id = '') {
  if (/057e|nintendo|pro controller|joy-?con|switch/i.test(id)) return 'nintendo';
  if (/054c|playstation|dualshock|dualsense|^wireless controller/i.test(id)) return 'ps';
  return 'xbox';
}

// Which engine reads the pad (the user agent; Chrome on iOS is Safari's WebKit underneath).
export function browserOf(ua = '') {
  if (/firefox|fxios/i.test(ua)) return 'firefox';
  if (/chrome|chromium|crios|edg\//i.test(ua) && !/iphone|ipad/i.test(ua)) return 'chrome';
  if (/safari|applewebkit/i.test(ua)) return 'safari';
  return 'chrome';
}

// Do this pad's face buttons arrive by label (and so need swapping back to positions)?
// setting: 'auto' | 'off' (as sent) | 'on' (swapped).
export function faceSwapped({ family, browser, mapping, setting = 'auto' }) {
  if (setting === 'on') return true;
  if (setting === 'off') return false;
  return family === 'nintendo' && browser === 'safari' && mapping === 'standard';
}

// A hat switch read as one axis (Firefox, Chrome on an unmapped pad): -1 is up, then clockwise in
// steps of 2/7; anything past 1 is "nothing pressed". → [up, down, left, right]
export function hat(v) {
  if (typeof v !== 'number' || v < -1.05 || v > 1.05) return [false, false, false, false];
  const d = Math.round((v + 1) * 3.5) % 8;   // 0 up, 1 up-right, 2 right … 7 up-left
  return [d === 7 || d <= 1, d >= 3 && d <= 5, d >= 5 && d <= 7, d >= 1 && d <= 3];
}

const pressedOf = (b, trigger) => !!b && (typeof b === 'object' ? (b.pressed || b.value > (trigger ? 0.35 : 0.5)) : b > 0.5);

// Which axis is the hat: the one past the sticks that reads past 1, its rest value (another axis at
// rest reads 0, which as a hat would be "down"). -1: none seen yet.
export function findHat(axes = []) {
  for (let i = 4; i < axes.length; i++) if (axes[i] > 1.05) return i;
  return -1;
}

// One gamepad (as navigator.getGamepads gives it) → { buttons: bool[N] by position, axes: [lx, ly, rx, ry] }.
// hatAxis: the raw report's hat (findHat; by default Firefox's axis 9).
export function normalize(gp, { family = padFamily(gp.id), swap = false, hatAxis } = {}) {
  const raw = gp.buttons ?? [], ax = gp.axes ?? [];
  const out = new Array(N).fill(false);
  const read = (i) => pressedOf(raw[i], i === PAD.LT || i === PAD.RT);
  if (gp.mapping === 'standard' || family !== 'nintendo') {
    for (let i = 0; i < N; i++) out[i] = read(i);
  } else {
    // The raw Pro Controller report: the first twelve are the standard's own places; Home, the d-pad.
    for (let i = 0; i < 12; i++) out[i] = read(i);
    out[PAD.HOME] = read(12);
    // The d-pad: buttons of its own past Capture where a driver gives them, else the hat axis.
    let dp = [read(14), read(15), read(16), read(17)];
    const h = hatAxis ?? (ax.length > 9 ? 9 : -1);
    if (!dp.some(Boolean) && h >= 0) dp = hat(ax[h]);
    [out[PAD.UP], out[PAD.DOWN], out[PAD.LEFT], out[PAD.RIGHT]] = dp;
  }
  if (swap) { [out[0], out[1]] = [out[1], out[0]]; [out[2], out[3]] = [out[3], out[2]]; }
  return { buttons: out, axes: [ax[0] ?? 0, ax[1] ?? 0, ax[2] ?? 0, ax[3] ?? 0] };
}

// A stick through a radial dead zone, rescaled so its edge reads 0, not the dead zone (no jump),
// and full a little short of the rim (worn sticks never quite reach 1). null inside the dead zone.
export const DEAD = 0.18, DEAD_RAW = 0.24;   // (a raw report's sticks are less centred)
export function stick(x = 0, y = 0, dead = DEAD, outer = 0.96) {
  const m = Math.hypot(x, y);
  if (!(m >= dead)) return null;
  const k = Math.min(1, (m - dead) / (outer - dead)) / m;
  return { x: x * k, y: y * k };
}

// The right stick as look: a curve so a small push aims finely (half a push turns at 29%), the rate
// scaled with the scope's zoom as the mouse is (zoomScale: tan(fov/2) / tan(normal fov/2)).
export const LOOK = { turn: 3.4, pitch: 2.2, expo: 1.8 };   // rad/s at full stick, sensitivity 1, unzoomed
export const curve = (v, e = LOOK.expo) => Math.sign(v) * Math.pow(Math.abs(v), e);
// expo: the curve (settings.padCurve: 1 straight, higher finer near the centre).
export function lookRate(s, { sens = 1, zoomScale = 1, invert = false, expo = LOOK.expo } = {}) {
  if (!s) return { yaw: 0, pitch: 0 };
  return { yaw: curve(s.x, expo) * LOOK.turn * sens * zoomScale, pitch: curve(s.y, expo) * LOOK.pitch * sens * zoomScale * (invert ? -1 : 1) };
}

// What each face button, the right stick's click and LB do (gamepad.js turns a job into keys):
//   stance     tap: crouch (C) · hold: prone (Z)
//   climb      vault, climb, a ladder, skip, handbrake (Space)
//   reload     tap: reload (R) · hold: detonate (K)
//   melee      as reload, but while a takedown or a body is on offer (its prompt is up): that (F)
//   interact   E, pressed and held
//   use        as interact; held with nothing to use (no {E} prompt up): the other shoulder
//   act        takedown, drag or drop a body (F) and climb (Space): one button, each system takes it
//              only when it has something to do (Slackwater's knife)
//   shoulder   the other shoulder · scoped: 4× / 8× (V)
//   takedown   F · scoped: V
//   binoculars a click raises them, another (or aiming, or sprinting) puts them down (B) · scoped: V
//   binohold   binoculars while held (B)
//   radial     the item wheel while held (Q)
// With the radial on LB the d-pad is Sniper Elite 5's: ↑ rifle, ← pistol, → the heavy weapon, held ↑ the
// next round, ↓ heal / hold uniform; scoped ↑ / ↓ zoom, ← / → zero. Otherwise it is the first
// pad layout's: ↑ the item wheel, ← rifle ↔ pistol, → next round, ↓ heal; scoped ↑ / ↓ zero.
export const LAYOUTS = {
  // Sniper Elite 5's "Classic" (the default): A climb, B crouch, X reload / non-lethal takedown, Y interact /
  // hold: shoulder, LB the radial, R3 binoculars, RB the item, L3 sprint and the held breath.
  se5: { [PAD.A]: 'climb', [PAD.B]: 'stance', [PAD.X]: 'melee', [PAD.Y]: 'use', [PAD.R3]: 'binoculars', [PAD.LB]: 'radial' },
  // Slackwater's (coop-shooter device_input.gd): bottom lie down, right knife, left reload, top climb in and out.
  slackwater: { [PAD.A]: 'stance', [PAD.B]: 'act', [PAD.X]: 'reload', [PAD.Y]: 'interact', [PAD.R3]: 'shoulder', [PAD.LB]: 'binohold' },
  classic: { [PAD.A]: 'climb', [PAD.B]: 'stance', [PAD.X]: 'interact', [PAD.Y]: 'reload', [PAD.R3]: 'takedown', [PAD.LB]: 'binohold' },
};
export const DEFAULT_LAYOUT = 'se5';

// The player's own layout ('custom', settings.padCustom): any of the ones above with jobs moved about.
export const REMAPPABLE = [PAD.A, PAD.B, PAD.X, PAD.Y, PAD.R3, PAD.LB];
export const JOB_NAMES = {
  stance: 'Crouch · hold: prone', climb: 'Vault, climb, skip', reload: 'Reload · hold: detonate',
  melee: 'Reload · takedown when offered', interact: 'Interact', use: 'Interact · hold: other shoulder',
  act: 'Takedown, vault, climb, skip', shoulder: 'Other shoulder (scoped: zoom)', takedown: 'Takedown (scoped: zoom)',
  binoculars: 'Binoculars on / off', binohold: 'Binoculars (hold)', radial: 'Item wheel (hold)',
};
const jobsOf = (L) => REMAPPABLE.map(i => L[i]).sort().join();
// A custom layout counts only if it holds the same jobs as one of the given ones, each once (an old
// save, a hand-edited one or a broken one falls back to the default).
export function validCustom(c) {
  if (!c || typeof c !== 'object') return false;
  if (!REMAPPABLE.every(i => typeof c[i] === 'string' && JOB_NAMES[c[i]])) return false;
  return Object.values(LAYOUTS).some(L => jobsOf(L) === jobsOf(c));
}
export const layoutOf = (name, custom) => (name === 'custom' && validCustom(custom) ? custom : LAYOUTS[name]) ?? LAYOUTS[DEFAULT_LAYOUT];
export const se5Dpad = (L) => Object.values(L).includes('radial');

// Give a button a job: the button that had it takes this one's old job (as Slackwater's rebind does),
// so every job stays on exactly one button. Returns a new layout.
export function rebind(layout, button, job) {
  const out = {};
  for (const i of REMAPPABLE) out[i] = layout[i];
  if (!REMAPPABLE.includes(+button)) return out;
  const had = REMAPPABLE.find(i => out[i] === job);
  if (had === undefined) return out;   // (a job this layout doesn't have)
  out[had] = out[button];
  out[button] = job;
  return out;
}

// Each button's name on each pad, by position.
export const NAMES = {
  xbox: { [PAD.A]: 'A', [PAD.B]: 'B', [PAD.X]: 'X', [PAD.Y]: 'Y', [PAD.LB]: 'LB', [PAD.RB]: 'RB', [PAD.LT]: 'LT', [PAD.RT]: 'RT', [PAD.VIEW]: 'VIEW', [PAD.MENU]: 'MENU', [PAD.L3]: 'L3', [PAD.R3]: 'R3' },
  ps: { [PAD.A]: '✕', [PAD.B]: '○', [PAD.X]: '□', [PAD.Y]: '△', [PAD.LB]: 'L1', [PAD.RB]: 'R1', [PAD.LT]: 'L2', [PAD.RT]: 'R2', [PAD.VIEW]: 'CREATE', [PAD.MENU]: 'OPTIONS', [PAD.L3]: 'L3', [PAD.R3]: 'R3' },
  nintendo: { [PAD.A]: 'B', [PAD.B]: 'A', [PAD.X]: 'Y', [PAD.Y]: 'X', [PAD.LB]: 'L', [PAD.RB]: 'R', [PAD.LT]: 'ZL', [PAD.RT]: 'ZR', [PAD.VIEW]: '−', [PAD.MENU]: '+', [PAD.L3]: 'L-STICK', [PAD.R3]: 'R-STICK' },
};

// The {TOKEN} names (ui/glyphs.js) for a pad and a layout: each key named by the button that gives it.
// OK / BACK / CLEAR are the menus' own (ui/padnav.js), the same in every layout.
export function glyphTable(family = 'xbox', layout = DEFAULT_LAYOUT, custom) {
  const n = NAMES[family] ?? NAMES.xbox, L = layoutOf(layout, custom);
  const at = (...jobs) => { for (const j of jobs) { const k = Object.keys(L).find(k => L[k] === j); if (k !== undefined) return n[k]; } };
  const hold = (s) => `${s} (HOLD)`, se5 = se5Dpad(L), act = at('act', 'climb');
  return {
    E: at('interact', 'use'), F: at('act', 'takedown', 'melee'), SPACE: act, R: at('reload', 'melee'), K: hold(at('reload', 'melee')),
    C: at('stance'), Z: hold(at('stance')), V: se5 ? 'd-pad ↑ / ↓' : n[PAD.R3], G: n[PAD.RB], B: at('binoculars', 'binohold'),
    RMB: n[PAD.LT], LMB: n[PAD.RT], SHIFT: n[PAD.L3], M: n[PAD.VIEW], ESC: n[PAD.MENU],
    Q: se5 ? hold(at('radial')) : '↑', H: '↓', U: '↓ (HOLD)', X: se5 ? '↑ (HOLD)' : '→', L: '→ (HOLD)',
    OK: n[PAD.A], BACK: n[PAD.B], CLEAR: n[PAD.Y], OBJ: n[PAD.X], WHEEL: '← (HOLD)',
    BINO: Object.values(L).includes('binoculars') ? `Click ${at('binoculars')}` : `Hold ${at('binohold')}`,
    DRIVE: `LEFT STICK DRIVE AND STEER · ${act} HANDBRAKE`, LOOK: 'the right stick', MOVE: 'the left stick', ZERO: se5 ? 'd-pad ← / →' : 'd-pad ↑ / ↓',
  };
}
