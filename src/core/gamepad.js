// The gamepad, read once a frame and turned into the keys and mouse buttons the game already
// listens for (Input.down / Input.wasPressed). No system needs to know a pad exists: X on a Switch pad
// "holds E", the right trigger "holds the left mouse button", and so on. What each browser sends,
// and the names, are core/padmap.js. The sticks are the two
// exceptions, being analog: the left one is `input.padMove` (player.js, driving.js reads it), the
// right one `input.padLook` (main.js turns it into look, or into a slot on an open wheel).
//
// The layout (Sniper Elite 5's by default, `settings.padLayout`; the face buttons, the right stick's click
// and LB are core/padmap.js LAYOUTS, which also says what the d-pad does with each). Xbox names, by
// position (Switch in brackets):
//   left stick   move · click: sprint (stays on while you push forward) · scoped: hold breath
//   right stick  look · click: binoculars on / off · scoped: 4× / 8× (V)
//   LT / RT      aim (right mouse) / fire (left mouse)                     [ZL / ZR]
//   LB  hold     the item wheel (Q)      RB   use the item: hold to aim a throw (G) · scoped: hold breath   [L / R]
//   A            vault, climb, a ladder, skip the kill cam (Space)                    [B]
//   B            crouch (C) · hold: prone (Z)                                         [A]
//   X            reload (R) · hold: detonate (K) · with a takedown on offer: that (F) [Y]
//   Y            interact: press and hold both work as E does · held with nothing to use: the other shoulder   [X]
//   d-pad        ↑ rifle, ← pistol, → heavy weapon · hold ↑ next round, ← weapon wheel, → satchel fuse (L)
//                ↓ heal (H) · hold: uniform (U) · scoped or binoculars: ↑ / ↓ zoom in / out · scoped: ← / → zero
//   View / Menu  map (M) / pause                                                       [− / +]
// While the menu is up (no pointer lock and no pad play) the game gets nothing: the buttons drive
// the menu instead (ui/padnav.js reads `edges` and `axes`).
import { PAD, N, padFamily, browserOf, faceSwapped, normalize, findHat, stick, DEAD, DEAD_RAW, layoutOf, se5Dpad } from './padmap.js';
export { PAD };
const TAP = 0.28;        // s: shorter than this is a tap, longer a hold (stance, reload, the d-pad)

export class Gamepad {
  constructor(input) {
    this.input = input;
    this.prev = new Array(N).fill(false);
    this.heldT = new Array(N).fill(0);    // how long each button has been down (kept after release)
    this.used = new Array(N).fill(false); // a hold already fired, so the release isn't also a tap
    this.stale = new Array(N).fill(false);// down when the pad was first seen: not believed until let go
    this.pulses = new Map();               // code → seconds it stays "held" (a key tapped, not held)
    this.sprintLatch = false;
    this.binocs = false;                   // the binoculars clicked up (the 'binoculars' job)
    this.rbBreath = false;                 // RB went down scoped: it holds the breath until let go
    this.wheelHeld = false;                // ← is holding the weapon wheel open
    this.edges = { down: [], up: [], now: this.prev };
    this.sticks = { ls: null, rs: null };
    this.axes = [0, 0, 0, 0];              // the sticks as sent (padnav reads them), dead zone not taken off
    this.connected = false;
    this.kind = 'xbox';                    // 'xbox' | 'ps' | 'nintendo': which button names to show
    this.swapped = false;                  // the face buttons came by label and were swapped back
    this.browser = browserOf(globalThis.navigator?.userAgent);
    this.pad = null;
    this.padKey = null;
  }

  read() {
    const pads = navigator.getGamepads?.() ?? [];
    let any = null;
    for (const p of pads) {
      if (!p || !p.connected) continue;
      if (p.mapping === 'standard') return p;
      any ??= p;
    }
    return any;
  }

