// Assembles the map and answers the world's physical questions: what does this segment
// hit, where may the player stand, which way is the wind blowing.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { setAtmosphere } from './atmosphere.js';
import { bakeFarShadows, driftClouds } from './farshadow.js';
import { craters } from './ruins.js';
import { buildTerrain, heightAt, intersectTerrain, clampToPlay, activeMap, MAP_HALF, waterAt, waterBodyAt, waterBodies } from './terrain.js';
import { tickGrass } from './grass-life.js';
import { buildTrees, buildGrass, buildNearGrass, windUniforms, cullTreeChunks, grassSun } from './vegetation.js';
import { buildGround, cullGround } from './ground.js';
import { growEcotope } from './ecotope-view.js';
import { mergeDecor } from './kit.js';
import { dressInteriors } from './interior.js';
import { armNests } from './mgnest.js';
import { storeys } from './buildings.js';

import { buildHorizon, lightHorizon } from './horizon.js';
import { makeWater, makeWaterBody } from './water.js';
import { setEnvironment } from './materials.js';
import { wearWalls, cullWear } from './wear.js';

// Late-afternoon sun, about 24° up, low enough for long shadows and warm light.
export const STEP = 0.55;   // tallest ledge you walk up without climbing (stair treads, the terrace)

// A map's own light and weather (all optional; these are the defaults): the sun's angle from the
// zenith and its compass bearing in degrees, its colour and strength, the sky's haze, the clouds,
// the sky-and-ground fill, and the exposure; warmth and saturation are the region's colour grade
// (core/post.js: 1 and 1.08 are the grade every map had before; Tuscany warmer, the coast cooler).
const CHARGE_REACH = 0.8;   // m past whatever a shot meets first that a charge on it still takes the bullet
const _water = { level: null, wade: null };   // (waterHere's answer, reused)
const _inst = new THREE.Matrix4(); // (one instance's matrix, for the face normal of a tree trunk or rock hit)
export const LIGHT = { zenith: 66, azimuth: 215, sun: 0xffe0b0, sunIntensity: 2.7, turbidity: 5, rayleigh: 1.6, clouds: 0.48,
  hemiSky: 0xc9dbea, hemiGround: 0x6a5232, hemi: 0.5, env: 0.22, exposure: 0.85, warmth: 1, saturation: 1.08 };

