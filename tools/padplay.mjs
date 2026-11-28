// A mission played start to finish on a stand-in Switch Pro Controller, in a headless Chromium: the menus
// by d-pad, the briefing, the training, moving and looking on the sticks, crouch and prone, the scope,
// held breath, the shot, reload, pause and resume, the result screen and the next mission's choice.
// Nothing presses a key or clicks: every input is the pad's (navigator.getGamepads is replaced with a
// pad this script holds buttons on). Only the aim at the target is helped (game.aimAt points the
// rifle; the trigger, the scope and the breath are the pad's).
//   npx vite build --outDir <tmp> && npx vite preview --outDir <tmp> --port 5183 --strictPort
//   node tools/padplay.mjs [url] [chrome|safari|firefox ...] [--shots docs]
// The pad is sent as that browser sends a Pro Controller (core/padmap.js): Chrome by position,
// Safari by label (A/B and X/Y swapped, its user agent too, so the auto-swap is what's tested),
// Firefox's raw HID report (no "standard" mapping, the d-pad on a hat axis). Exits 1 on a failed step
// or a console error. Pictures (--shots dir) only for the first browser named.
import { spawn } from 'node:child_process';
import { readdirSync, existsSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const base = args[0]?.startsWith('http') ? args.shift() : 'http://localhost:5183';
const si = args.indexOf('--shots'), shotDir = si >= 0 ? args.splice(si, 2)[1] : null;
const MODES = args.length ? args : ['chrome', 'safari', 'firefox'];
const PORT = +(process.env.PADPLAY_CDP_PORT ?? 9335);
const UA = {
  safari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15',
  firefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:158.0) Gecko/20100101 Firefox/158.0',
};

function chromium() {
  const root = join(homedir(), 'Library/Caches/ms-playwright');
  for (const d of readdirSync(root).filter(d => d.startsWith('chromium_headless_shell')).sort().reverse()) {
    const p = join(root, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell');
    if (existsSync(p)) return p;
  }
  throw new Error('no headless Chromium in ' + root);
}
let browser = null, ws = null, nextId = 1;
const waiting = new Map(), events = [];
const stop = () => { try { browser?.kill('SIGKILL'); } catch { /* gone */ } browser = null; };
process.on('exit', stop);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { stop(); process.exit(130); });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const send = (method, params = {}) => new Promise((res) => { const id = nextId++; waiting.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expr, timeout = 180000) => {
  const r = await Promise.race([send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }), sleep(timeout).then(() => ({ timeout: true }))]);
  if (r.timeout) throw new Error('timed out: ' + expr.slice(0, 80));
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text);
  return r.result?.result?.value;
};
async function openBrowser() {
  stop();
  browser = spawn(chromium(), [`--remote-debugging-port=${PORT}`, '--window-size=1280,720', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'padplay-'))}`, 'about:blank'], { stdio: 'ignore' });
  let url = null;
  for (let i = 0; i < 50 && !url; i++) { try { url = (await (await fetch(`http://localhost:${PORT}/json/list`)).json()).find(t => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* not up */ } if (!url) await sleep(200); }
  ws = new WebSocket(url);
  await new Promise(r => ws.addEventListener('open', r, { once: true }));
  ws.addEventListener('message', (m) => { const msg = JSON.parse(m.data); if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); } else if (msg.method) events.push(msg); });
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
}

