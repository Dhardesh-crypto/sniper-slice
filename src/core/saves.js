// Saving and loading the mission. Slots: three manual ones (pause menu; not while guards are
// fighting you, as in SE5), an autosave at each objective, and a quick save (F5 anywhere,
// F9 loads it). A save is a versioned JSON snapshot in localStorage.
// Loading reloads the page and rebuilds the world from the snapshot after it's built: the
// same compound, then every soldier, body, wreck, trap, objective and timer put back.
import * as THREE from 'three';
import { bodyPose } from '../world/ragdoll.js';
import { noteContract } from '../missions/campaign.js';

const PREFIX = 'sniper-slice.save.';
const PENDING = 'sniper-slice.pendingLoad';
export const VERSION = 1;
export const SLOTS = ['1', '2', '3', 'auto', 'quick', 'contract'];   // (contract: a contract's own checkpoint, so it never writes over the campaign's)
// A slot's save, or null if it's missing, unreadable or from another version. (Also read by
// run.js before the world exists, for the seed of a save that's about to load.)
export function readSlot(slot) {
  try { const d = slot && JSON.parse(localStorage.getItem(PREFIX + slot) || 'null'); return d && d.version === VERSION ? d : null; }
  catch { return null; }
}
// The slot load() left a note for before the reload, if any.
export function pendingSlot() { try { return sessionStorage.getItem(PENDING); } catch { return null; } }
const v3 = (v) => v ? [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)] : null;
const toV = (a) => a ? new THREE.Vector3().fromArray(a) : null;

export class Saves {
  constructor(game) {
    this.g = game; // { world, player, arsenal, items, stealth, masking, ai, hotspots, tank, explosions, mission, search, mapView, hud }
  }

  // ---- what may be saved ----
  inCombat() { return this.g.ai.guards().some(s => s.brain.mode === 'combat' || s.brain.mode === 'alarm'); }
  canSave(slot) {
    const { player, mission } = this.g;
    if (player.dead) return 'You are dead';
    if (mission.done) return 'The mission is over';
    if (this.g.contract && slot !== 'contract') return 'A contract keeps its checkpoints only';
    if (player.climb || player.locked || player.carrying) return 'Not while climbing, dragging or in a takedown';
    if (slot !== 'quick' && slot !== 'auto' && slot !== 'contract' && this.inCombat()) return 'Not while guards are fighting you';
    return null;
  }

  // ---- slots ----
  read(slot) { return readSlot(slot); }
  list() { return SLOTS.map(slot => ({ slot, save: this.read(slot) })); }

  save(slot) {
    const why = this.canSave(slot);
    if (why) return { ok: false, why };
    try {
      const data = this.snapshot();
      const json = JSON.stringify(data);    // fully built before anything is written
      localStorage.setItem(PREFIX + slot, json);
      return { ok: true };
    } catch (e) {
      return { ok: false, why: e?.name === 'QuotaExceededError' ? 'Browser storage is full' : 'Could not save' };
    }
  }

  // Loading = reload with a note, then apply() once the world is built.
  load(slot) {
    const data = this.read(slot);
    if (!data) return false;
    // Going back to a contract's checkpoint is counted, in the checkpoint itself (core/contract.js).
    if (data.contract && data.mission?.stats) {
      data.mission.stats.reloads = (data.mission.stats.reloads ?? 0) + 1;
      try { localStorage.setItem(PREFIX + slot, JSON.stringify(data)); } catch { /* storage full: not counted */ }
    }
    try {
      sessionStorage.setItem(PENDING, slot);
      noteContract(data.contract ?? null);
      // The page rebuilds that mission's map. (Saves from one build stored the id as `mission`,
      // overwriting the objectives: those still load, without their objective progress.)
      if (!data.contract) sessionStorage.setItem('sniper-slice.mission', data.missionId ?? (typeof data.mission === 'string' ? data.mission : 'vineyard'));
    } catch { return false; }
    location.reload();
    return true;
  }

  // Called once at startup, after the world is built: apply a load the player asked for.
  applyPending() {
    let slot = null;
    try { slot = sessionStorage.getItem(PENDING); sessionStorage.removeItem(PENDING); } catch { /* storage blocked */ }
    const data = slot && this.read(slot);
    if (!data) return null;
    this.apply(data);
    return slot;
  }

