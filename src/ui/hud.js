// HUD: DOM panels for vitals/ammo/wind, a canvas for the scope and binocular masks
// (redrawn only when they change) and a canvas for per-frame markers.
import * as THREE from 'three';
import { fill } from './glyphs.js';

const $ = (id) => document.getElementById(id);
// Text that's mostly the same from frame to frame: written only when it changes, since every
// write makes the browser lay the page out again.
const put = (node, s, prop = 'textContent') => { if (node.dataset.put !== s) { node.dataset.put = s; node[prop] = s; } };

export class Hud {
  constructor() {
    this.overlay = $('overlay');
    this.markers = $('markers');
    this.og = this.overlay.getContext('2d');
    this.mg = this.markers.getContext('2d');
    this.el = {
      crosshair: $('crosshair'), wind: $('wind'), windArrow: $('wind-arrow'), windText: $('wind-text'),
      stance: $('stance'), heart: $('heart'), heartText: $('heart-text'), breath: $('breath'), breathFill: $('breath-fill'),
      ammo: $('ammo'), weapon: $('weapon-name'), mag: $('mag'), zero: $('zero'),
      scopeInfo: $('scope-info'), hitmsg: $('hitmsg'), range: $('range'), debug: $('debug'),
    };
    this.overlayKey = '';
    this.hitMarker = 0;
    this.hitKill = false;
    this.msgT = 0;
    this.debugOn = false;
    this.v = new THREE.Vector3();
    this.resize();
  }

  resize() {
    const dpr = Math.min(devicePixelRatio, 2);
    for (const c of [this.overlay, this.markers]) {
      c.width = innerWidth * dpr;
      c.height = innerHeight * dpr;
    }
    this.dpr = dpr;
    this.overlayKey = '';
    this.compassSize = null;   // (measured again on the next draw)
  }

  message(text, kind = '') {
    this.el.hitmsg.textContent = fill(text);   // ({KEY} tokens: ui/glyphs.js)
    this.el.hitmsg.className = `show ${kind}`;
    this.msgT = 2.2;
  }

  onHit(e) {
    if (e.miss) return;
    if (e.hotspot) { this.hitMarker = 1; this.hitKill = false; return; } // the hotspot posts its own message
    this.hitMarker = 1;
    this.hitKill = e.killed;
    const d = `${Math.round(e.distance)} m`;
    if (e.killed) this.message(e.zone === 'head' ? `HEADSHOT · ${d}` : `KILL · ${d}`, e.zone === 'head' ? 'head' : '');
    else this.message(`${e.zone.toUpperCase()} HIT · ${d}`, 'wound');
  }

