// Pooled sprite puffs for impacts: dust on ground/walls, red mist on body hits.
import * as THREE from 'three';

// A glow: bright in the middle, falling off so steeply that even ten times too bright it has no rim.
function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (let i = 0; i <= 12; i++) { const r = i / 12; grd.addColorStop(r, `rgba(255,255,255,${(Math.exp(-5 * r * r) * (1 - r) ** 1.5).toFixed(4)})`); }
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// A cloudy puff: overlapping soft blobs, ragged at the edge (smoke, dust, fire).
function puff() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 34; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.pow(Math.random(), 0.8) * 34;
    const x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, R = 12 + Math.random() * 22;
    const grd = g.createRadialGradient(x, y, 0, x, y, R);
    const k = 0.55 + Math.random() * 0.45;     // some blobs darker: texture inside the cloud
    grd.addColorStop(0, `rgba(${255 * k | 0},${255 * k | 0},${255 * k | 0},0.42)`);
    grd.addColorStop(1, `rgba(${255 * k | 0},${255 * k | 0},${255 * k | 0},0)`);
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(c);
}

const _UP = new THREE.Vector3(0, 1, 0), _pale = new THREE.Color(0xa89f8c);
export class Particles {
  constructor(scene, size = 96) {
    const tex = this.puff = puff(); this.dot = softDot();
    this.pool = [];
    for (let i = 0; i < size; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: true }));
      s.visible = false;
      s.userData = { noAO: true, life: 0, max: 1, vel: new THREE.Vector3(), grow: 1 };
      scene.add(s);
      this.pool.push(s);
    }
    this.next = 0;
  }

  // Behind the menu (main.js warmUp): one puff of each kind in front of the camera for the warm-up
  // frames, so the sprite program is compiled before the first shot's dust. They fade in a moment.
  warm(at) {
    this.flip?.warm(at);
    for (const glow of [false, true]) this.emit(at.clone().add(new THREE.Vector3(0, 0, -3)), new THREE.Vector3(0, 1, 0), { color: 0x777777, count: 1, speed: 0.1, size: 0.05, life: 0.2, glow });
  }

  // glow: additive (fire, flashes, sparks), otherwise ordinary see-through puffs.
  // heat: brightness multiplier for glowing ones (above 1 the bloom picks it up).
  emit(point, normal, { color, count, speed, size, life, grow = 2, gravity = -1, glow = false, heat = 1, alpha = 0.85, soft = false }) {
    for (let i = 0; i < count; i++) {
      const s = this.pool[this.next];
      this.next = (this.next + 1) % this.pool.length;
      s.visible = true;
      s.material.color.set(color).multiplyScalar(heat);
      s.material.opacity = 0.9;
      s.material.map = soft ? this.dot : this.puff;      // (soft: a round glow, for a flash so bright a puff's square would show)
      s.material.rotation = Math.random() * Math.PI * 2;
      s.material.blending = glow ? THREE.AdditiveBlending : THREE.NormalBlending;
      s.userData.glow = glow;
      s.userData.alpha = alpha;
      s.position.copy(point).addScaledVector(normal, 0.05);
      const v = s.userData.vel.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.8).add(normal).normalize();
      v.multiplyScalar(speed * (0.4 + Math.random() * 0.8));
      s.userData.life = 0;
      s.userData.max = life * (0.7 + Math.random() * 0.6);
      s.userData.size = size * (0.6 + Math.random() * 0.8);
      s.userData.grow = grow;
      s.userData.gravity = gravity;
      s.scale.setScalar(s.userData.size);
    }
  }

  dust(point, normal, distance) {
    // Scale puffs up with range so they stay visible through the scope.
    const k = 1 + distance / 150, snow = this.snow && normal.y > 0.5;   // (in winter the ground throws up snow)
    this.emit(point, normal, { color: snow ? 0xe8edf3 : 0xb8a882, count: 12, speed: 3.5, size: 0.45 * k, life: 1.8, grow: 3 });
    this.emit(point, normal, { color: snow ? 0xc9d2de : 0x6d5f45, count: 5, speed: 6, size: 0.12 * k, life: 0.6, grow: 1.2, gravity: -9 });
  }

  // A boot coming down: a low puff in the ground's own colour and a few crumbs of earth, by how
  // hard it lands (0..1) and how bare the ground is. Snow flies white; wet ground gives nothing.
  footfall(point, hard, bare, tint) {
    const k = hard * (this.snow ? 1 : bare);
    if (this.wet || k < 0.08) return;
    if (!this.snow) tint.lerp(_pale, 0.8);
    this.emit(point, _UP, { color: this.snow ? 0xe8edf3 : tint, count: 4 + Math.round(5 * k), speed: 0.7 + 1.1 * k, size: 0.16 + 0.16 * k, life: 0.8 + 0.8 * k, grow: 4, gravity: 0.1, alpha: 0.09 + 0.13 * k });
    if (hard > 0.6) this.emit(point, _UP, { color: this.snow ? 0xc9d2de : 0x5c4d38, count: 2, speed: 1.6, size: 0.018, life: 0.4, grow: 1, gravity: -9 });
  }

  // Entry puff faces the shooter; `exit` sprays forward along the bullet.
  blood(point, dir, exit = false) {
    if (exit) this.emit(point, dir, { color: 0x6e0c08, count: 14, speed: 3.2, size: 0.22, life: 0.9, grow: 2.2, gravity: -4 });
    else this.emit(point, dir, { color: 0x8a120c, count: 8, speed: 1.4, size: 0.2, life: 0.6, grow: 1.8, gravity: -3 });
  }

  flash(point, dir) {
    this.emit(point, dir, { color: 0xffd27a, count: 3, speed: 1.5, size: 0.28, life: 0.07, grow: 1.4, gravity: 0 });
    this.emit(point, dir, { color: 0xcfc8b8, count: 4, speed: 1.2, size: 0.25, life: 0.9, grow: 3, gravity: 0.3 });
  }

  update(dt) {
    this.flip?.update(dt);                     // (fire from the flipbooks: fx/flipbook.js)
    for (const s of this.pool) {
      if (!s.visible) continue;
      const u = s.userData;
      u.life += dt;
      if (u.life >= u.max) { s.visible = false; continue; }
      u.vel.y += u.gravity * dt;
      u.vel.multiplyScalar(Math.exp(-2.5 * dt));
      s.position.addScaledVector(u.vel, dt);
      // Dust and smoke drift off downwind once their own push dies (how a spotter reads the wind
      // from a miss); fire and sparks are gone too quickly to.
      if (this.wind && !u.glow) s.position.addScaledVector(this.wind, dt * 0.7 * Math.min(1, u.life * 2));
      const t = u.life / u.max;
      s.scale.setScalar(u.size * (1 + (u.grow - 1) * t));
      // Fire burns out fast; smoke and dust hang, then thin away.
      s.material.opacity = u.glow ? 0.9 * (1 - t) ** 1.6 : (u.alpha ?? 0.85) * (1 - t) ** 0.7 * Math.min(1, u.life / 0.08);
    }
  }
}