  // ---- snapshot ----
  snapshot() {
    const { world, player, arsenal, items, stealth, masking, ai, hotspots, tank, explosions, mission, search, mapView } = this.g;
    const objDone = mission.objectives.filter(o => !o.hidden && o.done).length, objAll = mission.objectives.filter(o => !o.hidden).length;
    const mins = Math.floor(mission.time / 60), secs = Math.floor(mission.time % 60);
    const rifle = arsenal.weapons.rifle, pistol = arsenal.weapons.pistol;
    return {
      version: VERSION,
      savedAt: Date.now(),
      label: `${mins}:${String(secs).padStart(2, '0')} · ${objDone}/${objAll} objectives · ${mission.stats.kills} kills`,
      worldTime: world.time,
      player: { pos: v3(player.pos), yaw: player.yaw, pitch: player.pitch, stance: player.stance, health: player.health, heartRate: player.heartRate },
      arsenal: {
        current: arsenal.current,
        rifle: { mag: rifle.mag, ammo: { ...rifle.ammo }, loaded: rifle.loaded, zeroIndex: rifle.zeroIndex },
        pistol: { mag: pistol.mag, reserve: pistol.reserve, zeroIndex: pistol.zeroIndex },
        heavy: { mag: arsenal.weapons.heavy.mag, ammo: { ...arsenal.heavyAmmo } },
      },
      items: {
        count: Object.fromEntries(Object.entries(items.count).map(([k, n]) => [k, n === Infinity ? -1 : n])),
        selected: items.selected,
        placed: items.placed.filter(t => !t.done).map(t => ({
          id: t.id, pos: v3(t.mesh.getWorldPosition(new THREE.Vector3())), yaw: t.mesh.rotation.y, fuse: t.fuse, arm: t.arm,
          on: t.on === 'vehicle' ? hotspots.list.find(h => h.meshes[0] === t.mesh.parent || h.meshes[0].parent === t.mesh.parent)?.title ?? null : null,
        })),
      },
      soldiers: world.soldiers.filter(s => !s.range).map(s => ({
        name: s.name, reinforcement: s.name === 'Reinforcement', alive: s.alive, hp: s.hp,
        pos: v3(s.root.position), yaw: s.root.rotation.y, homeYaw: s.warm?.yaw ?? s.homeYaw, home: v3(s.warm?.home ?? s.home),   // (warming his hands at a barrel: his post is where he came from)
        searched: !!s.searched, hidden: !!s.hidden, found: !!s.found, tagged: !!s.tagged, quietDeath: !!s.quietDeath, stripped: !!s.stripped, bloodied: !!s.bloodied, uniformRuined: !!s.uniformRuined,
        deathClip: s.deathClip ?? null,
        pose: !s.alive && s.ragdolled ? bodyPose(s.char) : null,
        surrendered: s.alive && s.surrendered ? { fled: s.surrendered.fled } : null,
        rifle: s.drop ? { pos: s.char.rifle.position.toArray(), quat: s.char.rifle.quaternion.toArray() } : null,
        downed: s.alive && s.downed ? { away: s.downed.away.toArray(), crawled: s.downed.crawled, max: s.downed.max, bandaged: !!s.downed.bandaged, bleed: s.bleed ?? 0 } : null,
        aware: s.aware && { state: s.aware.state, meter: s.aware.meter, stimulus: v3(s.aware.stimulus), why: s.aware.why ?? null, bodiesSeen: s.aware.bodiesSeen ? [...s.aware.bodiesSeen].map(b => world.soldiers.indexOf(b)) : [] },
        brain: s.brain && { routeI: s.brain.routeI, lastSeen: v3(s.brain.lastSeen) },
      })),
      hotspots: hotspots.list.map(h => ({ title: h.title, hits: h.hits, broken: !!h.broken, exploded: !!h.exploded, tagged: !!h.tagged,
        turret: h.turretObj ? { pos: h.turretObj.position.toArray(), quat: h.turretObj.quaternion.toArray() } : null })),   // (a tank's turret, blown off)
      ai: {
        alarm: { on: ai.alarm.on, working: ai.alarm.working, knownDead: !!ai.alarm.knownDead, count: ai.alarm.count, quietT: ai.alarm.quietT, reinforceT: ai.alarm.reinforceT ?? null },
        reinforced: ai.reinforced, radioDown: !!ai.radioDown,
        truck: ai.truck ? { x: ai.truck.x, stalled: !!ai.truck.stalled, unloaded: !!ai.truck.unloaded, parkT: ai.truck.parkT } : null,
      },
      stealth: { wariness: stealth.wariness, alarm: stealth.alarm },
      masking: { time: masking.time, nextPlane: masking.planeT >= 0 ? masking.time + 20 : masking.nextPlane, nextBarrage: masking.nextBarrage, generatorOn: masking.generatorOn },
      tank: tank ? { alive: tank.alive, turretYaw: tank.turretYaw } : null,
      fires: explosions.fires.map(f => ({ at: v3(f.at), t: f.t, size: f.size })),
      mission: { time: mission.time, stats: { ...mission.stats }, objectives: mission.objectives.map(o => ({ id: o.id, done: o.done, hidden: !!o.hidden, way: o.way })), flags: { ...mission.flags }, state: mission.def.save?.(mission) ?? null },
      papers: search.papers,
      loadout: this.g.arsenal.loadout ?? null,
      opened: this.g.pickups ? this.g.pickups.boxes.map(b => b.opened) : [],
      seen: this.g.pickups ? this.g.pickups.boxes.map(b => !!b.seen) : [],
      destroyed: this.g.pickups ? this.g.pickups.boxes.map(b => !!b.destroyed) : [],
      beltGrenades: this.g.beltGrenades?.state() ?? [],
      interactions: this.g.interactions?.snapshot() ?? null,
      wire: this.g.wire?.snapshot() ?? [],
      disguise: this.g.disguise?.snapshot() ?? null,
      dogs: this.g.dogs?.snapshot() ?? [],
      missionId: this.g.missionId ?? 'vineyard',
      contract: this.g.contract ?? null,   // { day, beat, onDay }
      waypoint: mapView.waypoint ? { x: mapView.waypoint.x, z: mapView.waypoint.z } : null,
    };
  }