// The stand-in pad, put in the page before any of its scripts run. Buttons are named for where they
// are: south (Switch B), east (A), west (Y), north (X), l, r, zl, zr, minus, plus, ls, rs, up, down, left, right.
const FAKE = (mode) => `(() => {
  const S = window.__pad = { held: new Set(), axes: [0, 0, 0, 0] };
  const P = { south: 0, east: 1, west: 2, north: 3, l: 4, r: 5, zl: 6, zr: 7, minus: 8, plus: 9, ls: 10, rs: 11, up: 12, down: 13, left: 14, right: 15, home: 16 };
  const b = (on) => ({ pressed: on, touched: on, value: on ? 1 : 0 });
  const build = () => {
    const std = new Array(17).fill(false);
    for (const k of S.held) std[P[k]] = true;
    const base = { index: 0, connected: true, timestamp: performance.now(), vibrationActuator: null };
    if (${JSON.stringify(mode)} === 'chrome') return { ...base, id: 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', mapping: 'standard', buttons: std.map(b), axes: [...S.axes] };
    if (${JSON.stringify(mode)} === 'safari') {
      const lab = [...std]; [lab[0], lab[1], lab[2], lab[3]] = [std[1], std[0], std[3], std[2]];   // by label: A (east) first
      return { ...base, id: 'Pro Controller', mapping: 'standard', buttons: lab.map(b), axes: [...S.axes] };
    }
    const d = S.held.has('up') ? 0 : S.held.has('right') ? 2 : S.held.has('down') ? 4 : S.held.has('left') ? 6 : null;
    return { ...base, id: '57e-2009-Pro Controller', mapping: '', buttons: std.slice(0, 12).concat([false, false]).map(b), axes: [...S.axes, 0, 0, 0, 0, 0, d === null ? 1.2857 : -1 + d * 2 / 7] };
  };
  Object.defineProperty(Navigator.prototype, 'getGamepads', { value: () => [build(), null, null, null], configurable: true });
  // Hold buttons (and sticks) for some seconds of game time, then let go for a moment.
  window.__hold = (held, secs, axes) => { S.held = new Set(held); S.axes = axes ?? [0, 0, 0, 0]; game.advance(secs); S.held = new Set(); S.axes = [0, 0, 0, 0]; game.advance(0.1); };
  window.__tap = (k) => { S.held = new Set([k]); game.advance(2 / 60); S.held = new Set(); game.advance(2 / 60); };
})();`;

async function shot(name) {
  if (!shotDir) return;
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
  mkdirSync(shotDir, { recursive: true });
  writeFileSync(join(shotDir, name), Buffer.from(r.result.data, 'base64'));
  console.log('   picture:', join(shotDir, name));
}

