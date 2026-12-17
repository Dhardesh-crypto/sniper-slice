// Watch demo: the game playing itself, in the menu's place, for someone who wants to see it before
// they play. It is the real game on this run's map (the fly-over, then a cut to a firing spot, the
// scope, a held breath, the shot, the kill cam), with its inputs pressed by this script, and it says
// so on screen the whole time ("scripted inputs"). Nothing of it is kept: storage writes are switched
// off for the whole demo (your profile, saves, settings and the campaign stay as they were) and the
// page is reloaded at the end, so the run you then start is a fresh one. Any key, click, touch or pad
// button stops it. main.js offers it only before a mission has started and not on a loaded game.
//
// Stages: fly (the fly-over) → cut (a firing spot found, the player set there, crouched, facing him)
// → look (a moment unscoped) → scope (raised, the aim eased onto his chest) → breath (held) → fire
// (one round; again if he lives, from a new spot if he took cover) → after (the kill cam plays, a
// short beat) → end (a card, then the reload). A minute and a half at most, whatever happens.

const MAX_TIME = 90;          // seconds, from the start of the fly-over
const RANGES = [80, 70, 90, 60, 100, 120, 50, 140, 40, 30, 160];   // m from him: a sniper's shot first, near enough to hit on any ballistics setting
const WAIT = 25;              // s to wait at the start for him to come out where a spot can see him

export class Demo {
  constructor(deps) {
    Object.assign(this, deps);   // { THREE, world, player, arsenal, input, mission, killCam, settings, audio }
    this.on = false;
  }

  // Called from the menu button's click (a user gesture: sound may start). `begin` locks the game
  // into play the way the Play button does; `then` is where main.js goes after the fly-over.
  start(begin) {
    if (this.on) return;
    this.on = true;
    this.stage = 'fly';
    this.t = 0; this.st = 0; this.shots = 0; this.moves = 0;
    blockStorage();
    // (in memory only, storage being off: the X-ray cam on the kill, the rifle in hand)
    this.settings.killCam = 'always';
    if (this.settings.aimMode === 'toggle') this.settings.aimMode = 'hold';
    this.player.damage = () => {};   // (a guard's lucky shot would end the demo before the shot)
    this.label();
    // Real input stops it (the script's own presses never reach these listeners).
    this.stopper = (e) => { if (e.isTrusted) this.stop(); };
    for (const t of ['keydown', 'mousedown', 'touchstart', 'wheel']) addEventListener(t, this.stopper, { capture: true });
    begin();
  }

  // The fly-over has ended (main.js): on to the shot.
  afterFly() { if (this.on) this.go('cut'); }

  go(stage) { this.stage = stage; this.st = 0; }

  // Each frame, after the pad is read and before the game steps: the script's presses for this frame.
  frame(realDt) {
    if (!this.on || this.stage === 'end') return;
    const inp = this.input;
    // A real pad moved or pressed: that's someone who wants to play.
    if (inp.padHeld.size || inp.padMove || inp.padLook) { this.stop(); return; }
    this.t += realDt; this.st += realDt;
    if (this.t > MAX_TIME) { this.finish(); return; }
    if (this.killCam.active) return;
    const o = this.mission.officer;
    if (this.stage === 'fly') return;
    if (!o || (!o.alive && this.stage !== 'after')) { this.release(); this.go('after'); return; }
    switch (this.stage) {
      case 'cut': {
        // (none yet: he's indoors or boxed in by buildings; look again every so often while he walks his round)
        if ((this.seekT = (this.seekT ?? 0) - realDt) > 0) break;
        const stance = this.place(o);
        if (!stance) { this.seekT = 1.5; if (this.st > WAIT) this.finish(); break; }
        this.player.setStance(stance);
        this.ensureRifle();
        this.faceAt(this.target(o), 1);
        this.go('look');
        break;
      }
      case 'look':
        this.faceAt(this.target(o), realDt * 3);
        if (this.st > 1.8) { inp.buttons.add('Mouse2'); this.go('scope'); }
        break;
      case 'scope': {
        const at = this.seen(o, realDt);
        if (at === false) break;
        this.faceAt(at, realDt * 2.5);
        if (this.st > 1.6) { inp.keys.add('ShiftLeft'); this.go('breath'); }
        break;
      }
      case 'breath': {
        const at = this.seen(o, realDt);
        if (at === false) break;
        this.faceAt(at, realDt * 6);
        // A moving man walks out of a round's hit (and the kill cam's): wait a little for him to stand.
        const still = (o.speed ?? 0) < 0.4;
        if (this.st > 0.9 && (still || this.st > 3.2) && this.arsenal.aiming && this.arsenal.cooldown <= 0 && !this.arsenal.busy) {
          this.faceAt(at, 1);
          inp.buttons.add('Mouse0'); inp.pressed.add('Mouse0');
          this.shots++;
          this.go('fire');
        }
        break;
      }
      case 'fire':
        inp.buttons.delete('Mouse0');
        if (this.st > 1.6) {
          if (this.shots >= 5) { this.finish(); break; }
          const w = this.arsenal.weapon;
          if (w && w.mag === 0) { inp.pressed.add('KeyR'); inp.keys.delete('ShiftLeft'); this.go('reload'); }
          else { inp.keys.add('ShiftLeft'); this.go('breath'); }
        }
        break;
      case 'reload':
        if (this.st > 0.5 && !this.arsenal.busy) { inp.keys.add('ShiftLeft'); this.go('breath'); }
        break;
      case 'after':
        if (this.st > 3) this.finish();
        break;
    }
  }