  // Sniper Elite-style awareness: an arc around the crosshair for each guard who is
  // noticing you (white → yellow → red, pointing toward him), "?" / "!" over heads,
  // and the sound-masking indicator.
  drawStealth(g, W, H, d, camera, player, world, st, project, mode) {
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).setY(0).normalize();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).normalize();
    const R = (mode === 'none' ? 70 : 120) * d;
    for (const s of world.soldiers) {
      const a = s.aware;
      if (!s.alive || s.range || !a || (a.meter < 0.03 && a.state === 'calm')) continue;
      const to = s.root.position.clone().sub(player.pos).setY(0).normalize();
      const ang = Math.atan2(to.dot(right), to.dot(fwd)); // 0 = straight ahead, clockwise
      const level = a.state === 'alerted' ? 1 : a.meter;
      const color = a.state === 'alerted' ? '255,60,45' : a.state === 'suspicious' ? '255,200,70' : '255,255,255';
      g.strokeStyle = `rgba(${color},${0.35 + 0.65 * level})`;
      g.lineWidth = (3 + 4 * level) * d;
      g.beginPath();
      g.arc(W / 2, H / 2, R, ang - Math.PI / 2 - 0.16, ang - Math.PI / 2 + 0.16);
      g.stroke();
      // ? or ! over the guard when you can see him.
      if (a.state !== 'calm' && s !== world.alarmRunner?.s) {   // (the alarm runner has his own mark)
        const p = project(s.headPosition());
        if (p && p.x > 0 && p.x < W && p.y > 0 && p.y < H) {
          g.font = `bold ${(a.state === 'alerted' ? 22 : 18) * d}px "Helvetica Neue", Arial, sans-serif`;
          g.textAlign = 'center';
          g.fillStyle = `rgb(${color})`;
          g.strokeStyle = 'rgba(0,0,0,0.7)';
          g.lineWidth = 3 * d;
          const mark = a.state === 'alerted' ? '!' : '?';
          g.strokeText(mark, p.x, p.y - 22 * d);
          g.fillText(mark, p.x, p.y - 22 * d);
        }
      }
    }
    // Masking indicator under the wind readout.
    const el = this.el.mask ?? (this.el.mask = document.getElementById('mask'));
    const names = { generator: 'GENERATOR', plane: 'AIRCRAFT', artillery: 'ARTILLERY', thunder: 'THUNDER' };
    if (st.mask.amount > 0.5) {
      put(el, `SOUND MASKED · ${names[st.mask.source] ?? String(st.mask.source).toUpperCase()}`);
      el.className = 'on';
    } else if (st.upcoming && st.upcoming.in < 6 && st.upcoming.in > 0) {
      put(el, st.upcoming.kind === 'plane' ? 'AIRCRAFT APPROACHING' : 'ARTILLERY INCOMING');
      el.className = 'soon';
    } else el.className = '';
    // Overall state
    const banner = this.el.banner ?? (this.el.banner = document.getElementById('alertstate'));
    const state = st.alarm ? 'ALARM' : st.worst === 'alerted' ? 'ENEMIES ALERTED' : st.worst === 'suspicious' ? 'SUSPICIOUS' : '';
    const guise = this.disguise?.status();
    put(banner, guise ? (state ? `${state} · ${guise}` : guise) : state);
    banner.className = st.alarm ? 'alarm' : st.worst;
  }

  // The scope's reticle, with true mil spacing for the current magnification.
  drawScope(fovDeg) {
    const g = this.og, W = this.overlay.width, H = this.overlay.height;
    g.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.47, far = W / 2;   // (the dark edge is fx/scopeview.js's)

    const pxPerMil = (H / 2) / Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2) / 1000;
    const thin = Math.max(1, this.dpr * 0.9), thick = R * 0.02;
    g.strokeStyle = '#0a0a0a';
    g.fillStyle = '#0a0a0a';
    g.lineWidth = thin;
    // Fine crosshair
    g.beginPath();
    g.moveTo(cx - far, cy); g.lineTo(cx + far, cy);
    g.moveTo(cx, 0); g.lineTo(cx, H);
    g.stroke();
    // Heavy posts from the edge (German-style), stopping short of the centre.
    const gap = Math.max(pxPerMil * 10.5, R * 0.62);
    g.fillRect(cx - far, cy - thick / 2, far - gap, thick);
    g.fillRect(cx + gap, cy - thick / 2, far - gap, thick);
    g.fillRect(cx - thick / 2, cy + gap, thick, Math.max(0, H / 2 - gap));
    // Mil dots: windage left/right, holdover below.
    const dot = Math.max(1.5, Math.min(pxPerMil * 0.18, 4 * this.dpr));
    const dots = (x, y) => { g.beginPath(); g.arc(x, y, dot, 0, Math.PI * 2); g.fill(); };
    for (let m = 1; m <= 10; m++) {
      const d = m * pxPerMil;
      if (d > gap - dot) break;
      dots(cx - d, cy); dots(cx + d, cy); dots(cx, cy + d);
      if (m <= 4) dots(cx, cy - d);
      if (m % 5 === 0) { // longer ticks every 5 mils
        g.fillRect(cx - d - thin, cy - dot * 3, thin * 2, dot * 6);
        g.fillRect(cx + d - thin, cy - dot * 3, thin * 2, dot * 6);
        g.fillRect(cx - dot * 3, cy + d - thin, dot * 6, thin * 2);
      }
    }
  }

  drawBinoculars(fovDeg) {
    const g = this.og, W = this.overlay.width, H = this.overlay.height;
    g.clearRect(0, 0, W, H);
    const R = Math.min(W * 0.3, H * 0.46), cy = H / 2, off = R * 0.62;
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'destination-out'; // cut both lenses out of the black
    for (const x of [W / 2 - off, W / 2 + off]) {
      g.beginPath(); g.arc(x, cy, R, 0, Math.PI * 2); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    const pxPerMil = (H / 2) / Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2) / 1000;
    g.strokeStyle = 'rgba(10,10,10,0.8)';
    g.lineWidth = Math.max(1, this.dpr);
    g.beginPath();
    g.moveTo(W / 2 - pxPerMil * 40, cy); g.lineTo(W / 2 + pxPerMil * 40, cy);
    for (let m = -40; m <= 40; m += 5) {
      const len = m % 10 === 0 ? 8 : 4;
      g.moveTo(W / 2 + m * pxPerMil, cy - len * this.dpr); g.lineTo(W / 2 + m * pxPerMil, cy);
    }
    g.moveTo(W / 2, cy - pxPerMil * 6); g.lineTo(W / 2, cy + pxPerMil * 6);
    g.stroke();
  }

  // Objectives: shown on the map (M), and for a few seconds over the game when one is added or
  // done (rebuilt only when they change).
  drawObjectives(mission) {
    const el = this.el.objectives ?? (this.el.objectives = document.getElementById('objectives'));
    const key = mission.objectives.map(o => `${o.id}${o.done}${o.hidden}${o.failed}`).join();
    if (key === this.objKey) return;
    const fresh = this.objKey ? mission.objectives.filter(o => !o.hidden && !this.objKey.includes(`${o.id}${o.done}false`)) : [];
    this.objKey = key;
    if (fresh.length) {
      el.classList.add('flash');
      clearTimeout(this.objFlash);
      this.objFlash = setTimeout(() => el.classList.remove('flash'), 6500);
    }
    el.innerHTML = `<h3>${(mission.title ?? 'Operation Vineyard').toUpperCase()}</h3>` + mission.objectives.filter(o => !o.hidden).map(o =>
      `<div class="${o.optional ? 'optional' : ''} ${o.done ? 'done' : ''} ${fresh.includes(o) ? 'new' : ''}">${o.done ? '✓' : o.optional ? '◇' : '◆'} ${o.text}${o.optional ? ' <small>(optional)</small>' : ''}</div>`).join('');
    // The map's Objectives tab: the same, the musts first, then the optional ones and side jobs.
    const side = this.el.mapObj ?? (this.el.mapObj = document.getElementById('mapside-obj'));
    if (side) {
      const shown = mission.objectives.filter(o => !o.hidden), row = o =>
        `<div class="o ${o.optional ? 'optional' : ''} ${o.done ? 'done' : ''} ${o.failed ? 'failed' : ''}">${o.done ? '✓' : o.failed ? '✗' : o.optional ? '◇' : '◆'} ${o.text}</div>`;
      const must = shown.filter(o => !o.optional), opt = shown.filter(o => o.optional);
      side.innerHTML = `<h3>${(mission.title ?? 'Operation Vineyard').toUpperCase()} · ${shown.filter(o => o.done).length} / ${shown.length} DONE</h3>` + must.map(row).join('') +
        (opt.length ? `<h3 style="margin-top:12px">OPTIONAL</h3>` + opt.map(row).join('') : '');
    }
  }

  // Compass strip: heading ticks, and markers for objectives, the waypoint and tagged enemies.
  drawCompass(player, marks) {
    const c = this.el.compass ?? (this.el.compass = document.getElementById('compass'));
    // (its size read once per resize: reading it every frame forces a layout every frame)
    if (!this.compassSize && c.clientWidth) this.compassSize = [c.clientWidth, c.clientHeight];
    const d = this.dpr, [cw, ch] = this.compassSize ?? [0, 0], W = cw * d, H = ch * d;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    const heading = -player.yaw;                    // 0 = north (-z), clockwise toward east (+x)
    const span = Math.PI * 0.75;                    // visible arc
    const xOf = (bearing) => {
      const a = Math.atan2(Math.sin(bearing - heading), Math.cos(bearing - heading));
      return Math.abs(a) > span / 2 ? null : W / 2 + (a / (span / 2)) * (W / 2 - 10 * d);
    };
    const grad = g.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(0.5, 'rgba(0,0,0,0.35)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    for (let i = 0; i < 24; i++) {
      const x = xOf((i / 24) * Math.PI * 2);
      if (x === null) continue;
      const major = i % 3 === 0;
      g.fillStyle = i === 0 ? '#ffcf6a' : 'rgba(242,237,225,0.85)';
      if (major) { g.font = `${(i % 6 === 0 ? 12 : 10) * d}px "Helvetica Neue", Arial, sans-serif`; g.fillText(names[i / 3], x, H * 0.38); }
      else g.fillRect(x - 0.5 * d, H * 0.3, 1 * d, H * 0.18);
    }
    g.fillStyle = 'rgba(242,237,225,0.9)';
    g.fillRect(W / 2 - 0.75 * d, H * 0.66, 1.5 * d, H * 0.3);
    const COLORS = { target: '#ffcf6a', radio: '#8fd0ff', extract: '#8fe08a', papers: '#d9b3ff', tank: '#ff8a5a', waypoint: '#ffe28a', enemy: '#ff4a3d', weakspot: '#ff9a3c' };
    for (const m of marks) {
      const x = xOf(Math.atan2(m.pos.x - player.pos.x, -(m.pos.z - player.pos.z)));
      if (x === null) continue;
      g.fillStyle = COLORS[m.kind];
      g.beginPath();
      const y = H * 0.8, r = (m.kind === 'enemy' ? 3 : 5) * d;
      if (m.kind === 'enemy') g.arc(x, y, r, 0, Math.PI * 2);
      else if (m.kind === 'weakspot') { g.moveTo(x, y - r); g.lineTo(x + r, y + r); g.lineTo(x - r, y + r); }
      else { g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); }
      g.fill();
    }
  }

  update(dt, { camera, player, arsenal, world, fps, search, waypoint, stealth, mission, hotspots, res, items, glass }) {
    const a = arsenal.hudState();
    const el = this.el;

    // Overlay masks
    const mode = a.binoc > 0.6 ? 'binoc' : (a.weapon === 'rifle' && (a.scoped || glass)) ? 'scope' : 'none';
    const key = `${mode}:${mode === 'binoc' ? a.binocFov : a.zoomFov}:${this.overlay.width}x${this.overlay.height}`;
    if (key !== this.overlayKey) {
      this.overlayKey = key;
      if (mode === 'scope') this.drawScope(a.zoomFov);
      else if (mode === 'binoc') this.drawBinoculars(a.binocFov);
      else this.og.clearRect(0, 0, this.overlay.width, this.overlay.height);
    }
    // Scope jolts on recoil (only then: the reticle must stay on the bullet's line otherwise).
    const kick = arsenal.viewKick;
    // While the eye is still moving in (glass), the reticle is cut to the glass and moves with it.
    const moving = mode === 'scope' && glass;
    this.overlay.style.clipPath = moving ? `circle(${glass.r.toFixed(1)}px at 50% 50%)` : '';
    this.overlay.style.transform = moving ? `translate(${(glass.x - innerWidth / 2).toFixed(1)}px, ${(glass.y - innerHeight / 2).toFixed(1)}px)`
      : mode === 'scope' && kick > 0.01 ? `translate(0px, ${(kick * 40).toFixed(1)}px) scale(${1 + kick * 0.04})` : '';
    this.markers.style.opacity = moving ? 0 : 1;   // (labels belong to one view or the other)

    el.crosshair.style.opacity = mode === 'none' && !player.sprinting ? 0.85 : 0;
    el.crosshair.classList.toggle('lethal', mode === 'none' && a.weapon === 'pistol' && a.lethal);   // a killing shot
    el.scopeInfo.style.opacity = mode === 'none' ? 0 : 1;
    if (mode === 'scope') put(el.scopeInfo, `${a.zoomName}   ZERO ${a.zero} m${a.autoZero ? ' (AUTO)' : ''}${(stealth?.glint?.lens ?? 0) > 0.25 ? '   ✷ SUN ON THE LENS' : ''}`);
    else if (mode === 'binoc') put(el.scopeInfo, `${a.binocZoomName}   BINOCULARS${this.airwar ? (this.airwar.strikesLeft > 0 ? `   ${fill('{G}')} · CALL AN AIR STRIKE (${this.airwar.strikesLeft})` : '   NO STRIKES LEFT') : ''}`);
    el.range.style.opacity = mode === 'binoc' ? 1 : 0;
    if (mode === 'binoc') put(el.range, a.range ? `${Math.round(a.range)} m` : '— m');

    // Wind relative to where you face: up = blowing away from you, right = to your right.
    const fwdX = -Math.sin(player.yaw), fwdZ = -Math.cos(player.yaw);
    const rgtX = Math.cos(player.yaw), rgtZ = -Math.sin(player.yaw);
    const wv = world.wind;
    const ang = Math.atan2(wv.x * rgtX + wv.z * rgtZ, wv.x * fwdX + wv.z * fwdZ);
    el.windArrow.style.transform = `rotate(${THREE.MathUtils.radToDeg(ang).toFixed(1)}deg)`;
    put(el.windText, `${world.windSpeed.toFixed(1)} m/s`);

    put(el.stance, player.stance.toUpperCase());
    // Concealment in tall grass: an icon over the stance and a faint green edge to the view.
    const cc = el.conceal ?? (el.conceal = document.getElementById('conceal'));
    const edge = el.hiddenEdge ?? (el.hiddenEdge = document.getElementById('hidden-edge'));
    const concealed = !!stealth?.concealed && !player.dead, partial = !!stealth?.inGrass && !concealed && !player.dead;
    cc.className = concealed ? 'on' : partial ? 'partial' : '';
    const text = concealed ? 'CONCEALED' : partial ? 'IN TALL GRASS · CROUCH TO HIDE' : '';
    if (cc.lastChild.textContent !== text && text) cc.lastChild.textContent = text;
    edge.classList.toggle('on', concealed && mode === 'none');
    // Health and the red edge when hit.
    const hb = el.health ?? (el.health = document.getElementById('health'));
    hb.firstElementChild.style.width = `${player.health.toFixed(1)}%`;
    hb.classList.toggle('low', player.health < 35);
    const hurt = el.hurt ?? (el.hurt = document.getElementById('hurt'));
    hurt.style.opacity = String(Math.max(player.dead ? 0.9 : 0, Math.max(0, 1 - player.hurtT / 0.9), player.health < 35 ? 0.35 : 0));
    const sup = el.suppress ?? (el.suppress = document.getElementById('suppress'));
    if (sup) sup.style.opacity = String(player.dead ? 0 : Math.min(0.85, (player.suppress ?? 0) * 0.85));   // under fire: sight closes in
    put(el.heartText, String(Math.round(player.heartRate)));
    el.heart.style.animationDuration = `${(60 / player.heartRate).toFixed(3)}s`;
    el.breath.style.opacity = a.scoped ? 1 : 0;
    el.breathFill.style.width = `${(a.breath * 100).toFixed(1)}%`;
    el.breath.classList.toggle('holding', a.holding);
    el.breath.classList.toggle('exhausted', a.exhausted);

    put(el.weapon, a.quick ? 'QUICK RELOAD' : a.reloading ? 'RELOADING… R IN THE MARK: QUICK' : a.name);
    // The reload bar: how far along, and the window where R gives a quick reload.
    const rb = el.reloadBar ?? (el.reloadBar = document.getElementById('reloadbar'));
    if (rb) {
      rb.classList.toggle('on', !!a.reload);
      if (a.reload) {
        rb.firstElementChild.style.left = `${(a.reload.win * 100).toFixed(1)}%`;
        rb.firstElementChild.style.width = `${(a.reload.w * 100).toFixed(1)}%`;
        rb.firstElementChild.classList.toggle('used', a.reload.tried);
        rb.lastElementChild.style.width = `${(a.reload.p * 100).toFixed(1)}%`;
      }
    }
    // The item in hand (Q to change, G to use).
    if (items) {
      const box = el.item ?? (el.item = document.getElementById('item'));
      const key = `${items.name}|${items.count}|${items.charges}|${fill('{Q}')}`;   // (redrawn when the device changes)
      if (box.dataset.key !== key) {
        box.dataset.key = key;
        box.querySelector('b').textContent = items.name;
        box.querySelector('span').textContent = items.count == null ? '' : `×${items.count}`;
        box.querySelector('small').textContent = fill(`{Q} change · {G} use${items.charges ? ` · {K} detonate (${items.charges})` : ''}`);
      }
    }
    put(el.mag, `${a.mag}<span>/ ${a.reserve}</span>`, 'innerHTML');
    put(el.zero, a.zero ? `ZERO ${a.zero} m` : '');

    if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0) el.hitmsg.className = ''; }

    // Per-frame markers
    const g = this.mg, W = this.markers.width, H = this.markers.height, d = this.dpr;
    g.clearRect(0, 0, W, H);
    const project = (p) => {
      this.v.copy(p).project(camera);
      if (this.v.z > 1) return null;
      return { x: (this.v.x * 0.5 + 0.5) * W, y: (-this.v.y * 0.5 + 0.5) * H };
    };
    if (arsenal.prediction) {
      const s = project(arsenal.prediction);
      if (s) {
        g.save();
        g.translate(s.x, s.y);
        g.rotate(Math.PI / 4);
        g.strokeStyle = '#ff3b2f';
        g.lineWidth = 2 * d;
        g.strokeRect(-5 * d, -5 * d, 10 * d, 10 * d);
        g.restore();
      }
    }
    g.font = `${11 * d}px "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'center';
    for (const s of world.soldiers) {
      if (!s.tagged || !s.alive) continue;
      const p = project(s.headPosition());
      if (!p) continue;
      g.fillStyle = '#ff4a3d';
      g.beginPath();
      g.moveTo(p.x, p.y); g.lineTo(p.x - 6 * d, p.y - 10 * d); g.lineTo(p.x + 6 * d, p.y - 10 * d);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fillText(`${Math.round(camera.position.distanceTo(s.root.position))} m`, p.x, p.y - 14 * d);
    }
    // The man running for the alarm: a pulsing red siren mark over him, seen through walls and kept
    // on the edge of the screen when he's off it (kill him before he gets there), with a ring that
    // fills while he's at the post working the switch.
    const run = world.alarmRunner;
    if (run) {
      const h = run.s.headPosition(this.v5 ?? (this.v5 = new THREE.Vector3()));
      h.y += 0.55;
      this.v.copy(h).project(camera);
      let x = (this.v.x * 0.5 + 0.5) * W, y = (-this.v.y * 0.5 + 0.5) * H;
      const behind = this.v.z > 1, m = 34 * d;
      if (behind) { x = W - x; y = H - m; }
      const off = behind || x < m || x > W - m || y < m || y > H - m;
      x = THREE.MathUtils.clamp(x, m, W - m); y = THREE.MathUtils.clamp(y, m, H - m);
      const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 120), r = 11 * d;
      g.fillStyle = `rgba(200,30,20,${0.85 * pulse})`;
      g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2 * d;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke();
      // (a siren horn: a bell mouth on a short stem)
      g.fillStyle = '#fff';
      g.beginPath(); g.moveTo(x - 5 * d, y + 3 * d); g.lineTo(x - 2 * d, y - 5 * d); g.lineTo(x + 2 * d, y - 5 * d); g.lineTo(x + 5 * d, y + 3 * d); g.closePath(); g.fill();
      g.fillRect(x - 6 * d, y + 3.5 * d, 12 * d, 2 * d);
      if (run.progress > 0) {
        g.strokeStyle = '#ffd34a'; g.lineWidth = 3 * d;
        g.beginPath(); g.arc(x, y, r + 4 * d, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, run.progress)); g.stroke();
      }
      g.font = `bold ${11 * d}px "Helvetica Neue", Arial, sans-serif`;
      g.textAlign = 'center';
      const label = run.progress > 0 ? 'SOUNDING THE ALARM' : off ? `ALARM RUNNER · ${Math.round(camera.position.distanceTo(run.s.root.position))} m` : 'ALARM RUNNER';
      g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = 3 * d;
      g.strokeText(label, x, y - r - 7 * d);
      g.fillStyle = 'rgba(255,90,70,0.95)';
      g.fillText(label, x, y - r - 7 * d);
      g.font = `${11 * d}px "Helvetica Neue", Arial, sans-serif`;
    }
    // Tagged weak spots: an orange warning triangle with what it is and how many hits it takes.
    for (const h of hotspots?.tagged() ?? []) {
      const c = h.center(this.v4 ?? (this.v4 = new THREE.Vector3()));
      const sp = project(c);
      if (!sp) continue;
      const r = 7 * d;
      g.fillStyle = 'rgba(255,154,60,0.92)';
      g.beginPath(); g.moveTo(sp.x, sp.y - r); g.lineTo(sp.x + r, sp.y + r * 0.8); g.lineTo(sp.x - r, sp.y + r * 0.8); g.fill();
      g.fillStyle = '#1a1208'; g.fillText('!', sp.x, sp.y + r * 0.55);
      g.fillStyle = 'rgba(255,190,120,0.95)';
      g.fillText(h.label(), sp.x, sp.y - r - 5 * d);
    }
    // Objectives: diamonds in the world with a name and distance.
    if (mission) {
      const COLORS = { target: '255,207,106', radio: '143,208,255', extract: '143,224,138', papers: '217,179,255', tank: '255,138,90' };
      const list = mission.markers();
      for (const m of list) {
        const at = (this.v3 ?? (this.v3 = new THREE.Vector3())).copy(m.pos); at.y += m.height;
        const sp = project(at);
        if (!sp) continue;
        const dist = Math.round(Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z));
        if (dist < 4 && m.kind !== 'extract') continue;
        g.save();
        g.translate(sp.x, sp.y);
        g.fillStyle = `rgba(${COLORS[m.kind]},0.9)`;
        g.rotate(Math.PI / 4); g.fillRect(-5 * d, -5 * d, 10 * d, 10 * d);
        g.restore();
        g.fillStyle = `rgba(${COLORS[m.kind]},0.95)`;
        g.fillText(`${m.label} · ${dist} m`, sp.x, sp.y - 13 * d);
      }
      this.drawObjectives(mission);
      const marks = [...list];   // (a copy: the mission keeps its list for the rest of the frame)
      if (waypoint) marks.push({ pos: waypoint, kind: 'waypoint' });
      for (const s of world.soldiers) if (s.tagged && s.alive && !s.officer) marks.push({ pos: s.root.position, kind: 'enemy' });
      for (const h of hotspots?.tagged() ?? []) marks.push({ pos: h.center(), kind: 'weakspot' });
      this.drawCompass(player, marks);
    }
    // A throw being aimed: how far off it lands, over the ring at the end of the arc.
    if (items?.landing) {
      const at = (this.v5 ?? (this.v5 = new THREE.Vector3())).copy(items.landing.at); at.y += 0.5;
      const sp = project(at);
      if (sp) {
        g.font = `bold ${13 * d}px "Helvetica Neue", Arial, sans-serif`;
        g.textAlign = 'center';
        g.lineWidth = 3 * d; g.strokeStyle = 'rgba(0,0,0,0.65)';
        const text = `${Math.round(items.landing.distance)} m`;
        g.strokeText(text, sp.x, sp.y - 8 * d);
        g.fillStyle = items.landing.blocked ? '#ff6a5c' : '#ffffff';
        g.fillText(text, sp.x, sp.y - 8 * d);
        g.font = `${11 * d}px "Helvetica Neue", Arial, sans-serif`;
      }
    }
    // Your last shot: a tick over every man who heard it, and how many, for a moment. Any word
    // from the counter-fire goes with it. A grenade coming at you is marked.
    const shot = stealth?.lastShot, shotAge = shot ? stealth.time - shot.t : 9;
    if (shotAge < 2.5) {
      const fade = Math.min(1, (2.5 - shotAge) / 0.8);
      g.textAlign = 'center';
      g.fillStyle = `rgba(255,120,90,${0.95 * fade})`;
      for (const s of shot.heard ?? []) {
        if (!s.alive) continue;
        const sp = project((this.v5 ?? (this.v5 = new THREE.Vector3())).copy(s.root.position).setY(s.root.position.y + 2.15));
        if (sp && sp.x > 0 && sp.x < W && sp.y > 0 && sp.y < H) { g.beginPath(); g.moveTo(sp.x - 5 * d, sp.y - 8 * d); g.lineTo(sp.x + 5 * d, sp.y - 8 * d); g.lineTo(sp.x, sp.y); g.fill(); }
      }
      const n = shot.heard?.length ?? 0;
      g.font = `600 ${12 * d}px "Helvetica Neue", Arial, sans-serif`;
      g.fillStyle = n ? `rgba(255,150,120,${fade})` : `rgba(190,230,190,${fade})`;
      g.fillText(`${n ? `HEARD BY ${n}` : 'NOBODY HEARD THAT'}${shot.note ? ` · ${shot.note}` : ''}`, W / 2, H * 0.68);
      g.font = `${11 * d}px "Helvetica Neue", Arial, sans-serif`;
    }
    for (const n of this.grenades?.() ?? []) {
      const sp = project(n.pos);
      if (!sp) continue;
      g.font = `bold ${13 * d}px "Helvetica Neue", Arial, sans-serif`;
      g.textAlign = 'center';
      g.fillStyle = '#ff5a48';
      g.fillText('▼ GRENADE', sp.x, sp.y - 12 * d);
      g.font = `${11 * d}px "Helvetica Neue", Arial, sans-serif`;
    }
    // Waypoint: a marker in the world with its distance.
    if (waypoint) {
      const wp = this.v2 ?? (this.v2 = new THREE.Vector3());
      wp.set(waypoint.x, world.groundAt(waypoint.x, waypoint.z) + 2.5, waypoint.z);
      const sp = project(wp);
      if (sp) {
        g.save();
        g.translate(sp.x, sp.y);
        g.strokeStyle = '#ffe28a'; g.lineWidth = 2 * d;
        g.rotate(Math.PI / 4); g.strokeRect(-6 * d, -6 * d, 12 * d, 12 * d);
        g.restore();
        g.fillStyle = 'rgba(255,226,138,0.95)';
        g.fillText(`${Math.round(Math.hypot(waypoint.x - player.pos.x, waypoint.z - player.pos.z))} m`, sp.x, sp.y - 14 * d);
      }
    }
    if (a.tagProgress > 0 && a.tagProgress < 1) {
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 2 * d;
      g.beginPath();
      g.arc(W / 2, H / 2, 16 * d, -Math.PI / 2, -Math.PI / 2 + a.tagProgress * Math.PI * 2);
      g.stroke();
    }
    if (this.hitMarker > 0) {
      this.hitMarker = Math.max(0, this.hitMarker - dt * (this.hitKill ? 1.4 : 2.5));
      const pop = 1 + 0.5 * Math.max(0, this.hitMarker - 0.8) / 0.2; // starts big, snaps in
      g.strokeStyle = this.hitKill ? `rgba(255,60,40,${this.hitMarker})` : `rgba(255,255,255,${this.hitMarker})`;
      g.lineWidth = (this.hitKill ? 4 : 3) * d;
      const r0 = 8 * d * pop, r1 = (this.hitKill ? 24 : 18) * d * pop;
      g.beginPath();
      for (const [sx2, sy2] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        g.moveTo(W / 2 + sx2 * r0, H / 2 + sy2 * r0); g.lineTo(W / 2 + sx2 * r1, H / 2 + sy2 * r1);
      }
      g.stroke();
    }

    if (stealth) this.drawStealth(g, W, H, d, camera, player, world, stealth, project, mode);

    // Search prompt over a body.
    const pr = document.getElementById('prompt');
    pr.classList.toggle('show', !!search && mode === 'none');
    if (search) {
      put(pr.querySelector('span'), search.label);
      pr.querySelector('#prompt-ring').style.strokeDashoffset = String(94.25 * (1 - search.progress));
    }

    if (this.debugOn) {
      const p = player.pos;
      el.debug.textContent = `${fps.toFixed(0)} fps · res ×${(res ?? 0).toFixed(2)} · pos ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)} · ` +
        `HR ${player.heartRate.toFixed(0)} · wind ${world.wind.x.toFixed(1)},${world.wind.z.toFixed(1)} · ` +
        `bullets ${arsenal.bullets.length} · grass ${world.tuftCount} · stats ${JSON.stringify(mission?.stats)}`;
    }
    el.debug.style.display = this.debugOn ? 'block' : 'none';
  }
}