export class World {
  // site: the mission's builder, (scene) => { solids, boxes, soldiers, spawn, ladders, … }.
  constructor(scene, renderer, site) {
    this.scene = scene;
    this.time = 0;

    this.setupSkyAndLight(renderer);
    this.terrain = buildTerrain();
    scene.add(this.terrain);
    if (!activeMap().fog?.density) buildHorizon(scene, activeMap().horizon ?? activeMap().id);      // (in thick mist the far hills don't show)
    const { trees, trunks, chunks } = buildTrees(scene, renderer);
    this.trees = trees;
    this.treeChunks = chunks;
    // The trees by 8 m cell, so collisions and the canopy check only look at the ones nearby.
    this.treeGrid = new Map();
    for (const t of trees) {
      const k = `${Math.floor(t.x / 8)},${Math.floor(t.z / 8)}`;
      if (!this.treeGrid.has(k)) this.treeGrid.set(k, []);
      this.treeGrid.get(k).push(t);
    }
    const grass = buildGrass(scene);
    this.grassPatches = grass.patches;
    this.tuftCount = grass.tuftCount;
    this.nearGrass = buildNearGrass(scene, grass.patches);

    // The mission's site. The siren, radio, generator, tank and staff car are optional.
    const b = site(scene, this);
    this.generatorPos = b.generator ?? null;
    this.spawn = b.spawn;
    this.soldiers = b.soldiers;
    this.solids = [...b.solids, ...trunks];
    this.boxes = b.boxes;
    this.ladders = b.ladders ?? [];
    this.towerTops = b.towerTops ?? [];
    this.siren = b.siren ?? null;
    this.radio = b.radio ?? null;
    this.generatorMesh = b.generatorMesh ?? null;
    this.tankSpot = b.tank ?? null;
    this.staffCar = b.staffCar ?? null;
    this.villa = b.villa ?? null;
    this.site = b;
    const furniture = dressInteriors(b.soldiers);   // (now the mission's own furniture is in, and its guards)
    const have = new Set(this.boxes);
    for (const bx of furniture) if (!have.has(bx)) this.boxes.push(bx);
    this.nests = armNests(this, scene);
    this.storeys = storeys.splice(0);     // the upper floors, for the guards' route maps   // machine-gun nests you can man (solid sandbags, a gun that turns)
    mergeDecor(scene);
    this.worn = wearWalls(b.solids, scene);             // (the walls drawn with worn edges; the blocks stay for everything else: wear.js)
    // Ground detail (Blender): stones and scrub, or ferns, needles, stumps and branches in a forest.
    // Stumps are solid: they join the trees for walking into and the solids for bullets.
    const ground = buildGround(scene, { boxes: b.boxes, water: activeMap().waterLevel ?? null });
    craters(scene);
    this.groundChunks = ground.chunks;
    this.ecotope = growEcotope(this, scene, ground.parts ?? {});           // (what grows on the site itself, where, and why: ecotope.js)
    if (this.ecotope) this.groundChunks.push(...this.ecotope.chunks);
    this.hedgePosts = ground.hedgePosts ?? [];        // (hedges are walls to the guards' routes too: ai/nav.js)
    this.solids.push(...ground.solids);
    for (const t of ground.trees) {
      this.trees.push(t);
      const k = `${Math.floor(t.x / 8)},${Math.floor(t.z / 8)}`;
      if (!this.treeGrid.has(k)) this.treeGrid.set(k, []);
      this.treeGrid.get(k).push(t);
    }
    this.doors = b.doors ?? [];
    this.doorBoxes = new Set(this.doors.map(d => d.box));     // the guards' paths go through doors
    // Where a guard kneels to restart it: in front of the shed's open side.
    this.generatorStand = this.generatorPos && new THREE.Vector3(this.generatorPos.x, heightAt(this.generatorPos.x, this.generatorPos.z), this.generatorPos.z - 1.4);
    this.hotspots = [];      // weak spots you can shoot (see src/world/hotspots.js)
    for (const s of this.soldiers) this.equip(s);
    this.hitMeshes = this.soldiers.flatMap(s => s.hitMeshes);
    this.raycastTargets = [...this.solids, ...this.hitMeshes];
    // The sea, if the map has one: a surface bullets splash into (it isn't walked on).
    this.waterLevel = activeMap().waterLevel ?? null;
    this.maxSlope = activeMap().maxSlope ?? null;          // cliffs you can't walk up (a gorge)
    this.wade = activeMap().wade ?? null;                  // how deep the water you can walk through is (a river; none: stop at the edge)
    if (this.waterLevel != null) {
      // (waves, depth colour, surf: water.js; the sheet itself stays flat for bullets and wading)
      this.sea = makeWater(scene, { level: this.waterLevel, size: MAP_HALF * 2 + 3000, calm: activeMap().waterCalm ?? 1 });
      const water = this.sea.mesh;
      this.water = water;
      this.raycastTargets.push(water);
    }
    // Water at other heights, if the map declares any (`waters`: a falling river, a pond above it,
    // a marsh; waters.js): each its own surface, drawn and splashed into like the sheet.
    this.waters = waterBodies().filter(b => !b.sheet).map(b => makeWaterBody(scene, b));
    for (const w of this.waters) this.raycastTargets.push(w.mesh);
    this._here = { level: this.waterLevel, wade: this.wade };   // (what waterHere answers on a map with only the sheet)

    // Wind: direction it blows TOWARD (radians, 0 = +x), base speed, slow gusts.
    this.windAngle = THREE.MathUtils.degToRad(100);
    this.windBase = 3.2;
    this.wind = new THREE.Vector3();
    this.updateWind();

    this.raycaster = new THREE.Raycaster();
    this.raycaster.firstHitOnly = true;
    this.farShadows({ ...LIGHT, ...activeMap().light });
  }