  // The point to aim at: his chest, or his head if only that shows; null if neither does.
  target(o) {
    const T = this.THREE, eye = this.player.eyePosition(1, new T.Vector3());
    const head = o.headPosition(new T.Vector3()), chest = head.clone().add(new T.Vector3(0, -0.3, 0));
    const clear = (p) => { const h = this.world.raycastSegment(eye, p); return !h || h.soldier === o; };
    return clear(chest) ? chest : clear(head) ? head : null;
  }

  // Turn toward a point, a share `k` of the way this frame (1: all the way).
  faceAt(at, k) {
    if (!at) return;
    const eye = this.player.eyePosition(1, new this.THREE.Vector3()), d = at.clone().sub(eye);
    const yaw = Math.atan2(-d.x, -d.z), pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
    const f = Math.min(1, k);
    let dy = yaw - this.player.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.player.yaw += dy * f;
    this.player.pitch += (pitch - this.player.pitch) * f;
  }

  // A firing spot RANGES from him, on dry ground, with a clear line from a scoped eye (crouched
  // first, then standing) to his chest, and no other guard close enough to walk into (30 m, then
  // 18): the player is set there (the demo's one cut). Returns the stance, or null.
  place(o) {
    const T = this.THREE, W = this.world, q = o.root.position;
    const chest = o.headPosition(new T.Vector3()).add(new T.Vector3(0, -0.3, 0));
    const start = this.player.pos, a0 = Math.atan2(start.z - q.z, start.x - q.x);   // (from the side you came in from first)
    const eye = new T.Vector3(), cam = new T.Vector3();
    for (const near of [30, 18]) for (const [stance, up] of [['crouch', 1.2], ['stand', 1.65]]) for (const r of RANGES) for (let k = 0; k < 36; k++) {
      const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 18);
      const x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r, y = W.groundAt(x, z);
      if (!Number.isFinite(y) || W.waterAt(x, z) != null) continue;
      const hit = W.raycastSegment(eye.set(x, y + up, z), chest);
      if (hit && hit.soldier !== o) continue;
      // (and room behind for the over-the-shoulder camera: no trunk or wall filling the picture)
      const back = chest.clone().sub(eye).setY(0).normalize();
      cam.set(x - back.x * 3 - back.z * 0.8, y + up + 0.6, z - back.z * 3 + back.x * 0.8);
      if (W.raycastSegment(eye, cam)) continue;
      if (W.trees?.some(t => Math.hypot(t.x - x, t.z - z) < 4.5)) continue;   // (a tree's crown and leaning trunk aren't in the ray's test)
      if (W.soldiers.some(s => s !== o && s.alive && Math.hypot(s.root.position.x - x, s.root.position.z - z) < near)) continue;
      const p = this.player;
      p.pos.set(x, y, z); p.prevPos?.copy(p.pos);
      return stance;
    }
    return null;
  }

  // Where to aim this frame, or false while he can't be seen. Out of sight for a moment (behind a
  // truck, through a doorway) is waited out on the scope; longer, and the demo goes round to
  // another spot (the clock, MAX_TIME, is what ends it if he never shows).
  seen(o, dt) {
    const at = this.target(o);
    if (at) { this.lostT = 0; return at; }
    if ((this.lostT = (this.lostT ?? 0) + dt) > 3.5) { this.lostT = 0; this.retry(o); }
    return false;
  }

  // He's gone behind cover: lower the rifle and go round to another spot.
  retry() {
    this.release();
    this.moves++;
    this.go('cut');
  }

  ensureRifle() {
    if (this.arsenal.current !== 'rifle') this.input.pressed.add('Digit1');
  }

  release() {
    const inp = this.input;
    for (const c of ['Mouse0', 'Mouse2']) inp.buttons.delete(c);
    inp.keys.delete('ShiftLeft');
  }

  // The label over the picture the whole time, and the card at the end.
  label() {
    const el = this.el = document.createElement('div');
    el.id = 'demo-label';
    el.innerHTML = '<b>DEMO</b><span>The real game, playing itself with scripted inputs</span><span class="k">Any key to play</span>';
    document.body.appendChild(el);
  }

  finish() {
    if (this.stage === 'end') return;
    this.go('end');
    this.release();
    const card = document.createElement('div');
    card.id = 'demo-end';
    card.innerHTML = '<h2>Your turn</h2><p>Same rifle, same guards. Find your own spot, let the noise around you cover the shot, and get back out.</p><p class="k">Back to the menu…</p>';
    document.body.appendChild(card);
    setTimeout(() => this.leave(), 3200);
  }

  stop() {
    if (!this.on) return;
    this.release();
    if (this.stage !== 'end') {
      this.go('end');
      const card = document.createElement('div');
      card.id = 'demo-end';
      card.innerHTML = '<h2>Your turn</h2><p class="k">Back to the menu…</p>';
      document.body.appendChild(card);
    }
    this.leave();
  }

  // A fresh page: the run the demo used is thrown away with everything it touched.
  leave() {
    if (this.left) return;
    this.left = true;
    for (const t of ['keydown', 'mousedown', 'touchstart', 'wheel']) removeEventListener(t, this.stopper, { capture: true });
    try { this.audio.ctx?.suspend(); } catch { /* no sound */ }
    location.reload();
  }
}

// Storage writes off until the page goes: whatever the demo's run does (a kill counted for mastery,
// an autosave, a setting) stays in this page and dies with it.
function blockStorage() {
  const S = globalThis.Storage?.prototype;
  if (!S || S.__demo) return;
  S.__demo = true;
  S.setItem = function () {};
  S.removeItem = function () {};
  S.clear = function () {};
}