  // ---- restore ----
  apply(d) {
    const { world, player, arsenal, items, stealth, masking, ai, hotspots, tank, explosions, mission, search, mapView } = this.g;
    world.time = d.worldTime ?? 0;

    // Mission clock, score and objectives (set first: nothing below should re-trigger them).
    if (d.mission && typeof d.mission === 'object') {
      mission.time = d.mission.time;
      Object.assign(mission.stats, d.mission.stats);
      for (const o of d.mission.objectives ?? []) { const m = mission.obj(o.id); if (m) { m.done = o.done; m.hidden = o.hidden; if (o.way) m.way = o.way; } }
      Object.assign(mission.flags, d.mission.flags ?? {});
      if (d.mission.state) mission.def.load?.(mission, d.mission.state);     // the mission module's own (a train's progress)
    }
    search.papers = d.papers ?? 0;

    // The reinforcement truck, if it came.
    ai.reinforced = d.ai.reinforced;
    ai.radioDown = d.ai.radioDown;
    if (d.ai.truck) {
      ai.sendTruck({ quiet: true });
      Object.assign(ai.truck, { x: d.ai.truck.x, stalled: d.ai.truck.stalled, unloaded: true, parkT: Math.max(25, d.ai.truck.parkT ?? 0) });
      ai.tickTruck(0);
    }

    // Soldiers: the original ones by order; reinforcements are spawned again.
    const originals = world.soldiers.filter(s => !s.range);
    let oi = 0, ri = 0;
    const restored = [];
    for (const sd of d.soldiers) {
      let s;
      if (sd.reinforcement) s = ai.spawnReinforcement(toV(sd.pos), sd.yaw, ri++);
      else s = originals[oi++];
      if (!s) continue;
      restored.push([s, sd]);
      s.root.position.fromArray(sd.pos);
      s.root.rotation.y = sd.yaw;
      s.targetYaw = sd.alive ? sd.yaw : s.targetYaw;
      s.homeYaw = sd.homeYaw;
      if (sd.home) s.home.fromArray(sd.home);
      s.searched = sd.searched; s.hidden = sd.hidden; s.found = sd.found; s.tagged = sd.tagged; s.quietDeath = sd.quietDeath; s.stripped = sd.stripped; s.bloodied = sd.bloodied; s.uniformRuined = sd.uniformRuined;
      if (!sd.alive) s.restoreDead(sd.deathClip ?? 'deathFwd', sd.rifle, sd.pose);
      else {
        s.hp = sd.hp;
        if (sd.downed) s.restoreDowned(sd.downed, sd.rifle);   // (wounded on the ground)
        if (sd.surrendered) s.restoreSurrendered(sd.surrendered, sd.rifle);
        if (sd.aware) Object.assign(s.aware, { state: sd.aware.state, meter: sd.aware.meter, stimulus: toV(sd.aware.stimulus), why: sd.aware.why, lastNews: stealth.time });
        if (sd.aware?.state !== 'calm') s.react(sd.aware.state, toV(sd.aware.stimulus));
        if (sd.brain && s.brain) { s.brain.routeI = sd.brain.routeI ?? 0; s.brain.lastSeen = toV(sd.brain.lastSeen); }
      }
      s.root.updateMatrixWorld(true);
    }
    for (const [s, sd] of restored) if (sd.aware?.bodiesSeen?.length) s.aware.bodiesSeen = new Set(sd.aware.bodiesSeen.map(i => world.soldiers[i]).filter(Boolean));

    // Weak spots and wrecks (visuals only: their explosions already happened).
    const seenTitle = {};
    for (const hs of d.hotspots) {
      const n = seenTitle[hs.title] = (seenTitle[hs.title] ?? -1) + 1;     // several crates share a title
      const h = hotspots.list.filter(x => x.title === hs.title)[n];
      if (!h) continue;
      h.hits = hs.hits; h.broken = hs.broken; h.tagged = hs.tagged;
      if (hs.broken) h.onRestore?.(h);
      if (h.kind === 'siren' && hs.broken) { const [horn] = h.meshes; horn.rotation.x = 0.9; horn.position.y -= 0.15; }
      if (hs.exploded && !h.exploded) {
        if (hs.turret) hotspots.restoreTurret(h, hs.turret);   // (before the wreck: the charred hull stays, no burnt-out model)
        hotspots.wreck(h);
        if (h.title === 'RADIO TRUCK ENGINE' && world.radio) world.radio.antenna.visible = false;
        if (h.kind === 'tank' && tank) { const cb = tank.onDestroyed; tank.onDestroyed = null; tank.destroyed(); tank.onDestroyed = cb; }
      }
    }
    if (tank && d.tank) {
      if (!d.tank.alive && tank.alive) { const cb = tank.onDestroyed; tank.onDestroyed = null; tank.destroyed(); tank.onDestroyed = cb; }
      if (!tank.hotspot?.turretBlown) { tank.turretYaw = d.tank.turretYaw; tank.turretPivot.rotation.y = tank.turretYaw; }
    }
    for (const f of d.fires ?? []) explosions.fires.push({ at: toV(f.at), t: f.t, emitT: 0, size: f.size });

    // Alarm, siren, wariness, masking timers.
    Object.assign(ai.alarm, { on: d.ai.alarm.on, working: d.ai.alarm.working, knownDead: d.ai.alarm.knownDead, count: d.ai.alarm.count, quietT: d.ai.alarm.quietT, reinforceT: d.ai.alarm.reinforceT ?? undefined, runner: null });
    if (!ai.alarm.working && world.siren) world.siren.wire.visible = false;
    stealth.wariness = d.stealth.wariness;
    stealth.alarm = d.stealth.alarm;
    if (ai.alarm.on) this.g.audio.setSiren(1);
    Object.assign(masking, { time: d.masking.time, nextPlane: d.masking.nextPlane, nextBarrage: d.masking.nextBarrage, generatorOn: d.masking.generatorOn });

    // You, your rifle and your kit.
    player.pos.fromArray(d.player.pos); player.prevPos.copy(player.pos);
    player.yaw = d.player.yaw; player.pitch = d.player.pitch;
    player.setStance(d.player.stance);
    player.eye = player.prevEye = { stand: 1.65, crouch: 0.85, prone: 0.32 }[d.player.stance] ?? player.eye;
    player.health = d.player.health; player.heartRate = d.player.heartRate; player.hurtT = 99;
    const rifle = arsenal.weapons.rifle, pistol = arsenal.weapons.pistol;
    arsenal.current = d.arsenal.current;
    Object.assign(rifle.ammo, d.arsenal.rifle.ammo);
    rifle.loaded = d.arsenal.rifle.loaded; rifle.mag = d.arsenal.rifle.mag; rifle.zeroIndex = d.arsenal.rifle.zeroIndex;
    pistol.mag = d.arsenal.pistol.mag; pistol.reserve = d.arsenal.pistol.reserve; pistol.zeroIndex = d.arsenal.pistol.zeroIndex;
    items.count = Object.fromEntries(Object.entries(d.items.count).map(([k, n]) => [k, n < 0 ? Infinity : n]));
    items.selected = d.items.selected;
    for (const t of d.items.placed) items.restorePlaced(t);
    mapView.waypoint = d.waypoint;
    if (d.arsenal.heavy) Object.assign(arsenal.heavyAmmo, d.arsenal.heavy.ammo);
    // The loadout you carried, and the boxes you'd already opened.
    if (d.loadout) this.g.applyLoadout(d.loadout);
    if (d.arsenal.heavy && d.loadout?.heavy) arsenal.weapons.heavy.mag = d.arsenal.heavy.mag;
    (d.seen ?? []).forEach((v, i) => { const b = this.g.pickups?.boxes[i]; if (b && v) b.seen = true; });
    this.g.beltGrenades?.restore(d.beltGrenades);
    this.g.interactions?.restore(d.interactions);
    this.g.wire?.restore(d.wire);
    this.g.disguise?.restore(d.disguise);
    this.g.dogs?.restore(d.dogs);   // (after the soldiers: a dog whose handler was killed keeps to his body)
    (d.destroyed ?? []).forEach((v, i) => { const b = this.g.pickups?.boxes[i]; if (b && v) this.g.pickups.restore(b, { destroyed: true }); });
    (d.opened ?? []).forEach((o, i) => { const b = this.g.pickups?.boxes[i]; if (b && o) this.g.pickups.restore(b, { opened: true }); });
  }
}
