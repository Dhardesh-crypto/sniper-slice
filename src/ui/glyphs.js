// Key names on screen that follow the device you're using. Text that names a key writes it as a
// token, {E} or {SPACE}, and goes through fill() on its way to the screen: on the keyboard the
// token is the key ("E · OPEN THE DOOR"), on a pad the button that stands for it in
// core/gamepad.js ("X · OPEN THE DOOR" on a Switch pad, "Y" on an Xbox one, "△" on a PlayStation one).
// Static text in index.html: an element with data-pad="…" shows that text instead of its own while
// you're on the pad (refreshStatic), and the Gamepad section of the controls page is built here.
import { glyphTable, layoutOf, se5Dpad, NAMES, JOB_NAMES, PAD as P } from '../core/padmap.js';
let input = null;
const listeners = [];

// Keyboard names, as the game always printed them. OK / BACK / CLEAR are the menus' and the map's
// (a pad works those by position whatever the layout: ui/padnav.js).
const KB = { SPACE: 'SPACE', DRIVE: 'W/S DRIVE · A/D STEER · SPACE HANDBRAKE', LOOK: 'the mouse', MOVE: 'W A S D', ZERO: '↑ / ↓', RMB: 'right mouse', LMB: 'left mouse', SHIFT: 'Shift', ESC: 'Esc', OK: 'SPACE', BACK: 'Esc', CLEAR: 'right-click', OBJ: 'click the tab', BINO: 'Hold B', WHEEL: 'X (HOLD)' };
// The pad's names come from its layout and its make (core/padmap.js): "(HOLD)" where the pad needs
// the button held for that one (the same button tapped does something else).
const tables = new Map();
const padTable = () => {
  const st = input?.settings ?? {}, k = `${kind()}|${st.padLayout ?? 'se5'}|${JSON.stringify(st.padCustom ?? null)}`;
  if (!tables.has(k)) tables.set(k, glyphTable(kind(), st.padLayout, st.padCustom));
  return tables.get(k);
};

export function initGlyphs(inp) {
  input = inp;
  inp.onDevice = () => { refreshStatic(); for (const f of listeners) f(); };
  refreshStatic();
}
export const onGlyphChange = (f) => listeners.push(f);
export const onPad = () => input?.device === 'pad';
const kind = () => input?.pad.kind ?? 'xbox';

// The name of one key on the device in use.
export function key(k) {
  if (onPad()) return padTable()[k] ?? k;
  return KB[k] ?? k;
}

// Every {KEY} token in a text, named for the device in use.
export function fill(text) {
  if (typeof text !== 'string' || !text.includes('{')) return text;
  return text.replace(/\{([A-Z]+)\}/g, (_, k) => key(k));
}

// The same for HTML (training and hints): each key in a little key cap, a phrase ("the right
// stick", the driving line) as plain words.
const PHRASES = new Set(['LOOK', 'MOVE', 'DRIVE', 'BINO']);
export function fillHtml(text) {
  return text.replace(/\{([A-Z]+)\}/g, (_, k) => PHRASES.has(k) ? key(k) : `<kbd class="k${onPad() ? ' pad' : ''}">${key(k)}</kbd>`);
}

// index.html: swap the text of [data-pad] elements, and show the controls for the device in use.
export function refreshStatic() {
  const pad = onPad();
  for (const el of document.querySelectorAll('[data-pad]')) {
    if (el.dataset.kb === undefined) el.dataset.kb = el.textContent;
    el.textContent = pad ? fill(el.dataset.pad) : el.dataset.kb;
  }
  const sec = document.getElementById('pad-controls');
  if (sec) { sec.innerHTML = padControlsHtml(); sec.classList.toggle('first', pad); }
}

// The Gamepad section of the controls page, for the pad in use and its layout.
const JOBS = {
  stance: 'Crouch · hold: prone',
  climb: 'Vault a low wall, climb a wall or ladder, let go of a ladder · skip the kill cam · handbrake',
  act: 'Takedown, drag or drop a body · vault a low wall, climb a wall or ladder, let go of a ladder · skip the kill cam · handbrake',
  reload: 'Reload (again as the bar crosses the gold mark: quick reload) · hold: detonate TNT and satchels',
  melee: 'Reload (again at the gold mark: quick reload) · hold: detonate · when a takedown or a body is offered: take him down, drag or drop the body',
  interact: 'Interact: open, read, search (hold), get in and out, man a gun, workbench',
  use: 'Interact: open, read, search (hold), get in and out, man a gun, workbench · hold with nothing to use: the other shoulder',
  shoulder: 'The other shoulder · scoped: 4× / 8×',
  takedown: 'Takedown, drag or drop a body (otherwise: the other shoulder) · scoped: 4× / 8×',
  binoculars: 'Binoculars on / off (range and tag; {G} through them: air strike) · scoped: 4× / 8×',
  binohold: 'Binoculars while held: range and tag · {G} through them: air strike',
  radial: 'Item wheel while held: point the right stick at an item',
};
function padControlsHtml() {
  const st = input?.settings ?? {};
  const n = NAMES[kind()] ?? NAMES.xbox, L = layoutOf(st.padLayout, st.padCustom), t = padTable(), se5 = se5Dpad(L);
  const job = (i) => (JOBS[L[i]] ?? JOB_NAMES[L[i]]).replace(/\{([A-Z]+)\}/g, (_, k) => t[k] ?? k);   // (the pad's names even on the keyboard)
  const rows = [
    ['Left stick', 'Move (half a push walks) · click: sprint, it stays on while you push forward · scoped, held: hold breath'],
    ['Right stick', 'Look'],
    ['Right stick click', job(P.R3)],
    [n[P.LT], 'Aim / scope (follows the Aim setting: hold or toggle)'],
    [n[P.RT], 'Fire'],
    [n[P.LB], job(P.LB)],
    [n[P.RB], 'Use the item: hold to aim a throw, release to throw (' + n[P.LT] + ' cancels)' + (se5 ? ' · scoped: hold breath' : '')],
    ...[P.A, P.B, P.X, P.Y].map(i => [n[i], job(i)]),
    ...(se5 ? [
      ['D-pad ↑', 'Rifle (again: its next kind of round) · scoped or binoculars: zoom in · scoped, held: zero up'],
      ['D-pad ←', 'Pistol (again: its next round) · hold: weapon wheel (right stick picks)'],
      ['D-pad →', 'Heavy weapon (again, or without one: next round) · hold: satchel fuse'],
      ['D-pad ↓', 'Heal · hold: put on or take off a uniform · scoped or binoculars: zoom out · scoped, held: zero down'],
    ] : [
      ['D-pad ↑ (hold)', 'Item wheel: point the right stick at an item · scoped: zero up'],
      ['D-pad ↓', 'Heal · hold: put on or take off a uniform · scoped: zero down'],
      ['D-pad ←', 'Rifle ↔ pistol · hold: weapon wheel (right stick picks)'],
      ['D-pad →', 'Next kind of round · hold: satchel fuse'],
    ]),
    [n[P.VIEW], `Map: left stick moves the cursor, ${t.OK} sets a waypoint, ${t.CLEAR} clears it, ${t.OBJ} objectives / orders, ${t.BACK} closes`],
    [n[P.MENU], `Pause · in the menus: d-pad moves, ${t.OK} presses, ${t.BACK} goes back, ${n[P.LB]} / ${n[P.RB]} change tab`],
  ];
  return `<h2>Gamepad</h2><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}