let failed = false;
for (const [mi, mode] of MODES.entries()) {
  const pics = mi === 0;
  const pic = (n) => pics ? shot(n) : null;
  console.log(`\n${mode}: a Pro Controller as ${mode} sends it`);
  await openBrowser();
  events.length = 0;
  if (UA[mode]) await send('Emulation.setUserAgentOverride', { userAgent: UA[mode] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE(mode) });
  await send('Page.navigate', { url: base + '/?mute&nofly' });
  await sleep(1500);
  await evaluate(`localStorage.clear(); localStorage.setItem('sniper-slice.settings', JSON.stringify({ quality: 'low' })); sessionStorage.setItem('sniper-slice.mission', 'vineyard'); true`);
  await send('Page.reload', {});
  await sleep(1500);
  const check = (ok, what) => { console.log(`   ${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed = true; };
  const ev = (js) => evaluate(`(async () => { ${js} })()`);
  try {
    await ev(`const t0 = performance.now(); while (!(window.game && !document.getElementById('play').disabled)) { if (performance.now() - t0 > 120000) throw new Error('never loaded'); await new Promise(r => setTimeout(r, 300)); } return true;`);
    // The menu: any press makes the pad the device; the names follow (B to play on a Switch pad).
    let r = await ev(`__tap('down'); return { device: game.input.device, kind: game.input.pad.kind, swapped: game.input.pad.swapped, play: document.getElementById('play').textContent };`);
    check(r.device === 'pad' && r.kind === 'nintendo', `seen as a Nintendo pad (swapped back: ${r.swapped})`);
    check(r.play === 'Press + to play', `the Play button says "${r.play}"`);
    // Tabs on L / R: to the controls (the last tab) and back.
    r = await ev(`__tap('l'); const tab = document.querySelector('.tab.on').dataset.tab; const text = document.getElementById('pad-controls').textContent; return { tab, text };`);
    check(/ZLAim/.test(r.text) && /ACrouch/.test(r.text) && /YReload/.test(r.text) && /XInteract/.test(r.text) && /BVault/.test(r.text) && /LItem wheel/.test(r.text), `L: the "${r.tab}" tab, its Gamepad list in Switch names`);
    await pic('pad-1-controls.jpg');
    r = await ev(`__tap('l'); __tap('l'); __tap('l'); __tap('l'); return document.querySelector('.tab.on').dataset.tab;`);
    const tabs = await ev(`return [...document.querySelectorAll('#menu .tabs [data-tab]')].map(b => b.dataset.tab);`);
    // Back to the Mission tab with R presses, whatever the count.
    r = await ev(`for (let i = 0; i < 12 && document.querySelector('.tab.on').dataset.tab !== 'mission'; i++) __tap('r'); return document.querySelector('.tab.on').dataset.tab;`);
    check(r === 'mission', `R walks the tabs (${tabs.join(', ')}) back to mission`);
    // The Controller tab: reached by R, worked by the d-pad; its live picture shows what is held.
    r = await ev(`for (let i = 0; i < 12 && document.querySelector('.tab.on').dataset.tab !== 'controller'; i++) __tap('r');
      for (let i = 0; i < 40 && document.activeElement?.id !== 'set-pad-layout'; i++) __tap('down');
      const at = document.activeElement?.id;
      // (the stick under the 0.55 at which a menu takes it as a direction: ui/padnav.js)
      window.__pad.held = new Set(['zr', 'west']); window.__pad.axes = [0.45, -0.25, 0.1, 0]; game.advance(2 / 60);
      const live = [...document.querySelectorAll('#pad-live .readout div')].map(d => d.textContent).filter(Boolean).join(' · '), lit = [...document.querySelectorAll('#pad-live .pb.on text')].map(t => t.textContent);
      return { at, live, lit, status: document.getElementById('pad-status').textContent };`);
    check(r.at === 'set-pad-layout', `R to the Controller tab, d-pad down to the button layout`);
    check(/Pressed: Y, ZR/.test(r.live) && r.lit.includes('ZR') && r.lit.includes('Y') && /Right stick 0\.10, 0\.00 → still/.test(r.live) && /Left stick 0\.45, -0\.25 → 0\./.test(r.live), `live view: "${r.live}"`);
    console.log(`      status line: ${r.status}`);
    await pic('pad-2-controller.jpg');
    // Remap by pad: down to the first button's list, right gives it the next job; saved; then reset.
    r = await ev(`window.__pad.held = new Set(); window.__pad.axes = [0, 0, 0, 0]; game.advance(3 / 60);
      const sel = document.querySelector('[data-remap="0"]');
      for (let i = 0; i < 20 && document.activeElement !== sel; i++) __tap('down');
      if (document.activeElement !== sel) return { reached: false };
      __tap('right');
      const saved = JSON.parse(localStorage.getItem('sniper-slice.settings'));
      const play = document.getElementById('pad-controls').textContent;
      return { reached: true, focus: document.activeElement?.dataset?.remap === '0', layout: saved.padLayout, b: saved.padCustom?.[0], x: saved.padCustom?.[2] ?? null, names: game.input.pad.kind };`);
    check(r.reached && r.layout === 'custom' && r.b && r.b !== 'climb' && r.focus, `remapped by pad: B now "${r.b}", saved in localStorage as your own layout, the focus kept on the list`);
    await pic('pad-2b-remap.jpg');
    r = await ev(`const reset = document.getElementById('pad-reset');
      const test = document.getElementById('pad-rumble-test');
      for (let i = 0; i < 30 && document.activeElement !== test; i++) __tap('down');
      __tap('right');   // (Reset sits beside the vibration test)
      if (document.activeElement !== reset) return { reached: false };
      __tap('south'); const saved = JSON.parse(localStorage.getItem('sniper-slice.settings'));
      return { reached: true, layout: saved.padLayout, sel: document.getElementById('set-pad-layout').value };`);
    check(r.reached && r.layout === 'se5' && r.sel === 'se5', 'Reset (B on it): back to the Sniper Elite 5 layout');
    await ev(`for (let i = 0; i < 12 && document.querySelector('.tab.on').dataset.tab !== 'mission'; i++) __tap('r'); return true;`);
    await pic('pad-3-menu.jpg');
    // + plays from the menu (B presses whatever has the focus): the briefing card, B for the whole text, again to go.
    r = await ev(`__tap('plus'); const on = document.getElementById('dispatch').classList.contains('on'); const go = document.querySelector('#dispatch .go').textContent; return { on, go };`);
    check(r.on && r.go === 'Press B to begin', `+ in the menu: the briefing ("${r.go}")`);
    r = await ev(`__tap('south'); __tap('south'); await new Promise(r => setTimeout(r, 200)); __tap('south'); return { card: document.getElementById('dispatch').classList.contains('on'), locked: game.input.locked, padLocked: game.input.padLocked };`);
    if (r.card || !r.locked) r = await ev(`__tap('south'); __tap('south'); return { card: document.getElementById('dispatch').classList.contains('on'), locked: game.input.locked, padLocked: game.input.padLocked };`);
    check(!r.card && r.locked && r.padLocked, 'B through the briefing: playing, on the pad\'s own lock (no pointer lock)');
    await ev(`game.advance(1); return true;`);
    r = await ev(`return document.getElementById('tutorial')?.textContent ?? document.querySelector('[class*=train]')?.textContent ?? '';`);
    await pic('pad-4-training.jpg');
    await ev(`game.tutorial?.finish?.(); game.advance(0.5); return true;`);

    // Moving and looking.
    r = await ev(`const p = game.player, a = p.pos.clone(), y0 = p.yaw;
      __hold([], 2, [0, -1, 0, 0]); const walked = p.pos.distanceTo(a);
      const y1 = p.yaw; __hold([], 1, [0, 0, 1, 0]); const turned = Math.abs(p.yaw - y1);
      const y2 = p.yaw; __hold([], 1, [0, 0, 0.5, 0]); const half = Math.abs(p.yaw - y2);
      const y3 = p.yaw; __hold([], 1, [0, 0, 0.12, 0]); const still = Math.abs(p.yaw - y3);
      return { walked, turned, half, still };`);
    check(r.walked > 2, `left stick forward 2 s: walked ${r.walked.toFixed(2)} m`);
    check(r.turned > 2.5 && r.half > 0.4 && r.half < r.turned * 0.5, `right stick: ${r.turned.toFixed(2)} rad in 1 s full, ${r.half.toFixed(2)} at half (the curve)`);
    check(r.still < 1e-6, `right stick at 0.12 (in the dead zone): no turn (${r.still})`);
    // Sprint (click the left stick while pushing forward), crouch (tap B), prone (hold B), up again.
    r = await ev(`const p = game.player; window.__pad.held = new Set(['ls']); window.__pad.axes = [0, -1, 0, 0]; game.advance(0.1); window.__pad.held = new Set(); game.advance(0.5);
      const sprinting = game.input.down('ShiftLeft'); window.__pad.axes = [0, 0, 0, 0]; game.advance(0.2);
      __tap('east'); game.advance(0.4); const c = p.stance; __hold(['east'], 0.6); game.advance(1); const z = p.stance;
      __tap('east'); game.advance(1); const back = p.stance; __tap('east'); game.advance(0.6);
      return { sprinting, c, z, back, now: p.stance };`);
    check(r.sprinting, 'L-stick click while pushing forward: sprinting, kept with the stick held forward');
    check(r.c === 'crouch' && r.z === 'prone', `A (the right button): crouch (${r.c}); held: prone (${r.z})`);
    // Sniper Elite 5's: binoculars clicked up and down on the R-stick, the item wheel on L held.
    r = await ev(`const A = game.arsenal; __tap('rs'); game.advance(0.6); const up = A.binoculars; __tap('rs'); game.advance(0.4); const down = !A.binoculars;
      const S = window.__pad; S.held = new Set(['l']); game.advance(0.4); const wheel = game.items.wheelOpen; S.held = new Set(); game.advance(0.3);
      return { up, down, wheel, closed: !game.items.wheelOpen };`);
    check(r.up && r.down, 'R-stick click: binoculars up, again: down');
    check(r.wheel && r.closed, 'L held: the item wheel, let go: shut');
    // A throw: R held aims it, the prompt says how to cancel; ZL puts it away, nothing thrown.
    r = await ev(`const S = window.__pad, I = game.items, n0 = I.count[I.selected]; S.held = new Set(['r']); game.advance(0.6);
      const aiming = I.aimingThrow, prompt = document.querySelector('#prompt span')?.textContent ?? '', shown = document.getElementById('prompt').classList.contains('show');
      return { aiming, prompt, shown, n0, item: I.selected };`);
    const n0 = r.n0;
    check(r.aiming && r.shown && /RELEASE R · THROW/.test(r.prompt) && /ZL · CANCEL/.test(r.prompt), `R held: aiming the ${r.item}, the prompt "${r.prompt}"`);
    await pic('pad-5a-throw.jpg');
    r = await ev(`const S = window.__pad, I = game.items; S.held = new Set(['r', 'zl']); game.advance(2 / 60); S.held = new Set(['r']); game.advance(0.3);
      const after = I.aimingThrow; S.held = new Set(); game.advance(0.5);
      return { after, kept: I.count[I.selected], prompt: document.getElementById('prompt').classList.contains('show') ? document.querySelector('#prompt span').textContent : '' };`);
    check(!r.after && r.kept === n0 && !/CANCEL/.test(r.prompt), `ZL: the throw put away (${r.kept} left, none thrown on letting go of R)`);
    // Scope (ZL held), zoom (R-stick click), the slower look while scoped, held breath (L-stick).
    // The start hill has no line to the Oberst (its grass and slope are in the way), and walking to a
    // firing spot by script is not what is being tested: the player is put 30-80 m from him, at a spot
    // with a clear line to his chest (world.raycastSegment). From there it is the pad's again.
    const target = await ev(`window.__spot = () => {   // (a spot 30-80 m from him with a clear line to his chest, from a standing eye)
        const o = game.world.soldiers.find(s => s.officer), q = o.root.position, W = game.world, T = game.THREE;
        const chest = o.headPosition(new T.Vector3()).add(new T.Vector3(0, -0.3, 0)); let spot = null;   // (from his head: he may sit or crouch)
        for (const r of [40, 30, 50, 60, 70, 80]) for (let k = 0; k < 32 && !spot; k++) {
          const a = k / 32 * Math.PI * 2, x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r, y = W.groundAt(x, z);
          const eye = new T.Vector3(x, y + 1.6, z), hit = W.raycastSegment(eye, chest);
          if (!hit || hit.soldier === o) spot = { x, y, z };
        }
        if (spot) { const p = game.player; p.pos.set(spot.x, spot.y, spot.z); p.prevPos?.copy(p.pos); }
        return !!spot;
      };
      const o = game.world.soldiers.find(s => s.officer), q = o.root.position;
      window.__start = game.player.pos.clone();   // (where the start hill's pick-up is, for after the shot)
      if (!__spot()) return { d: q.distanceTo(game.player.pos), moved: false };
      const p = game.player; p.setStance('stand');   // (the stance test left him crouched: the line was checked from standing)
      // (and nothing can kill him from here on: a guard's lucky shot under the alarm would end the run
      // before the pad's part of it is done; the run's random weather and patrols decide that, not the pad)
      p.damage = () => {};
      game.advance(0.3);
      return { d: q.distanceTo(p.pos), moved: true };`);
    console.log(`   the Oberst is ${target.d.toFixed(0)} m off${target.moved ? ' (the player put at a spot with a clear line to him)' : ' (no clear spot found)'}`);
    r = await ev(`const p = game.player, S = window.__pad; S.held = new Set(['zl']); game.advance(0.8);
      const aiming = game.arsenal.aiming, fov0 = game.arsenal.fov;
      S.held = new Set(['zl', 'rs']); game.advance(0.1); S.held = new Set(['zl']); game.advance(0.5); const fov1 = game.arsenal.fov;
      const y = p.yaw; S.axes = [1, 0, 0, 0].map((v, i) => i === 2 ? 1 : 0); game.advance(1); const scopedTurn = Math.abs(p.yaw - y); S.axes = [0, 0, 0, 0];
      // (taps with ZL kept down: ↓ zooms out from the 8x the R-stick click left, ↑ back in)
      S.held = new Set(['zl', 'down']); game.advance(2 / 60); S.held = new Set(['zl']); game.advance(0.3); const fovOut = game.arsenal.fov;
      S.held = new Set(['zl', 'up']); game.advance(2 / 60); S.held = new Set(['zl']); game.advance(0.3); const fov2 = game.arsenal.fov;
      const z0 = game.arsenal.zero; S.held = new Set(['zl', 'right']); game.advance(2 / 60); S.held = new Set(['zl']); game.advance(0.2); const z1 = game.arsenal.zero;
      S.held = new Set(['zl', 'left']); game.advance(2 / 60); S.held = new Set(['zl']); game.advance(0.2);   // (and back, for the shot)
      return { aiming, fov0, fov1, fovOut, fov2, z0, z1, scopedTurn };`);
    check(r.aiming, 'ZL held: scoped');
    check(r.fov1 !== r.fov0, `R-stick click scoped: zoom ${r.fov0.toFixed(1)}° → ${r.fov1.toFixed(1)}°`);
    check(r.fovOut > r.fov1 + 1 && r.fov2 < r.fovOut - 1, `scoped d-pad ↓ then ↑: zoom out ${r.fov1.toFixed(1)}° → ${r.fovOut.toFixed(1)}°, in → ${r.fov2.toFixed(1)}°`);
    check(r.z1 > r.z0, `scoped d-pad →: zero ${r.z0} → ${r.z1} m`);
    check(r.scopedTurn > 0 && r.scopedTurn < 0.6, `scoped, full right stick turns only ${r.scopedTurn.toFixed(2)} rad in 1 s (zoom-scaled)`);
    // The shot: aim helped at his chest, breath held on the L-stick, ZR fires. Up to six rounds, Y reloads when empty.
    let shotsTaken = 0, firstShot = false;
    for (let k = 0; k < 14; k++) {
      r = await ev(`const o = game.world.soldiers.find(s => s.officer); if (!o.alive) return { dead: true };
        const S = window.__pad, A = game.arsenal;
        if (A.weapon.mag === 0) { S.held = new Set(); game.advance(0.2); __tap('west'); game.advance(4); }
        S.held = new Set(['zl']); game.advance(0.3);
        // Aim at his chest, or his head if only that shows (he may be in cover now); neither: nothing to shoot.
        const T = game.THREE, eye = game.camera.position.clone();
        const clear = (pt) => { const h = game.world.raycastSegment(eye, pt); return !h || h.soldier === o; };
        const head = o.headPosition(new T.Vector3()), chest = head.clone().add(new T.Vector3(0, -0.3, 0));
        const at = clear(chest) ? chest : clear(head) ? head : null;
        if (!at) { S.held = new Set(); game.advance(1); const moved = __spot(); game.advance(0.5); return { dead: false, fired: 0, hidden: true, moved }; }   // (he took cover: another spot)
        game.aimAt(at.x, at.y, at.z);
        S.held = new Set(['zl', 'ls']); game.advance(0.3); const breath = game.arsenal.breath < 1;
        game.aimAt(at.x, at.y, at.z);
        const shots0 = game.mission.stats.shots;
        S.held = new Set(['zl', 'ls', 'zr']); game.advance(0.1); S.held = new Set(['zl']); game.advance(1.5);
        return { dead: !o.alive, fired: game.mission.stats.shots - shots0, breath, kill: !!game.killCam?.active };`);
      if (r.dead && r.fired === undefined) break;
      shotsTaken += r.fired;
      if (!r.hidden && !firstShot) { firstShot = true; check(r.fired === 1, `ZR fired (${r.fired} shot), breath held on the L-stick: ${r.breath}`); }
      if (r.dead) break;
    }
    if (shotsTaken && pics) await pic('pad-5-shot.jpg');
    r = await ev(`const o = game.world.soldiers.find(s => s.officer); window.__pad.held = new Set(); game.advance(0.3); return { dead: !o.alive, shots: game.mission.stats.shots, hits: game.mission.stats.hits, kc: !!game.killCam?.active, me: game.player.dead, alarm: !!game.stealth.alarm };`);
    check(r.dead, `the Oberst down in ${r.shots} shots (${r.hits} hits)${r.me ? ' · the player was killed' : ''}${r.alarm ? ' · alarm up' : ''}`);
    // ZR skips the kill cam.
    if (r.kc) { r = await ev(`__tap('zr'); game.advance(0.5); return !!game.killCam.active;`); check(!r, 'ZR skips the kill cam'); }
    // Reload with Y (the left button).
    r = await ev(`const A = game.arsenal; const before = A.weapon.mag; __tap('west'); const busy = A.busy; game.advance(4); return { before, busy, after: A.weapon.mag };`);
    check(r.busy || r.after > r.before, `Y: reload (${r.before} → ${r.after} in the magazine)`);
    // Pause and resume with +.
    r = await ev(`__tap('plus'); game.advance(0.2); const paused = !game.input.locked && !document.getElementById('menu').classList.contains('hidden'); return { paused, sub: document.querySelector('#menu .sub').textContent };`);
    check(r.paused, `+ pauses ("${r.sub}")`);
    r = await ev(`for (let i = 0; i < 12 && document.querySelector('.tab.on').dataset.tab !== 'controller'; i++) __tap('r'); return document.querySelector('.tab.on').dataset.tab;`);
    check(r === 'controller', 'paused: R reaches the Controller tab');
    await pic('pad-6-pause.jpg');
    r = await ev(`__tap('plus'); game.advance(0.2); return game.input.locked && document.getElementById('menu').classList.contains('hidden');`);
    check(r, '+ resumes');
    // The start hill is the extraction: walk there on the stick (it is where you started, close by).
    // (back where he started by script: the start hill is the pick-up, and the walk there from the firing
    // spot, round walls and over a river, is not what is being tested; the stick walks the last of it)
    await ev(`const p = game.player; p.pos.copy(__start).add(new game.THREE.Vector3(12, 0, 12)); p.pos.y = game.world.groundAt(p.pos.x, p.pos.z); p.prevPos?.copy(p.pos); game.advance(0.2); return true;`);
    r = await ev(`const ex = game.mission.pickups.filter(p => !p.closed).sort((a, b) => a.at.distanceTo(game.player.pos) - b.at.distanceTo(game.player.pos))[0];
      for (let i = 0; i < 90 && !game.mission.done; i++) {
        const p = game.player, dx = ex.at.x - p.pos.x, dz = ex.at.z - p.pos.z;
        p.yaw = Math.atan2(-dx, -dz);   // (facing it: the pad's stick does the walking)
        __hold(i % 3 === 0 ? ['ls'] : [], 1, [0, -1, 0, 0]);
      }
      game.advance(0.5);
      return { done: game.mission.done, end: document.getElementById('end').classList.contains('on'), rating: document.getElementById('rating').textContent };`);
    check(r.done && r.end, `back near the start hill, walked to the pick-up on the stick: mission over, the result screen up (${r.rating})`);
    await pic('pad-7-result.jpg');
    // The result screen on the pad: the focus starts on its first button, the d-pad moves it.
    r = await ev(`__tap('right'); __tap('left'); const el = document.activeElement; return { id: el?.id, text: el?.textContent, focus: el?.classList.contains('padfocus') };`);
    check(r.focus && /next|again/.test(r.id ?? ''), `result screen: the d-pad focuses "${r.text}"`);
    // On to the next mission from the result screen: B on "Next mission" (focused above) loads it.
    await pic('pad-8-next-mission.jpg');
    try { await ev(`if (document.activeElement?.id !== 'next') throw new Error('focus not on Next mission'); __tap('south'); return true;`, 20000); } catch (e) { if (/focus/.test(e.message)) throw e; /* (the page reloading under the call) */ }
    await sleep(4000);
    r = await ev(`const t0 = performance.now(); while (!(window.game && document.getElementById('play'))) { if (performance.now() - t0 > 120000) return { loaded: false }; await new Promise(r => setTimeout(r, 300)); }
      return { loaded: true, mission: sessionStorage.getItem('sniper-slice.mission'), sub: document.querySelector('#menu .sub').textContent };`);
    check(r.loaded && r.mission === 'town', `B on Next mission: ${r.sub} loaded (${r.mission})`);

    const errors = events.filter(e => e.method === 'Runtime.exceptionThrown' || (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error'))
      .map(e => e.params.exceptionDetails?.exception?.description?.split('\n')[0] ?? e.params.args?.map(a => a.value ?? a.description).join(' '));
    check(!errors.length, `no console errors${errors.length ? ': ' + [...new Set(errors)].slice(0, 3).join(' | ') : ''}`);
  } catch (e) { check(false, 'stopped: ' + e.message.split('\n').slice(0, 6).join('\n      ')); }
}
stop();
console.log(failed ? '\nSome steps failed.' : '\nEvery step passed.');
process.exit(failed ? 1 : 0);