  // ctx from the game (main.js): aiming (the scope or iron sights up), melee / use (a takedown or a body,
  // or something to use, is on offer: its {F} / {E} prompt is up), weapon (in hand), heavy (one carried).
  poll(dt, ctx = {}) {
    const inp = this.input, held = inp.padHeld, set = inp.settings ?? {};
    held.clear();
    const g = this.pad = this.read();
    if (!g) { this.connected = false; this.padKey = null; inp.padMove = inp.padLook = null; this.axes = [0, 0, 0, 0]; this.sticks = { ls: null, rs: null }; this.edges = { down: [], up: [], now: this.prev.fill(false) }; return; }
    this.connected = true;
    const kind = padFamily(g.id);
    if (kind !== this.kind) { this.kind = kind; inp.onDevice?.(inp.device); }   // (the names on screen follow)
    this.swapped = faceSwapped({ family: kind, browser: this.browser, mapping: g.mapping, setting: set.padSwap });
    const key = `${g.index}|${g.id}`;
    if (key !== this.padKey) this.hatAxis = undefined;
    if (g.mapping !== 'standard' && this.hatAxis === undefined) { const h = findHat(g.axes); if (h >= 0) this.hatAxis = h; }
    const { buttons: now, axes } = normalize(g, { family: kind, swap: this.swapped, hatAxis: this.hatAxis });
    this.axes = axes;
    // A pad just seen (plugged in, woken, or the page just opened): what it calls held now waits for
    // a release. Firefox has reported an untouched Pro Controller as pressed; a stuck "fire" or
    // "pause" would be worse than one press that has to be made twice.
    if (key !== this.padKey) { this.padKey = key; for (let i = 0; i < N; i++) this.stale[i] = now[i]; this.prev.fill(false); }
    for (let i = 0; i < N; i++) { if (!now[i]) this.stale[i] = false; else if (this.stale[i]) now[i] = false; }

    // The dead zones are the player's (settings: Controller), a little wider on a raw report.
    const extra = g.mapping === 'standard' ? 0 : DEAD_RAW - DEAD;
    const ls = stick(axes[0], axes[1], (set.padDeadL ?? DEAD) + extra), rs = stick(axes[2], axes[3], (set.padDeadR ?? DEAD) + extra);
    this.sticks = { ls, rs };              // (the Controller tab's live view)

    const down = [], up = [];
    for (let i = 0; i < N; i++) {
      if (now[i] && !this.prev[i]) { down.push(i); this.heldT[i] = 0; this.used[i] = false; }
      if (now[i]) this.heldT[i] += dt;
      if (!now[i] && this.prev[i]) up.push(i);
    }
    this.prev = now;
    this.edges = { down, up, now };
    if (down.length || ls || rs) inp.setDevice('pad');

    // Short "taps" of a key the game wants to see held for a moment (X's tap: arsenal.js).
    for (const [code, t] of this.pulses) {
      if (t <= 0) { this.pulses.delete(code); continue; }
      held.add(code);
      this.pulses.set(code, t - dt);
    }

    if (!inp.locked) { inp.padMove = inp.padLook = null; this.sprintLatch = false; this.binocs = false; return; }
    inp.padMove = ls;
    inp.padLook = rs;

    const press = (code) => inp.pressed.add(code);
    const hold = (code) => held.add(code);
    const pulse = (code) => { press(code); this.pulses.set(code, 0.06); held.add(code); };
    const pressed = (i) => down.includes(i);
    const tapped = (i) => up.includes(i) && !this.used[i] && this.heldT[i] < TAP;
    const heldOnce = (i, t = TAP) => { if (now[i] && !this.used[i] && this.heldT[i] >= t) { this.used[i] = true; return true; } return false; };
    const heldLong = (i, t = TAP) => { if (now[i] && this.heldT[i] >= t) { this.used[i] = true; return true; } return false; };
    const both = (i, code) => { if (now[i]) hold(code); if (pressed(i)) press(code); };
    const aiming = !!ctx.aiming;

    // The face buttons, the right stick's click and LB, by the layout.
    const L = layoutOf(set.padLayout, set.padCustom);
    for (const i of [PAD.A, PAD.B, PAD.X, PAD.Y, PAD.R3, PAD.LB]) {
      switch (L[i]) {
        case 'stance': if (tapped(i)) press('KeyC'); if (heldOnce(i)) press('KeyZ'); break;
        // (not Space while scoped: arsenal.js fires on Space then, and RT is the trigger here)
        case 'climb': if (!aiming) both(i, 'Space'); break;
        case 'act': if (!aiming) both(i, 'Space'); both(i, 'KeyF'); break;
        case 'reload': if (tapped(i)) press('KeyR'); if (heldOnce(i, 0.4)) press('KeyK'); break;
        // With a takedown or a body on offer the press is that, at once (the prompt names this button).
        case 'melee':
          if (ctx.melee && !aiming) { if (pressed(i)) { press('KeyF'); this.used[i] = true; } }
          else { if (tapped(i)) press('KeyR'); if (heldOnce(i, 0.4)) press('KeyK'); }
          break;
        case 'interact': both(i, 'KeyE'); break;
        // E as ever; held with nothing to use (searching, the radio and the wire cutters are held too),
        // it swaps the shoulder once.
        case 'use': both(i, 'KeyE'); if (!ctx.use && heldOnce(i, 0.45)) press('PadShoulder'); break;
        // (PadShoulder: main.js swaps the shoulder on it when there is nobody to take down)
        case 'shoulder': if (pressed(i)) press(aiming ? 'KeyV' : 'PadShoulder'); break;
        case 'takedown': if (pressed(i)) { press(aiming ? 'KeyV' : 'KeyF'); if (!aiming) press('PadShoulder'); } break;
        case 'binoculars': if (pressed(i)) { if (aiming) press('KeyV'); else this.binocs = !this.binocs; } break;
        case 'binohold': if (now[i]) hold('KeyB'); break;
        case 'radial': if (now[i]) hold('KeyQ'); break;
      }
    }
    // RB: the item (G), or scoped, Sniper Elite 5's second breath button. Which it is, is decided when it
    // goes down and kept while it is held: letting go of LT mid-hold never turns a breath into a throw.
    if (pressed(PAD.RB)) this.rbBreath = aiming && se5Dpad(L);
    if (!now[PAD.RB]) this.rbBreath = false;
    if (this.rbBreath) hold('ShiftLeft');
    else both(PAD.RB, 'KeyG');
    both(PAD.LT, 'Mouse2');
    both(PAD.RT, 'Mouse0');
    if (pressed(PAD.VIEW)) press('KeyM');
    if (pressed(PAD.MENU)) inp.unlock();

    // Sprint: a click of the left stick, kept while the stick stays pushed forward (holding a
    // stick down while steering it is tiring). Scoped, the same click held is the held breath.
    if (pressed(PAD.L3) && !aiming) this.sprintLatch = true;
    if (!ls || ls.y > -0.35 || now[PAD.LT]) this.sprintLatch = false;
    if (this.sprintLatch || now[PAD.L3]) hold('ShiftLeft');
    // Binoculars clicked up stay up until clicked again, or you aim or run.
    if (aiming || now[PAD.LT] || this.sprintLatch) this.binocs = false;
    if (this.binocs) hold('KeyB');

    if (se5Dpad(L)) {
      // Sniper Elite 5's d-pad. Through the scope or the binoculars ↑ zooms in, ↓ out (= / −), and scoped
      // ← / → set the zero, a step a press (Page Down / Up). Otherwise each direction takes a weapon up,
      // and again with it in hand, its next round.
      if (aiming || this.binocs || now[PAD.LB] && L[PAD.LB] === 'binohold') {
        if (pressed(PAD.UP)) press('Equal');
        if (pressed(PAD.DOWN)) press('Minus');
        if (aiming && pressed(PAD.LEFT)) press('PageDown');
        if (aiming && pressed(PAD.RIGHT)) press('PageUp');
        // (a press used here is not also a tap, nor a hold for the wheel or the fuse, when the scope comes down)
        for (const i of [PAD.UP, PAD.DOWN, PAD.LEFT, PAD.RIGHT]) if (now[i]) this.used[i] = true;
      } else {
        // ↑ ← → only ever take a weapon up (the one in hand: nothing; the user found a second ↑ changing
        // the round, which reloads, read as "↑ reloads"); held ↑ is the next kind of round.
        if (tapped(PAD.UP) && ctx.weapon !== 'rifle') press('Digit1');
        if (tapped(PAD.LEFT) && ctx.weapon !== 'pistol') press('Digit2');
        if (tapped(PAD.RIGHT) && ctx.heavy && ctx.weapon !== 'heavy') press('Digit3');
        if (heldOnce(PAD.UP)) pulse('KeyX');
        if (tapped(PAD.DOWN)) press('KeyH');
        if (heldLong(PAD.DOWN)) hold('KeyU');
      }
      if (!aiming) {
        // The weapon wheel (arsenal.js) on ← held, unless that press was zeroing while scoped.
        if (now[PAD.LEFT] && this.heldT[PAD.LEFT] >= 0.2 && (this.wheelHeld || !this.used[PAD.LEFT])) { hold('PadWheel'); this.used[PAD.LEFT] = true; this.wheelHeld = true; }
        if (heldOnce(PAD.RIGHT)) press('KeyL');
      }
      if (!now[PAD.LEFT]) this.wheelHeld = false;
    } else {
      // The first pad layout's: zeroing while scoped, the item wheel and quick keys otherwise.
      if (aiming) {
        if (pressed(PAD.UP)) press('PageUp');
        if (pressed(PAD.DOWN)) press('PageDown');
      } else {
        if (now[PAD.UP]) hold('KeyQ');
        if (tapped(PAD.DOWN)) press('KeyH');
        if (heldLong(PAD.DOWN)) hold('KeyU');
      }
      if (tapped(PAD.LEFT)) press('PadSwap');
      if (heldLong(PAD.LEFT, 0.2)) hold('PadWheel');       // opens the weapon wheel at once (arsenal.js)
      if (tapped(PAD.RIGHT)) pulse('KeyX');                  // X tapped: the next kind of round
      if (heldOnce(PAD.RIGHT)) press('KeyL');
    }

    // In a vehicle (and on a ladder, which reads W / S) the stick also counts as the keys.
    if (ls) {
      if (ls.y < -0.4) hold('KeyW');
      if (ls.y > 0.4) hold('KeyS');
      if (ls.x < -0.4) hold('KeyA');
      if (ls.x > 0.4) hold('KeyD');
    }
  }

  // A shake of the pad (where the browser can): weak is the high motor, strong the low one.
  rumble(weak, strong, ms) {
    const a = this.pad?.vibrationActuator;
    if (!a?.playEffect) return;
    a.playEffect('dual-rumble', { duration: ms, weakMagnitude: Math.min(1, weak), strongMagnitude: Math.min(1, strong) }).catch(() => {});
  }
}