  setupSkyAndLight(renderer) {
    const scene = this.scene;
    this.renderer = renderer;
    const L = { ...LIGHT, ...activeMap().light };
    this.sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(L.zenith), THREE.MathUtils.degToRad(L.azimuth));
    renderer.toneMappingExposure = L.exposure;
    grassSun(L.zenith);
    const sky = new Sky();
    sky.scale.setScalar(4000);
    const u = sky.material.uniforms;
    u.turbidity.value = L.turbidity;
    u.rayleigh.value = L.rayleigh;
    u.mieCoefficient.value = 0.005;
    u.mieDirectionalG.value = 0.82;
    // Drifting fair-weather clouds (the shader's own cloud layer; `time` advances in tick).
    u.cloudCoverage.value = L.clouds;
    u.cloudDensity.value = 0.5;
    u.cloudScale.value = 0.00022;
    u.cloudSpeed.value = 0.00003;
    u.cloudElevation.value = 0.55;
    this.sky = sky;
    u.sunPosition.value.copy(this.sunDir);
    scene.add(sky);

    this.bakeEnv(L.env);                  // environment lighting from the sky itself

    const fog = activeMap().fog;          // a misty map brings the fog in close
    scene.fog = fog?.density ? new THREE.FogExp2(fog.color, fog.density) : new THREE.Fog(fog?.color ?? 0xb9c6cc, fog?.near ?? 320, fog?.far ?? 1600);
    setAtmosphere(this.sunDir, L.sun);
    this.hemi = new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemi);
    scene.add(this.hemi);

    const sun = new THREE.DirectionalLight(L.sun, L.sunIntensity);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    const c = sun.shadow.camera;
    c.left = -90; c.right = 90; c.top = 90; c.bottom = -90; c.near = 1; c.far = 600;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.6;
    scene.add(sun, sun.target);
    this.sun = sun;
  }

  // The reflections: the sky as it stands, rendered into a cube and filtered into a PMREM. Every
  // loaded model's material holds that map as its own envMap (materials.js), and copies of those
  // materials (each tree, dog, vehicle) hold it too, out of anyone's reach; so a new bake goes into
  // the same render target, never a new one: the texture they all hold just changes. (The
  // generator is kept too: only the one that made the target has the buffers to refill it.)
  bakeEnv(intensity) {
    const renderer = this.renderer;
    if (!this.envCube) {
      this.envCube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
      this.envCam = new THREE.CubeCamera(1, 5000, this.envCube);
      this.envScene = new THREE.Scene();
      this.pmrem = new THREE.PMREMGenerator(renderer);
    }
    this.envScene.clear();
    this.envScene.add(this.sky.clone());
    const target = renderer.getRenderTarget();
    this.envCam.update(renderer, this.envScene);
    this.envTarget = this.pmrem.fromCubemap(this.envCube.texture, this.envTarget ?? null);
    renderer.setRenderTarget(target);
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = intensity;
    setEnvironment(this.envTarget.texture, intensity, this.scene);
  }

  // The light changed during play (evening falls: main.js nightfall, after the map's light and fog
  // were set to dusk's): the sun, the sky and what it lights, the haze, all moved to the map's
  // settings as they stand now. The sky is baked again for the reflections, so this costs a moment:
  // it is done behind a fade.
  relight() {
    const scene = this.scene, renderer = this.renderer, L = { ...LIGHT, ...activeMap().light }, u = this.sky.material.uniforms;
    this.sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(L.zenith), THREE.MathUtils.degToRad(L.azimuth));
    renderer.toneMappingExposure = L.exposure;
    grassSun(L.zenith);
    u.turbidity.value = L.turbidity; u.rayleigh.value = L.rayleigh; u.cloudCoverage.value = L.clouds;
    u.sunPosition.value.copy(this.sunDir);
    this.bakeEnv(L.env);
    const fog = activeMap().fog;
    if (scene.fog?.isFog) { scene.fog.color.set(fog?.color ?? 0xb9c6cc); scene.fog.near = fog?.near ?? 320; scene.fog.far = fog?.far ?? 1600; }
    else if (scene.fog) scene.fog.color.set(fog?.color ?? 0xb9c6cc);
    setAtmosphere(this.sunDir, L.sun);
    this.hemi.color.set(L.hemiSky); this.hemi.groundColor.set(L.hemiGround); this.hemi.intensity = L.hemi;
    this.sun.color.set(L.sun); this.sun.intensity = L.sunIntensity;
    this.farShadows(L);
    lightHorizon();
    return L;
  }

  // Keep the shadow box centred on what the player is looking at.
  focusShadows(point) {
    const snap = 4; // snap to texel-ish steps to avoid shimmering
    const fx = Math.round(point.x / snap) * snap, fz = Math.round(point.z / snap) * snap;
    const fy = heightAt(fx, fz);
    this.sun.target.position.set(fx, fy, fz);
    this.sun.position.set(fx, fy, fz).addScaledVector(this.sunDir, 300);
  }

  // The whole valley's shadows (farshadow.js), for a map with a low sun. The land itself casts then
  // too, near and far; not at dusk, when the hills round the edge would put all of it in the shade.
  farShadows(L) {
    if (!L.far) { bakeFarShadows(null, null, null, null); return; }
    this.terrain.castShadow = L.zenith < 82;
    const hidden = [];
    for (const c of this.treeChunks) for (const m of c.far) if (!m.visible) { m.visible = true; hidden.push(m); }
    for (const c of this.groundChunks) for (const e of c.meshes) if (!e.mesh.visible) { e.mesh.visible = true; hidden.push(e.mesh); }
    bakeFarShadows(this.renderer, this.scene, this.sun, this.sunDir, L);
    for (const m of hidden) m.visible = false;
  }

  updateWind() {
    const t = this.time;
    const gust = 1 + 0.18 * Math.sin(t * 0.21) + 0.1 * Math.sin(t * 0.67 + 1.3);
    const angle = this.windAngle + 0.08 * Math.sin(t * 0.05);
    this.windSpeed = this.windBase * gust;
    this.wind.set(Math.cos(angle) * this.windSpeed, 0, Math.sin(angle) * this.windSpeed);
    windUniforms.uWind.value.set(this.wind.x, this.wind.z);
  }

  tick(dt) {
    this.time += dt;
    this.sky.material.uniforms.time.value = this.time; // seconds: clouds drift ~0.03 noise units/s
    windUniforms.uTime.value = this.time;
    this.updateWind();
    tickGrass(this, dt, this.walker);
    driftClouds(this.time, this.wind);
    this.sea?.tick(dt, this.wind);
    for (const w of this.waters) w.tick(dt, this.wind);
    // Animation level of detail: soldiers far from the player animate a third as often
    // (accumulating the time), which is invisible at that range. Dying ones always update.
    this.frame = (this.frame ?? 0) + 1;
    for (const s of this.soldiers) {
      // A body come to rest (fallen, rifle down, not being carried) is a still pose: his clips and
      // matrices needn't run every frame. A second at rest first, for a clip still fading out.
      const rest = !s.alive && !s.rag && !s.fall && !s.fly && s.deathT >= 1 && (!s.drop || s.drop.done) && !s.char.base?.isRunning() && !s.dragged && !s.throwing && !(s.staggerT > 0);
      s.restT = rest ? (s.restT ?? 0) + dt : 0;
      if (s.restT > 1) { s.lodDt = 0; continue; }
      s.lodDt = (s.lodDt ?? 0) + dt;
      const d2 = this.viewer ? s.root.position.distanceToSquared(this.viewer) : 0;
      const far = this.viewer && s.alive && d2 > 120 * 120;
      s.near = !this.viewer || d2 < 45 * 45;      // (close enough that his feet on a slope show: soldier.js)
      if (far && (this.frame + s.hitMeshes.length + this.soldiers.indexOf(s)) % 3) continue;
      s.update(s.lodDt);
      s.lodDt = 0;
    }
    // Range targets stand back up a few seconds after being dropped.
    for (const s of this.soldiers) {
      if (s.range && !s.alive && (s.respawnT = (s.respawnT ?? 0) + dt) > 4) { s.respawnT = 0; s.reset(); }
    }
  }

  // A soldier who arrives during play (reinforcements).
  addSoldier(s) {
    this.scene.add(s.root);
    this.equip(s);
    this.soldiers.push(s);
    this.hitMeshes.push(...s.hitMeshes);
    this.raycastTargets.push(...s.hitMeshes);
  }

  // What a soldier asks of the world: where a dropped rifle lands, and whether his rifle (or his
  // fall) would go into a wall.
  equip(s) {
    s.floorAt = (x, z, y) => this.floorAt(x, z, y, 0.05);
    s.wallHit = (a, b) => this.boxAlong(a, b);
    // (for his fall, ragdoll.js: the boxes near him, the ground, the trees)
    s.nearBoxes = (p, r) => this.boxes.filter(b => p.x > b.min.x - r && p.x < b.max.x + r && p.z > b.min.z - r && p.z < b.max.z + r);
    s.groundAt = (x, z) => heightAt(x, z);
    s.treesNear = (x, z) => this.treesNear(x, z);
  }

  // How far along the segment a→b (0..1) it first enters a collision box (a wall, a crate, a
  // closed door), or null. Boxes it starts inside don't count (the floor slab under his feet).
  boxAlong(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const lx = Math.min(a.x, b.x), hx = Math.max(a.x, b.x), ly = Math.min(a.y, b.y), hy = Math.max(a.y, b.y), lz = Math.min(a.z, b.z), hz = Math.max(a.z, b.z);
    let best = null;
    for (const bx of this.boxes) {
      const mn = bx.min, mx = bx.max;
      if (mx.x < lx || mn.x > hx || mx.y < ly || mn.y > hy || mx.z < lz || mn.z > hz) continue;
      let t0 = 0, t1 = 1;
      for (const [o, d, lo, hi] of [[a.x, dx, mn.x, mx.x], [a.y, dy, mn.y, mx.y], [a.z, dz, mn.z, mx.z]]) {
        if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { t0 = 2; break; } continue; }
        let u = (lo - o) / d, v = (hi - o) / d;
        if (u > v) [u, v] = [v, u];
        if (u > t0) t0 = u;
        if (v < t1) t1 = v;
        if (t0 > t1) break;
      }
      if (t0 > t1 || t0 <= 0) continue;
      if (best === null || t0 < best) best = t0;
    }
    return best;
  }

  // Nearest hit along the segment a→b: terrain, solids, trees or a soldier's body part.
  // `ignore`: a soldier the ray passes through (a round already through him).
  raycastSegment(a, b, ignore = null) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 1e-6) return null;
    dir.divideScalar(len);
    this.raycaster.set(a, dir);
    this.raycaster.near = 0;
    this.raycaster.far = len + CHARGE_REACH;
    const all = this.raycaster.intersectObjects(this.raycastTargets, false);
    const hits = all.filter(h => h.distance <= len && !(ignore && h.object.userData.soldier === ignore));
    let best = null;
    if (hits.length) {
      // A charge (TNT, a satchel) sits on or against something, partly inside its block: a shot at it
      // that meets the thing first, just short of the charge, still sets the charge off.
      const charge = !hits[0].object.userData.trap && all.find(h => h.object.userData.trap && h.distance - hits[0].distance < CHARGE_REACH);
      const h = charge || hits[0];
      // An instanced trunk or rock is turned and tilted by its own instance matrix before the mesh's.
      const normal = h.face ? h.face.normal.clone() : new THREE.Vector3(0, 1, 0);
      if (h.face && h.instanceId != null) { h.object.getMatrixAt(h.instanceId, _inst); normal.transformDirection(_inst); }
      if (h.face) normal.transformDirection(h.object.matrixWorld);
      best = { point: h.point, distance: h.distance, object: h.object, face: h.face, normal, zone: h.object.userData.zone, soldier: h.object.userData.soldier, hotspot: h.object.userData.hotspot, trap: h.object.userData.trap };
    }
    const t = intersectTerrain(a, b);
    if (t && (!best || t.distance < best.distance)) {
      best = { point: t.point, distance: t.distance, object: null, normal: new THREE.Vector3(0, 1, 0), terrain: true };
    }
    return best;
  }

  raycastRay(origin, dir, far = 1200) {
    return this.raycastSegment(origin, origin.clone().addScaledVector(dir, far));
  }

  // Push a standing circle (player) out of boxes and tree trunks; clamp to the play area.
  collideCircle(pos, radius, feetY, headY) {
    for (const b of this.boxes) {
      if (b.max.y <= feetY + STEP || b.min.y > headY) continue; // low ledges are stepped onto, not walls
      const cx = THREE.MathUtils.clamp(pos.x, b.min.x, b.max.x);
      const cz = THREE.MathUtils.clamp(pos.z, b.min.z, b.max.z);
      let dx = pos.x - cx, dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      if (d2 < 1e-8) { // centre inside the box: push out along the shallowest axis
        const ox = Math.min(pos.x - b.min.x, b.max.x - pos.x), oz = Math.min(pos.z - b.min.z, b.max.z - pos.z);
        if (ox < oz) pos.x = pos.x - b.min.x < b.max.x - pos.x ? b.min.x - radius : b.max.x + radius;
        else pos.z = pos.z - b.min.z < b.max.z - pos.z ? b.min.z - radius : b.max.z + radius;
        continue;
      }
      const d = Math.sqrt(d2);
      pos.x = cx + (dx / d) * radius;
      pos.z = cz + (dz / d) * radius;
    }
    for (const t of this.treesNear(pos.x, pos.z)) {
      const dx = pos.x - t.x, dz = pos.z - t.z;
      const r = radius + t.r;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r && d2 > 1e-8) {
        const d = Math.sqrt(d2);
        pos.x = t.x + (dx / d) * r;
        pos.z = t.z + (dz / d) * r;
      }
    }
    clampToPlay(pos);      // (the play box, and the map's own outline if it isn't a square: terrain.js)
  }

  // The water at a spot, for whoever walks, drives or looks there: { level, wade }: its surface
  // (null: none) and how deep it can be waded (null: not at all, its edge stops you). On a map with
  // only the one sheet that is the sheet's level everywhere, as it always was; on a map that
  // declares `waters`, the body whose outline covers the spot (a pond's level on its shore too).
  waterHere(x, z) {
    if (!this.waters.length) return this._here;
    const b = waterBodyAt(x, z);
    _water.level = b ? b.at : null; _water.wade = b ? b.wade : null;
    return _water;
  }
  // The surface where there is water over the ground at (x, z), else null (any map).
  waterAt(x, z) { return waterAt(x, z); }

  // Each frame: on a map that says how far you can see (mist), skip the trees beyond it; and draw
  // the trees near the viewer whole, the rest as impostors (zoom: how much a scope magnifies).
  cullTrees(viewer, zoom = 1) {
    cullTreeChunks(this.treeChunks, viewer, activeMap().forest?.viewDistance ?? Infinity, zoom);
    cullGround(this.groundChunks, viewer, zoom);
    cullWear(this.worn, viewer, zoom);
  }

  // Trees within about 8 m of (x, z).
  *treesNear(x, z) {
    const cx = Math.floor(x / 8), cz = Math.floor(z / 8);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) yield* this.treeGrid.get(`${cx + i},${cz + j}`) ?? [];
  }

  // How many trees stand within 7 m: under a thick canopy you are harder to make out.
  canopyAt(x, z) {
    let n = 0;
    for (const t of this.treesNear(x, z)) if ((t.x - x) ** 2 + (t.z - z) ** 2 < 49) n++;
    return n;
  }

  groundAt(x, z) {
    return heightAt(x, z);
  }

  // The highest surface under (x, z) you could stand on from height y: terrain, or the top
  // of a box no more than `reach` above y (a stair tread, a wall top, a tower platform).
  floorAt(x, z, y, reach = STEP) {
    let f = heightAt(x, z);
    for (const b of this.boxes) {
      if (b.max.y > y + reach || b.max.y <= f) continue;
      if (x < b.min.x - 0.05 || x > b.max.x + 0.05 || z < b.min.z - 0.05 || z > b.max.z + 0.05) continue;
      f = b.max.y;
    }
    return f;
  }

  // Is the space from y0 to y1 above (x, z) free of boxes? (Room to stand after a climb.)
  clearAbove(x, z, y0, y1) {
    for (const b of this.boxes) {
      if (b.max.y <= y0 + 0.02 || b.min.y >= y1) continue;
      if (x > b.min.x - 0.2 && x < b.max.x + 0.2 && z > b.min.z - 0.2 && z < b.max.z + 0.2) return false;
    }
    return true;
  }
}
