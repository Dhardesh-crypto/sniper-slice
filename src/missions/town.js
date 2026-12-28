// Operation Bell Tower: a walled hill town. The Gestapo runs the town hall on the piazza; two
// spotters watch the valley from the church bell tower. You start on a ridge to the south-west,
// half a kilometre out, and come back to it when it's done.
//
// The map is 1 km across. Everything in the town is laid out relative to its centre F: the
// piazza (fountain, siren), the church (walk-in) and its bell tower (a ladder inside up to the
// belfry), the town hall (walk-in, two floors: guard room, radio room, the commander's office
// with the safe, the records room), rows of terraced houses with alleys and some flat roofs you
// can climb to, and the old walls with the west gate where the road comes up.
import { LOOKS } from '../world/looks.js';
import * as THREE from 'three';
import { compose, plateau, terraces, riverBed, sunkenLane, roadBed, fall } from '../world/landforms.js';
import { buildCover } from '../world/cover.js';
import { fbm, lerp, smoothstep, makeRng } from '../world/noise.js';
import { M, Builder, sirenPole, plasterFor } from '../world/kit.js';
import { houseLook } from '../world/arch.js';
import { building, furniture, ladder } from '../world/buildings.js';
import { Soldier } from '../world/soldier.js';
import { vehicleModel } from '../world/vehicle-models.js';
import { propModel, dressProps } from '../world/props.js';
import { ruinWall, rubble, charred, ruinPiece } from '../world/ruins.js';

const F = { x: 80, z: -60 };                  // the town centre (the piazza)
const START = { x: -300, z: 300 };             // the ridge you start from
const HX = 76, HZ = 64;                        // the walls, half-size
// The valley between the ridge and the town (all in world metres):
const FARM = { x: -130, z: 165 };              // the Contis' farm: the arrest squad's billet and its truck
const CROSS = { x: -205, z: -60 };             // the crossroads on the valley road: a checkpoint and its telephone
const KNOLL = { x: -40, z: 112 };              // a lookout post on a knoll, watching the ridge and the lane
// The farm lane: down off the ridge, through the farmyard, on to the crossroads.
const LANE = [[-292, 288], [-250, 242], [-200, 196], [-160, 174], [FARM.x, FARM.z], [-138, 136], [-152, 96], [-172, 48], [-192, 2], [CROSS.x, CROSS.z + 4]];
function laneDist(x, z) {
  let d = Infinity;
  for (let i = 1; i < LANE.length; i++) {
    const [x0, z0] = LANE[i - 1], [x1, z1] = LANE[i], dx = x1 - x0, dz = z1 - z0;
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)));
    d = Math.min(d, Math.hypot(x - x0 - t * dx, z - z0 - t * dz));
  }
  return d;
}

function base(x, z) {
  let h = (fbm(x * 0.003 + 11.3, z * 0.003 - 4.1, 4) - 0.5) * 40;
  h += (fbm(x * 0.03 + 2, z * 0.03, 2) - 0.5) * 2.5;
  h += 42 * Math.exp(-((x - F.x) ** 2 + (z - F.z) ** 2) / (2 * 140 * 140));       // the town's hill
  h += 22 * Math.exp(-((x - START.x) ** 2 + (z - START.z) ** 2) / (2 * 70 * 70));  // the ridge
  h += 16 * Math.exp(-((x - KNOLL.x) ** 2 + (z - KNOLL.z) ** 2) / (2 * 38 * 38));  // the lookout's knoll
  const r = Math.max(Math.abs(x), Math.abs(z));
  if (r > 390) {
    const t = (r - 390) / 110;
    h += t * t * (30 + 50 * fbm(x * 0.006 + 3.3, z * 0.006 + 8.1, 3)) + t * (fbm(x * 0.025, z * 0.025, 2) - 0.5) * 10;
  }
  return h;
}
// The farmyard is levelled a little, so its buildings stand square.
const farmPad = (x, z) => 1 - smoothstep(26, 40, Math.hypot(x - FARM.x, z - FARM.z));
function country(x, z) { const h = base(x, z), p = farmPad(x, z); return p > 0 ? lerp(h, base(FARM.x, FARM.z), p) : h; }
const H = base(F.x, F.z) + 1;                  // the town's ground level
const roadZ = (x) => F.z + Math.sin((x - F.x) * 0.011) * 26 * smoothstep(-80, -200, x - F.x);
const rel = (routes) => Object.fromEntries(Object.entries(routes).map(([k, pts]) => [k, pts.map(([x, z, w]) => [x - F.x, z - F.z, w])]));
const outside = (x, z) => Math.hypot(Math.max(Math.abs(x - F.x) - HX - 2, 0), Math.max(Math.abs(z - F.z) - HZ - 2, 0));

// The block a shell found, east of the piazza. The corner house came down into the street and the
// house behind it burnt out: no roof, no floors, the walls left standing, and between them the
// party wall with the marks of both houses' rooms on it, knocked through at the foot by someone
// who didn't want to use the street. Its rubble lies across the south street; the lane through
// it is where the garrison cleared a way for the patrol. (Ortona, December 1943, is the model.)
const SHELLED = ['28,35', '28,26'];
function shelledBlock(b, y, P) {
  const X0 = 23, X1 = 33, ZN = 21.75, ZP = 30.72, ZS = 40.05;      // the block, relative to the piazza
  const [wx0, wz0] = P(X0, 0), [wx1] = P(X1, 0), zN = P(0, ZN)[1], zP = P(0, ZP)[1], zS = P(0, ZS)[1];
  const ochre = '#dcb98a', rose = '#d9a78e';
  const wall = (x0, z0, x1, z1, o) => ruinWall(b, { x0, z0, x1, z1, y, ...o });
  // The party wall: both houses' rooms, gable and all. Its north face is the burnt house's.
  wall(wx0, zP, wx1, zP, {
    t: 0.5, seed: 3, full: 8.2, burnt: true,
    top: [[0, 6.5], [1.5, 6.9], [5, 8.1], [6.6, 7.6], [8.4, 6.2], [10, 3.9]],
    holes: [{ u: 7.2, v: 0, w: 1.6, h: 2.3, kind: 'blast' }],
    back: { kind: 'in', rooms: ['#c9d0b8', '#c7a7a0'], paper: 1, flue: 3.2, stairs: [8.6, -1] },
    front: { kind: 'in', rooms: ['#d7cdb0', '#a9bcc0'], flue: 6.8 },
    pocks: 26,
  });
  // The corner house: the west front comes down in steps and rises again to the corner...
  wall(wx0, zP + 0.25, wx0, zS, {
    seed: 5, top: [[0, 6.3], [1.6, 5.9], [3.4, 3.3], [5.2, 1.3], [6.6, 1.9], [8.2, 3.9], [9.33, 3.6]],
    holes: [{ u: 1.6, v: 1.0, w: 1.1, h: 1.4, kind: 'win' }, { u: 1.5, v: 4.1, w: 1.1, h: 1.3, kind: 'win' }, { u: 7.7, v: 0, w: 1.2, h: 2.2, kind: 'door' }],
    front: { kind: 'out', tint: ochre }, back: { kind: 'in', rooms: ['#d7cdb0', '#a9bcc0'] },
  });
  // ...the south front is a stump...
  wall(wx0 + 0.22, zS - 0.22, wx0 + 5.6, zS - 0.22, {
    seed: 7, top: [[0, 3.5], [1.3, 2.9], [2.6, 1.5], [4, 0.9], [5.38, 0.25]],
    front: { kind: 'out', tint: ochre }, back: { kind: 'in', rooms: ['#d7cdb0'] },
  });
  // ...and of the east front one tall pier stands, like a chimney with nothing to hold it.
  wall(wx1, zP + 0.25, wx1, zP + 3.3, {
    seed: 9, t: 0.55, full: 7, top: [[0, 6.6], [0.9, 6.9], [1.7, 5.2], [2.5, 3.1], [3.05, 1.1]],
    holes: [{ u: 1.2, v: 1.0, w: 0.9, h: 1.3, kind: 'win' }],
    back: { kind: 'out', tint: ochre }, front: { kind: 'in', rooms: ['#d7cdb0', '#a9bcc0'] },
  });
  // The burnt house: four walls, the sky for a roof, soot over every window.
  const facade = (at) => [-3, 0, 3].map(u => ({ u: 4.5 + u, v: at ? 4.1 : 1.0, w: 1.1, h: 1.4, kind: 'win' }));
  wall(wx0, zN + 0.25, wx0, zP - 0.25, {
    seed: 11, burnt: true, full: 6.4,
    top: [[0, 6.4], [3.2, 6.4], [4.6, 5.6], [5.7, 6.3], [8.5, 6.4]],
    holes: [...facade(1), { u: 1.5, v: 1.0, w: 1.1, h: 1.4, kind: 'win' }, { u: 4.5, v: 0, w: 1.2, h: 2.2, kind: 'door' }, { u: 7.5, v: 1.0, w: 1.1, h: 1.4, kind: 'win' }, { u: 6.1, v: 3.2, w: 0.7, h: 0.7, kind: 'shell' }],
    front: { kind: 'out', tint: rose }, back: { kind: 'in', rooms: ['#c9d0b8', '#c7a7a0'], paper: 1 },
  });
  wall(wx1, zN + 0.25, wx1, zP - 0.25, {
    seed: 13, burnt: true, full: 6.4,
    top: [[0, 6.4], [2.6, 6.2], [3.8, 4.8], [5.4, 4.2], [6.8, 5.6], [8.5, 6.3]],
    holes: [{ u: 1.6, v: 4.1, w: 1.1, h: 1.3, kind: 'win' }, { u: 7.2, v: 4.1, w: 1.1, h: 1.3, kind: 'win' }, { u: 7.2, v: 1.0, w: 1.1, h: 1.4, kind: 'win' }, { u: 3.9, v: 0, w: 3.0, h: 2.7, kind: 'blast' }],
    back: { kind: 'out', tint: rose, slogan: 'CREDERE  OBBEDIRE  COMBATTERE', at: [0.7, 3.25, 0.34] }, front: { kind: 'in', rooms: ['#c9d0b8', '#c7a7a0'], paper: 1 },
  });
  // Against the next house, which still stands: the party wall, with the marks of what went. Thick
  // enough to bury that house's window frames and cornice on this side (up to 0.65 m out from it),
  // which the house that's gone used to hide: nothing of theirs may show here, hanging in the air.
  wall(wx0 + 0.25, zN + 0.42, wx1 - 0.25, zN + 0.42, {
    seed: 17, t: 0.8, burnt: true, top: [[0, 6.4], [9.5, 6.4]], pocks: 14,
    front: { kind: 'in', rooms: ['#c9d0b8', '#c7a7a0'], paper: 1, flue: 4.6 }, back: { kind: 'in', rooms: ['#c9d0b8'] },
  });
  // What's left of the first floor and the roof over it.
  const fy = y + 3.05, zm = (zN + zP) / 2;
  for (let i = 0; i < 6; i++) { const z = zN + 1 + i * 0.5; charred(b, [wx0 + 0.2, fy, z], [wx0 + 3.4 + (i % 3) * 0.7, fy - 0.04 * i, z], 0.17); }   // (each end in its pocket or resting on its neighbours)
  b.box(2.3, 0.05, 2.6, M.darkWood, wx0 + 1.35, fy + 0.085, zN + 2.1, { solid: false });
  for (const [dz, len] of [[-2.8, 3.4], [-1.7, 2.2], [2.9, 4]]) charred(b, [wx0 + 0.1, y + 6.1, zm + dz], [wx0 + len, y + 5.7 - len * 0.16, zm + dz - 0.2], 0.19);   // (rafters: hanging from where the wall still holds them)
  charred(b, [wx1 - 0.1, y + 5.3, zm - 2.6], [wx1 - 2.6, y + 4.5, zm - 2.3], 0.19);
  // Its floors and roof, fallen inside.
  rubble(b, {
    y, seed: 21, burnt: true,
    lobes: [{ x: wx0 + 7, z: zm - 2, r: 2.9, h: 1.0 }, { x: wx0 + 2.2, z: zm + 2.4, r: 2.6, h: 0.75 }, { x: wx1 + 1.2, z: zm - 0.4, r: 2.6, h: 0.9 }],
    keepOff: [[wx0 + 0.3, zm - 1.4, wx0 + 3.6, zm + 0.6], [wx1 - 2.4, zm - 1.4, wx1 + 4, zm + 0.6]],   // (the way in from the door and through the breach)
  });
  // The corner house, spilled over its own ground and out to the east.
  rubble(b, {
    y, seed: 23,
    lobes: [{ x: wx0 + 6.5, z: zS - 4.2, r: 5.4, h: 2.7 }, { x: wx1 + 2.5, z: zS - 5.2, r: 4.6, h: 1.9 }, { x: wx0 + 2.6, z: zS - 3.6, r: 3, h: 1.4 }],
    keepOff: [[wx0 - 3, zS + 0.05, wx1 + 12, zS + 2.2], [wx0 + 5.8, zP + 0.3, wx0 + 8.6, zP + 2]],
    scatter: [[wx1 + 7, zS - 6, 9, 60], [wx0 - 5, zS - 5, 6, 26]],
  });
  // Across the south street: the rest of it, with the lane cleared along the near side.
  rubble(b, {
    y, seed: 29,
    lobes: [{ x: wx0 + 9, z: zS + 6, r: 4.6, h: 2.1 }, { x: wx0 + 12.5, z: zS + 6.4, r: 4, h: 1.7 }, { x: wx0 + 6, z: zS + 5.8, r: 2.6, h: 1 }],
    keepOff: [[wx0 - 6, zS - 1, wx1 + 16, zS + 2.2]],
    scatter: [[wx0 + 12, zS + 1.2, 12, 50]],
  });
  ruinPiece(b, 'girder', wx1 + 1.2, y + 0.9, zS - 4.4, [0.1, 2.3, 0.05], 1);
  ruinPiece(b, 'beam', wx0 + 10.6, y + 1.3, zS + 5, [0.2, 0.7, 0.5], 1);
}

// The valley round the town's hill, made from the terrain kit (world/landforms.js); the town, the
// road, the farm lane, the farm, the crossroads and the lookout's knoll are as they were:
//   a river down the valley east of the town, shallow enough to wade anywhere, reeds on its banks;
//   across it, on a rise due east of the piazza, the old windmill (a ladder inside to a loft whose
//   west window looks at the town's east wall and gate over the river, 240 m off);
//   olive terraces on the slope south-east of the walls; a sunken lane from the river up toward
//   the east gate; a ruined farm north-west of the town with a ladder to its boards.
const MILL = { x: 392, z: -60 }, RUIN = { x: -92, z: -172 };
const RIVER = [[336, -452], [304, -300], [282, -150], [300, 0], [322, 150], [302, 300], [334, 452]];
const EAST_LANE = [[286, -40], [242, -54], [204, -48]];
const TRACKS = [
  { id: 'mill', kind: 'path', path: [[306, -52], [350, -58], [384, -60]] },
  { id: 'ruin', kind: 'path', path: [[-60, -100], [-76, -140], [-88, -164]] },
];
const hill = (x, z) => lerp(H, country(x, z), smoothstep(0, 40, outside(x, z)));   // (the hilltop flattened inside the walls, falling away outside them)
const land = compose(hill, [
  plateau({ area: { ...MILL, r: 14, blend: 44, wobble: 6 }, level: hill(MILL.x, MILL.z) + 8, rough: 0.3 }),
  terraces({ area: { x: 236, z: 96, r: 68, blend: 24, wobble: 10 }, step: 2.6, riser: 0.22 }),
]);
const river = riverBed({ path: RIVER, width: 11, depth: 0.7, banks: 8, rough: 0.7, seed: 1, levels: fall(land, RIVER, { under: 1.6 }) });
const wild = compose(land, [
  river,
  sunkenLane({ path: EAST_LANE, width: 3.2, depth: 1.6, banks: 2.4 }),
  ...TRACKS.map(t => roadBed({ path: t.path, width: 2, shoulder: 3 })),
]);

// Outside the walls, the way a hill town spills down its approach: the borgo, a straggle of
// houses along the road below the west gate (2–3 floors, stepping down the slope, gaps for
// yards and gardens), and the cemetery on the slope below the north wall, walled, cypresses
// round it. Scenery: none of it is entered, and none of it stands on the road, the lane or a
// guard's path. Worked out here so the trees keep off it.
const BORGO = (() => {
  const rng = makeRng(1271), out = [];
  for (const side of [-1, 1]) {
    let x = F.x - HX - 14;
    while (x > F.x - HX - 104) {
      const w = 6 + rng() * 3.5, d = 7 + rng() * 2.5, cx = x - w / 2;
      if (rng() < (x < F.x - HX - 70 ? 0.45 : 0.18)) { x -= 4 + rng() * 9; continue; }   // a yard; the houses thin out down the hill
      out.push({ x: cx, z: roadZ(cx) + side * (7.5 + d / 2 + rng() * 2.5), w, d, floors: 2 + (rng() < 0.4 ? 1 : 0), hip: rng() < 0.3 });
      x -= w + (rng() < 0.3 ? 1.5 + rng() * 2 : 0);
    }
  }
  return out;
})();
const CEMETERY = { x: F.x - 18, z: F.z - HZ - 52, w: 34, d: 24 };
const inBorgo = (x, z, m = 0) => BORGO.some(h => Math.abs(x - h.x) < h.w / 2 + m && Math.abs(z - h.z) < h.d / 2 + m);
// Inside the cemetery wall, only the cypresses' row (1–3 m in from it) may grow.
const inCemetery = (x, z, m = 0) => {
  const dx = CEMETERY.w / 2 - Math.abs(x - CEMETERY.x), dz = CEMETERY.d / 2 - Math.abs(z - CEMETERY.z), e = Math.min(dx, dz);
  if (Math.abs(x - CEMETERY.x) < 4.5 + m && Math.abs(z - (CEMETERY.z - CEMETERY.d / 2 + 4)) < 4.5 + m) return true;   // (the chapel)
  return e > -1 - m && !(e > 1 && e < 3 && m <= 1.5);
};

const map = {
  ruinDust: 1,                         // (ruins.js: the low sun)
  wallStyle: 'umbria',                 // its walls' photographs (public/textures/styles/)
  // Late afternoon: a low golden sun from the west, long shadows down the streets.
  light: { zenith: 71, azimuth: 250, sun: 0xffd09a, sunIntensity: 6.2, hemi: 0.42, hemiSky: 0xa9c0e6, hemiGround: 0x7a6244, env: 0.17, turbidity: 5, rayleigh: 1.8, clouds: 0.38, warmth: 1.05, saturation: 0.98, contrast: 1.12, exposure: 0.74, far: true, cloudShade: 0.55 },   // (grade: Umbria: warm stone, a little less)
  // Under cloud, in rain, mist, snow or dusk (conditions.js): the softer light those were made from.
  softLight: { zenith: 70, azimuth: 250, sun: 0xffc488, sunIntensity: 2.6, turbidity: 7, rayleigh: 1.9, clouds: 0.35, hemiSky: 0xd8d0c0, exposure: 0.9, warmth: 1.2, saturation: 1.06 },
  look: LOOKS.umbria,
  fog: { color: 0xc4c4c0 },   // the haze takes the colour of this sky low on the horizon (and so does the far country's)
  animals: [['cow', 70, 45, 16, 3], ['horse', 28, 32, 8, 1], ['cow', -95, 215, 22, 4], ['goat', -175, 120, 14, 4], ['horse', -150, 205, 8, 1]],   // below the south wall; round the farm
  half: 500, playHalf: 470, focus: { x: F.x, z: F.z, r: 90 }, start: START, navHalf: 310,   // (the guards' map reaches the farm and the crossroads)
  // The hilltop is flattened inside the walls and falls away outside them.
  heightAt: wild,
  waters: wild.waters, wade: 0.9,      // the river (world/waters.js): waded anywhere, by you and by them
  roads: TRACKS,
  // Cypresses round the inside of the cemetery wall, and one or two by the borgo's houses.
  planting(k, c) {
    const { x, z, w, d } = CEMETERY, i = 2;
    k.line('cypress', [[x - w / 2 + i, z - d / 2 + i], [x + w / 2 - i, z - d / 2 + i], [x + w / 2 - i, z + d / 2 - i], [x - w / 2 + i, z + d / 2 - i], [x - w / 2 + i, z - d / 2 + i]],
      { step: 4.5, jitter: 0.15, gap: 0.04, gapLen: [1, 1], s: [0.75, 1], sp: 3 });
    // Olive gardens on the slopes under the walls, south, east and north (the west is the road and
    // the borgo), their rows along the contour.
    for (const [ox, oz, w, d] of [[F.x + 15, F.z + HZ + 38, 120, 42], [F.x + HX + 36, F.z + 5, 40, 110], [F.x + 45, F.z - HZ - 35, 70, 32]])
      k.grid('olive', { x: ox, z: oz, w, d, angle: c.contour(ox, oz), dx: 7.5, dz: 8, miss: 0.1, s: [0.3, 0.85] });
    for (const h of BORGO) if (c.rng() < 0.25) k.group('cypress', h.x + (c.rng() - 0.5) * h.w, h.z + Math.sign(h.z - roadZ(h.x)) * (h.d / 2 + 3.5), 1 + Math.floor(c.rng() * 2), 3, { sp: 2.5 });
  },
  // Built cover (world/cover.js): field and terrace walls, crates, the windmill across the river,
  // the ruined farm; reeds along the river hide you.
  cover: {
    walls: [[[190, 40], [246, 50], [292, 96]], [[176, 132], [232, 160], [280, 150]], [[-150, -150], [-110, -196], [-60, -200]], [[344, -120], [372, -100], [420, -110]], [[350, 10], [400, 0], [430, 30]], [[-20, 180], [40, 196], [90, 176]]],
    crates: [[398, -54, 3], [-86, -166, 3], [262, -44, 3]],
    ruins: [{ ...RUIN, w: 9, d: 6.5, h: 5.4, seed: 47, tint: '#d2bc98', fallen: 3, doors: ['s'], breach: 'w' }],
    windmills: [{ ...MILL }],
    grass: [{ x: 250, z: -100, r: 9 }, { x: 340, z: 40, r: 9 }, { x: -20, z: -160, r: 9 }, { x: 210, z: 10, r: 8 }],
  },
  ground: { bush: 1500, rock1: 450, rock2: 1400, rock3: 110, poppy: 7000, anemone: 3000,
    reed: { n: 2400, where: (at) => at.water != null && at.y > at.water - 0.5 && at.y < at.water + 0.4 } },
  checkGoals: [[380, -52], [-86, -160], [240, -54]],
  // The garrison's places (mission/zones.js): an alarm wakes one, those in earshot send two men,
  // the rest hear by telephone unless their line is cut.
  zones: [
    { id: 'town', name: "the town", x: F.x, z: F.z, r: 100 },
    { id: 'farm', name: "the Contis' farm", x: FARM.x, z: FARM.z, r: 50 },
    { id: 'crossroads', name: "the crossroads", x: CROSS.x, z: CROSS.z, r: 40 },
    { id: 'knoll', name: "the lookout post", x: KNOLL.x, z: KNOLL.z, r: 30 },
  ],
  roadCenterZ: (x) => (x < F.x - HX ? roadZ(x) : NaN),
  keepClear(x, z, margin = 0) {
    if (outside(x, z) < 4 + margin) return true;
    if (x < F.x - HX && Math.abs(z - roadZ(x)) < 5 + margin) return true;
    if (Math.hypot(x - START.x, z - START.z) < 12 + margin) return true;
    if (laneDist(x, z) < 3 + margin || Math.hypot(x - FARM.x, z - FARM.z) < 30 + margin) return true;   // the lane, the farmyard
    if (Math.hypot(x - CROSS.x, z - CROSS.z) < 14 + margin || Math.hypot(x - KNOLL.x, z - KNOLL.z) < 8 + margin) return true;
    if (inBorgo(x, z, 1 + margin) || inCemetery(x, z, margin)) return true;
    return false;
  },
  paint(c, x, z, { road, rock, dirt }) {
    c.lerp(rock, (1 - smoothstep(0, 3, outside(x, z))) * 0.75);          // paving inside the walls
    if (x < F.x - HX) c.lerp(road, 1 - smoothstep(2, 3.5, Math.abs(z - roadZ(x))));
    c.lerp(dirt ?? road, (1 - smoothstep(1.2, 2.4, laneDist(x, z))) * 0.8);          // the farm lane: two ruts of dirt
    if (Math.hypot(x - FARM.x, z - FARM.z) < 20) c.lerp(dirt ?? road, 0.55);     // the trodden farmyard
  },
  truck: { from: -560, stop: -96 },                 // reinforcements come up the road to the gate
  reinforceHome: [-60, 4],
  flee: [6, 40],                                    // the commander runs for the back of the town hall
  routes: {
    // (metres from the piazza's centre; an optional third number is a pause in seconds)
    Commander: [[-1, 24, 22], [0, 19], [0, 2, 16], [-2, -15, 12], [0, 2], [0, 19]],
    'Piazza patrol': [[-14, -10], [14, -10], [14, 10, 6], [-14, 10], [-14, -10, 6]],
    'North patrol': [[-50, -41], [50, -41, 8], [-50, -41, 8]],
    'South patrol': [[-50, 40], [50, 40, 8], [-50, 40, 8]],
    'West patrol': [[-48, -30], [-48, 30, 6], [-48, -30, 6]],
    // Out in the valley (world metres, turned into the piazza's frame below).
    ...rel({
      'Lane patrol': [[FARM.x - 8, FARM.z - 22, 8], [-152, 96], [-172, 48], [-192, 2, 10], [-172, 48], [-152, 96]],
      'Farm sentry': [[-160, 174, 10], [-150, 196], [-118, 196], [-100, 170, 6], [-112, 140], [-150, 140]],
      'Checkpoint patrol': [[CROSS.x + 6, CROSS.z - 10, 8], [CROSS.x - 40, CROSS.z - 10], [CROSS.x - 40, CROSS.z + 12, 6], [CROSS.x + 6, CROSS.z + 12]],
    }),
  },
  pickups: layout,
};

// ---- the town ----
function site(scene) {
  const b = new Builder(scene);
  const P = (rx, rz) => [F.x + rx, F.z + rz];
  const y = H;
  const ladders = [], doors = [], soldiers = [];
  const rng = makeRng(1943);
  const add = (rx, rz, yaw, opts) => {
    const [x, z] = P(rx, rz);
    const s = new Soldier({ position: new THREE.Vector3(x, opts.y ?? y, z), yaw, ...opts });
    scene.add(s.root);
    soldiers.push(s);
    return s;
  };

  // The old walls, with the west gate (the road), and gaps north, east and south.
  const wall = (x0, z0, x1, z1) => {
    const [ax, az] = P(x0, z0), [bx, bz] = P(x1, z1);
    const w = Math.max(1.2, Math.abs(bx - ax)), d = Math.max(1.2, Math.abs(bz - az));
    b.box(w, 10, d, M.stone, (ax + bx) / 2, y - 6, (az + bz) / 2);
  };
  wall(-HX, -HZ, -32, -HZ); wall(-28, -HZ, HX, -HZ);                               // north (gap at x −32…−28)
  wall(-HX, HZ, 40, HZ); wall(44, HZ, HX, HZ);                                     // south (gap at x 40…44)
  wall(-HX, -HZ, -HX, -4); wall(-HX, 4, -HX, HZ);                                  // west, the gate at z −4…4
  wall(HX, -HZ, HX, 19); wall(HX, 24, HX, HZ);                                     // east (gap at z 19…24)
  for (const s of [-1, 1]) { const [x, z] = P(-HX, s * 4.6); b.box(1.6, 5.2, 1.6, M.stone, x, y, z); }   // gate towers

  // The piazza: a fountain in the middle.
  {
    const [x, z] = P(0, 0), model = propModel('fountain', { x: 4.6, y: 3.0, z: 4.6 }, { stretch: true });
    const hide = new THREE.MeshBasicMaterial({ visible: false });
    b.box(4, 0.7, 4, model ? hide : M.stone, x, y, z); b.box(0.8, 1.8, 0.8, model ? hide : M.stone, x, y + 0.7, z);
    if (model) { model.position.set(x, y, z); b.group.add(model); }
  }

  // The church: a tall nave you can walk into, pews and an altar; the bell tower beside it.
  let church;
  {
    const [x, z] = P(0, -27);
    church = building(b, {
      x, z, y, w: 14, d: 20, floors: 1, h: 9, mat: M.stone, roof: 'gable',
      openings: [
        { side: 's', at: 0, w: 2.0, h: 3.4, door: true },
        ...[-6, -1, 4].map(at => ({ side: 'e', at, w: 1.2, h: 2.6, sill: 4.4, window: true })),
        ...[-6, -1, 4].map(at => ({ side: 'w', at, w: 1.2, h: 2.6, sill: 4.4, window: true })),
      ],
    });
    doors.push(...church.doors);
    for (let r = 0; r < 6; r++) for (const s of [-1, 1]) b.box(4.2, 0.9, 0.6, M.darkWood, x + s * 3.2, y, z + 5.5 - r * 2.0);   // pews
    b.box(3, 1.1, 1.4, M.stone, x, y, z - 8.2);                                                                              // altar
    church.docAt = new THREE.Vector3(x + 0.6, y + 1.12, z - 8.2);
  }
  // The bell tower: a hollow stone shaft, a ladder inside up to the belfry 18 m up, two spotters.
  const T = P(10.5, -34), TS = 6, TOP = y + 18;
  {
    const [tx, tz] = T, t = 0.4, hw = TS / 2;
    b.box(TS, 18, t, M.stone, tx, y, tz - hw + t / 2);                                       // north
    b.box(t, 18, TS - 2 * t, M.stone, tx - hw + t / 2, y, tz);                               // west
    b.box(t, 18, TS - 2 * t, M.stone, tx + hw - t / 2, y, tz);                               // east
    b.box((TS - 1.3) / 2, 18, t, M.stone, tx - hw + (TS - 1.3) / 4, y, tz + hw - t / 2);     // south, a doorway in the middle
    b.box((TS - 1.3) / 2, 18, t, M.stone, tx + hw - (TS - 1.3) / 4, y, tz + hw - t / 2);
    b.box(1.3, 18 - 2.4, t, M.stone, tx, y + 2.4, tz + hw - t / 2);
    // The belfry floor, open over the ladder (north side).
    b.box(TS, 0.25, TS - 1.4, M.wood, tx, TOP - 0.25, tz + 0.7);
    for (const sx of [-1, 1]) b.box(hw - 0.7, 0.25, 1.4, M.wood, tx + sx * (0.7 + (hw - 0.7) / 2), TOP - 0.25, tz - hw + 0.7);
    // A railing round the hatch (you come up facing it; the ladder passes through).
    b.box(1.5, 0.95, 0.06, M.darkWood, tx, TOP, tz - 1.62);
    for (const sx of [-1, 1]) b.box(0.06, 0.95, 1.0, M.darkWood, tx + sx * 0.74, TOP, tz - 2.1);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(0.8, 3.4, 0.8, M.stone, tx + dx * (hw - 0.4), TOP, tz + dz * (hw - 0.4));   // pillars
    for (const [dx, dz, w, d] of [[0, -hw + 0.2, TS, 0.4], [0, hw - 0.2, TS, 0.4], [-hw + 0.2, 0, 0.4, TS], [hw - 0.2, 0, 0.4, TS]]) b.box(w, 1.0, d, M.stone, tx + dx, TOP, tz + dz);   // parapet
    b.box(TS + 0.6, 0.35, TS + 0.6, M.roof, tx, TOP + 3.4, tz);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 0.9, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x6b5a3a, metalness: 0.8, roughness: 0.4, side: THREE.DoubleSide }));
    bell.position.set(tx, TOP + 2.3, tz);
    b.group.add(bell);
    // The ladder up the inside of the north wall, through the opening.
    const lz = tz - hw + t + 0.1;
    for (const dx of [-0.3, 0.3]) b.box(0.07, 19, 0.07, M.wood, tx + dx, y, lz, { solid: false });
    for (let i = 0; i < 44; i++) b.box(0.6, 0.05, 0.05, M.wood, tx, y + 0.35 + i * 0.4, lz, { solid: false });
    ladders.push({ foot: new THREE.Vector3(tx, y, lz + 0.45), topSpot: new THREE.Vector3(tx, TOP, lz + 1.6), bottom: y, top: TOP, yaw: 0 });
    add(10.5 - 1.3, -34 + 1.2, -Math.PI * 0.75, { y: TOP, name: 'Bell spotter', stance: 'alert', look: 'guardCamo' });
    add(10.5 + 1.3, -34 - 0.2, Math.PI * 0.85, { y: TOP, name: 'Bell spotter', stance: 'alert' });
  }

  // The town hall: the Gestapo's. Ground floor: guard room (west), hall with the stairs, radio
  // room (east). Upstairs: the commander's office (west, the safe) and the records room (east).
  const [hx, hz] = P(0, 27), hh = 3.4;
  const hall = building(b, {
    x: hx, z: hz, y, w: 22, d: 12, floors: 2, h: hh, mat: M.plaster2, roof: 'flat',
    openings: [
      { side: 'n', at: 0, w: 1.6, h: 2.4, door: true },
      { side: 's', at: -6, w: 1.1, door: true },
      ...[-9, -6, 6, 9].map(at => ({ side: 'n', at, w: 1.1, window: true })),
      ...[-9, -3, 3, 9].map(at => ({ side: 'n', at, w: 1.1, window: true, floor: 1 })),
      ...[-2, 3, 8].map(at => ({ side: 's', at, w: 1.1, window: true })),
      ...[-8, -3, 3, 8].map(at => ({ side: 's', at, w: 1.1, window: true, floor: 1 })),
      { side: 'e', at: 0, w: 1.1, window: true }, { side: 'w', at: 0, w: 1.1, window: true },
      { side: 'e', at: 0, w: 1.1, window: true, floor: 1 }, { side: 'w', at: 0, w: 1.1, window: true, floor: 1 },
    ],
    stairs: { at: [2.5, 3.5], dir: 'n', w: 1.0 },
    walls: [0, 1].flatMap(f => [
      { axis: 'z', at: -4, from: -5.85, to: 5.85, floor: f, openings: [{ at: f ? -3 : 2, w: 1.0, door: true }] },
      { axis: 'z', at: 4, from: -5.85, to: 5.85, floor: f, openings: [{ at: f ? -3 : 2, w: 1.0, door: true }] },
    ]),
  });
  doors.push(...hall.doors);
  const up = y + hh;
  furniture.table(b, hx - 7.5, y, hz, 2.0, 1.0);                   // guard room
  furniture.cabinet(b, hx - 10.4, y, hz + 3.5, 0.45, 1.6);
  furniture.table(b, hx + 7.5, y, hz - 2.5, 2.0, 0.9);             // radio room
  furniture.crates(b, hx + 9.5, y, hz + 3.2, 2);
  furniture.desk(b, hx - 7.5, up, hz + 1.0);                       // the commander's office
  furniture.shelf(b, hx - 7.5, up, hz + 5.4);
  for (const dz of [-4, -1.5, 1, 3.5]) furniture.cabinet(b, hx + 10.4, up, hz + dz, 0.45, 1.2);   // records
  furniture.table(b, hx + 7, up, hz, 1.6, 0.9);
  hall.safe = { at: new THREE.Vector3(hx - 10.3, up, hz - 4.9), yaw: Math.PI / 2 };
  hall.docs = {
    desk: new THREE.Vector3(hx - 7.6, up + 0.79, hz + 0.9),
    records: new THREE.Vector3(hx + 7, up + 0.79, hz),
    radio: new THREE.Vector3(hx + 7.3, y + 0.79, hz - 2.4),
    guardroom: new THREE.Vector3(hx - 7.4, y + 0.79, hz + 0.1),
  };
  // A radio mast on the roof.
  { const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 7, 6), M.metal); mast.position.set(hx + 8, y + 2 * hh + 3.5, hz + 3); b.group.add(mast); }

  // The borgo and the cemetery (BORGO, CEMETERY above), on their own slope: each house on the
  // lowest ground under it, its walls going down into the hill.
  for (const h of BORGO) {
    const gy = Math.min(...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => wild(h.x + sx * h.w / 2, h.z + sz * h.d / 2))) - 0.3;
    const hgt = h.floors * 3.1 + 0.3, mat = plasterFor(h.x * 1.3, h.z * 1.9);
    b.box(h.w, hgt, h.d, mat, h.x, gy, h.z);
    if (h.hip) b.hip(h.w, Math.min(2, Math.min(h.w, h.d) * 0.28), h.d, M.roof, h.x, gy + hgt, h.z);
    else b.gable(h.w, 1.8, h.d, M.roof, h.x, gy + hgt, h.z, 0, { wall: mat });
    b.windows(h.x, h.z, h.w, h.d, gy + 0.3, h.floors);
  }
  {
    const { x, z, w, d } = CEMETERY, t = 0.5;
    for (const [cx, cz, ww, dd] of [[x, z - d / 2, w, t], [x, z + d / 2, w, t], [x - w / 2, z, t, d], [x + w / 2, z, t, d]]) {
      const gy = Math.min(wild(cx - ww / 2, cz - dd / 2), wild(cx + ww / 2, cz + dd / 2)) - 0.4;
      if (cz === z + d / 2) {                                   // the south wall, toward the town: a gate in it
        for (const s2 of [-1, 1]) b.box(w / 2 - 1.6, 2.3, t, M.plaster, x + s2 * (w / 4 + 0.8), gy, cz);
      } else b.box(ww, 2.3, dd, M.plaster, cx, gy, cz);
    }
    const chapel = { x: x, z: z - d / 2 + 4 };                  // the chapel against the north wall
    const cg = wild(chapel.x, chapel.z) - 0.3;
    b.box(5, 4.2, 6, M.plaster, chapel.x, cg, chapel.z);
    b.gable(6, 1.8, 5, M.roof, chapel.x, cg + 4.2, chapel.z, Math.PI / 2, { wall: M.plaster });
  }

  // Rows of terraced houses with alleys between them. Some have flat roofs (and a ladder up).
  const roofs = [];
  const house = (cx, cz, w, d, floors, flat, enter) => {
    rng();                                           // (the draw that used to pick its plaster: keeps the town's layout as it was)
    const hgt = floors * 3.2, mat = plasterFor(cx, cz);   // each house its own colour
    if (SHELLED.includes(`${Math.round(cx - F.x)},${Math.round(cz - F.z)}`)) return { cx, cz, top: y + hgt, flat: false, w, d };   // (shelledBlock, below)
    if (enter) {
      const hb = building(b, { x: cx, z: cz, y, w, d, floors: 2, h: 3.2, mat, roof: flat ? 'flat' : 'gable',
        openings: [{ side: enter, at: 0, w: 1.2, door: true }, { side: enter, at: w / 2 - 1.5, w: 1.0, window: true, floor: 1 }],
        stairs: { at: [w / 2 - 1.4, d / 2 - 1.0], dir: 'n', w: 0.9 } });
      doors.push(...hb.doors);
      return { cx, cz, top: y + 6.4, flat, hb, w, d };
    }
    b.box(w, hgt, d, mat, cx, y, cz);
    if (flat) for (const [dx, dz, ww, dd] of [[0, -d / 2, w, 0.25], [0, d / 2, w, 0.25]]) b.box(ww, 0.7, dd, mat, cx + dx, y + hgt, cz + dz);
    else {
      // Roofs vary along a row: most ridges along the street, some hipped, some turned to the street.
      const r = houseLook(cx, cz).r(55);
      if (r < 0.25) b.hip(w, Math.min(2.2, Math.min(w, d) * 0.3), d, M.roof, cx, y + hgt, cz);
      else if (r < 0.5) b.gable(d, Math.min(2.4, w * 0.3), w, M.roof, cx, y + hgt, cz, Math.PI / 2, { wall: mat });
      else b.gable(w, 2.0, d, M.roof, cx, y + hgt, cz, 0, { wall: mat });
    }
    b.windows(cx, cz, w, d, y, floors);
    return { cx, cz, top: y + hgt, flat, w, d };
  };
  // A row along x (rz fixed) from x0 to x1; `face`: the side on the street; one walk-in house at `enterAt`.
  const rowX = (x0, x1, rz, d, face, enterAt = null) => {
    let x = x0, i = 0;
    while (x < x1 - 4) {
      const w = Math.min(x1 - x, 7 + rng() * 4);
      const floors = 2 + (rng() < 0.4 ? 1 : 0), flat = rng() < 0.35;
      const [cx, cz] = P(x + w / 2, rz);
      const enter = enterAt !== null && x <= enterAt && x + w > enterAt ? face : null;
      roofs.push({ ...house(cx, cz, w, d, enter ? 2 : floors, flat, enter), face });
      x += w;
      if (++i % 3 === 0) x += 3;            // an alley
    }
  };
  const rowZ = (z0, z1, rx, w, skip = null) => {
    let z = z0, i = 0;
    while (z < z1 - 4) {
      const d = Math.min(z1 - z, 7 + rng() * 4);
      if (!(skip && z + d > skip[0] && z < skip[1])) {
        const [cx, cz] = P(rx, z + d / 2);
        roofs.push({ ...house(cx, cz, w, d, 2 + (rng() < 0.4 ? 1 : 0), rng() < 0.3, null), face: null });
      }
      z += d;
      if (++i % 3 === 0) z += 3;
    }
  };
  rowX(-70, 70, -52, 10, 's', -30);                  // north row (a walk-in house at x −30)
  rowX(-70, 70, 52, 10, 'n', 25);                    // south row (a walk-in house at x 25)
  rowZ(-42, 42, -62, 10, [-5, 5]);                   // west rows, the gate street between
  rowZ(-42, 42, 62, 10, [-5, 5]);                    // east rows
  rowZ(-40, -14, -27, 10); rowZ(14, 40, -27, 10);    // inner blocks beside the piazza
  rowZ(-40, -22, 28, 10); rowZ(14, 40, 28, 10);
  // Ladders up to some flat roofs on the rows' street sides.
  let nLadders = 0;
  for (const r of roofs) {
    if (!r.flat || r.hb || !r.face || nLadders >= 4) continue;
    const s = r.face === 's' ? 1 : -1;
    ladders.push(ladder(b, { x: r.cx + 1.5, z: r.cz + s * (r.d / 2 + 0.08), y, top: r.top, face: r.face }));
    r.ladder = true; nLadders++;
  }
  shelledBlock(b, y, P);
  const walkIns = roofs.filter(r => r.hb);

  // Vehicles: the Gestapo's staff car outside the town hall, a truck inside the gate.
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  const [kx, kz] = P(15, 16);
  const kubel = vehicleModel('car');
  kubel.position.set(kx, y, kz); kubel.rotation.y = Math.PI / 2;
  b.group.add(kubel);
  b.box(2.6, 0.9, 1.6, hidden, kx + 0.4, y + 0.3, kz);
  const carEngine = b.box(0.9, 0.75, 1.5, hidden, kx - 1.3, y + 0.45, kz);
  const [ux, uz] = P(-50, 9);
  const truck = vehicleModel('truck');
  truck.position.set(ux, y, uz); truck.rotation.y = -Math.PI / 2;
  b.group.add(truck);
  b.box(3.6, 2.4, 2.3, hidden, ux + 1.2, y + 0.35, uz);
  b.box(1.2, 2.0, 2.1, hidden, ux - 1.2, y + 0.35, uz);
  const truckEngine = b.box(1.2, 1.25, 1.8, hidden, ux - 2.4, y + 0.5, uz);

  // The alarm siren on the piazza (cut its wire at the junction box).
  const [sx, sz] = P(15, -11);
  const siren = sirenPole(b, sx, y, sz);

  // Sandbags at the gate.
  for (const s of [-1, 1]) { const [x, z] = P(-68, s * 3.2); b.box(1.6, 0.8, 0.5, M.sandbag, x, y, z); }
  {   // and a machine-gun nest beside it, covering the road in
    const [x, z] = P(-64, 9), nest = propModel('mgNest', { x: 3.2, y: 1.3, z: 3.2 }, { stretch: true });
    if (nest) {
      nest.position.set(x, y, z); nest.rotation.y = Math.PI / 2; b.group.add(nest);
      b.box(0.6, 0.95, 3.0, new THREE.MeshBasicMaterial({ visible: false }), x - 1.3, y, z);   // its front wall, for cover
    }
  }

  // The garrison.
  add(-1, 24, Math.PI, { officer: true, name: 'Commander' });
  add(0.8, 19.2, Math.PI, { name: 'Hall guard', stance: 'alert', look: 'guardSergeant' });
  add(-7.5, 25.5, 0, { name: 'Clerk', look: 'officerLieutenant' });
  add(-14, -10, 0, { name: 'Piazza patrol', stance: 'alert' });
  add(-50, -41, Math.PI / 2, { name: 'North patrol' });
  add(-50, 40, Math.PI / 2, { name: 'South patrol', look: 'guardItalian' });
  add(-48, -30, 0, { name: 'West patrol', look: 'guardSergeant' });
  add(-44, -28, Math.PI / 2, { name: 'Flamethrower', stance: 'alert', look: 'guardFlamer' });   // (for clearing houses: he comes for you, world/flamer.js)
  add(-70, -2.5, -Math.PI / 2, { name: 'Gate guard', stance: 'alert' });
  add(-70, 2.5, -Math.PI / 2, { name: 'Gate guard', stance: 'alert' });
  add(13, 18, -Math.PI / 2, { name: 'Driver' });
  // A sentry on a flat roof on the south side, watching the slope.
  const sentryRoof = roofs.find(r => r.flat && !r.hb && r.cz > F.z + 40 && r.cx > F.x + 10) ?? roofs.find(r => r.flat && !r.hb);
  if (sentryRoof) add(sentryRoof.cx - F.x, sentryRoof.cz - F.z, 0, { y: sentryRoof.top, name: 'Roof sentry', stance: 'alert', look: 'guardCamo' });

  const valley = countryside(b, scene, soldiers, ladders, doors);

  const dressed = dressProps(scene, dressing(), map.heightAt, b.boxes, vehicleModel);
  b.solids.push(...dressed.solids); b.boxes.push(...dressed.boxes);

  ladders.push(...buildCover(b).ladders);          // the walls, crates, mill and ruin of the map's `cover`, and the ladders up them
  return {
    solids: b.solids, boxes: b.boxes, soldiers, ladders, doors, siren,
    spawn: new THREE.Vector3(START.x, map.heightAt(START.x, START.z), START.z),
    staffCar: { engine: carEngine, parts: [kubel.userData.mesh], title: 'STAFF CAR ENGINE' },
    vehicles: [{ title: 'TRUCK ENGINE', engine: truckEngine, parts: [truck.userData.mesh] }, valley.truck],
    valley,
    hall, church, walkIns, towerTop: new THREE.Vector3(T[0], TOP, T[1]), towerTops: [new THREE.Vector3(T[0], TOP, T[1])],
  };
}

// ---- the valley: the Contis' farm, the crossroads checkpoint, the lookout on the knoll ----
function countryside(b, scene, soldiers, ladders, doors) {
  const g = (x, z) => map.heightAt(x, z);
  const add = (x, z, yaw, opts) => {
    const s = new Soldier({ position: new THREE.Vector3(x, opts.y ?? g(x, z), z), yaw, ...opts });
    scene.add(s.root);
    soldiers.push(s);
    return s;
  };
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  const out = {};

  // The farm: the house on the east side of the yard, the barn open to it on the south, a well.
  const fy = g(FARM.x, FARM.z);
  const house = building(b, {
    x: FARM.x + 16, z: FARM.z, y: fy, w: 8, d: 12, floors: 2, h: 3.0, mat: M.plaster, roof: 'gable',
    openings: [
      { side: 'w', at: -2, w: 1.1, h: 2.2, door: true },
      { side: 'w', at: 3, w: 1.0, h: 1.2, sill: 1.0, window: true }, { side: 'e', at: 0, w: 1.0, h: 1.2, sill: 1.0, window: true },
      { side: 'w', at: -2, w: 1.0, h: 1.2, sill: 1.0, floor: 1, window: true }, { side: 'w', at: 3, w: 1.0, h: 1.2, sill: 1.0, floor: 1, window: true },
      { side: 'n', at: 0, w: 1.0, h: 1.2, sill: 1.0, window: true },
    ],
  });
  doors.push(...house.doors);
  furniture.table(b, FARM.x + 17.5, fy, FARM.z + 3, 1.4, 0.8);
  out.docAt = new THREE.Vector3(FARM.x + 17.5, fy + 0.79, FARM.z + 3);
  // The barn: posts and a tiled roof over a floor of straw, open to the yard.
  const bx = FARM.x - 2, bz = FARM.z + 18;
  for (const dx of [-7, -2.3, 2.3, 7]) for (const dz of [-3.6, 3.6]) b.box(0.3, 4.2, 0.3, M.darkWood, bx + dx, fy, bz + dz);
  b.box(14.6, 3.4, 0.3, M.stone, bx, fy, bz + 3.8);                                   // the back wall
  b.box(15.4, 0.25, 8.4, M.roof, bx, fy + 4.2, bz, { solid: false });
  b.box(13.6, 0.1, 7, M.straw ?? M.wood, bx, fy + 0.02, bz, { solid: false });
  // The arrest squad's truck in the yard, nose to the gate, and the sergeant's motorcycle.
  const truck = vehicleModel('truck');
  const [tx, tz] = [FARM.x - 4, FARM.z - 4];
  truck.position.set(tx, g(tx, tz), tz); truck.rotation.y = -Math.PI * 0.6;
  b.group.add(truck);
  const ty = g(tx, tz), fwd = new THREE.Vector3(Math.sin(truck.rotation.y), 0, Math.cos(truck.rotation.y));
  const engineAt = new THREE.Vector3(tx, 0, tz).addScaledVector(fwd, 2.4);
  b.box(2.6, 2.4, 2.6, hidden, tx - fwd.x * 1.2, ty + 0.35, tz - fwd.z * 1.2);
  const engine = b.box(1.3, 1.25, 1.3, hidden, engineAt.x, ty + 0.5, engineAt.z);
  out.truck = { title: 'ARREST TRUCK ENGINE', engine, parts: [truck.userData.mesh] };
  out.truckAt = new THREE.Vector3(tx, ty, tz);
  // Its crew and the billet's guards.
  add(FARM.x + 11, FARM.z - 3, -Math.PI / 2, { name: 'Farm guard', stance: 'alert' });                // at the house door
  add(-160, 174, -Math.PI / 2, { name: 'Farm sentry' });                                               // walking the farm round
  add(FARM.x + 2, FARM.z - 6, Math.PI, { name: 'Truck driver', look: 'guardPionier' });
  add(FARM.x + 15, FARM.z + 3, -Math.PI / 2, { name: 'Gestapo sergeant', look: 'guardSergeant' });   // in the kitchen, over his lists
  add(FARM.x - 8, FARM.z - 22, 0, { name: 'Lane patrol' });
  add(FARM.x - 6, FARM.z - 24, 0, { name: 'Lane patrol', look: 'guardItalian' });   // (an Italian Republican militiaman)

  // The crossroads checkpoint: a barrier (raised), a sentry box, sandbags, the field telephone on a pole.
  const cy = g(CROSS.x, CROSS.z);
  b.box(0.35, 1.1, 0.35, M.darkWood, CROSS.x + 4, cy, CROSS.z - 6);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 7), new THREE.MeshStandardMaterial({ color: 0xc23b2c, roughness: 0.7 }));
  bar.position.set(CROSS.x + 4, cy + 1.1 + 3.3 * Math.sin(1.2) / 2, CROSS.z - 6 + 3.5 * Math.cos(1.2)); bar.rotation.x = -1.2; bar.castShadow = true;
  b.group.add(bar);
  for (let i = 0; i < 3; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.9), new THREE.MeshStandardMaterial({ color: 0xece6d6, roughness: 0.7 })); st.position.set(0, 0, -2.6 + i * 2.2); bar.add(st); }
  const phone = { pole: new THREE.Vector3(CROSS.x - 3, cy, CROSS.z - 9) };
  b.box(0.22, 6, 0.22, M.wood, phone.pole.x, cy, phone.pole.z);
  out.junction = b.box(0.4, 0.5, 0.25, M.metal, phone.pole.x, cy + 1.2, phone.pole.z + 0.2, { solid: false });
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 4.8, 5), new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6 }));
  line.position.set(phone.pole.x + 0.12, cy + 3.6, phone.pole.z + 0.12); b.group.add(line);
  out.phoneLine = line;
  out.phoneAt = new THREE.Vector3(phone.pole.x, cy, phone.pole.z + 0.9);
  add(CROSS.x + 6, CROSS.z - 3, -Math.PI / 2, { name: 'Checkpoint guard', stance: 'alert' });
  add(CROSS.x + 6, CROSS.z + 3, -Math.PI / 2, { name: 'Checkpoint guard', stance: 'alert', look: 'guardMP' });   // (field police at the crossroads)
  add(CROSS.x - 2, CROSS.z - 11, 0, { name: 'Telephonist', look: 'guardPionier' });
  add(CROSS.x + 6, CROSS.z - 10, Math.PI / 2, { name: 'Checkpoint patrol' });

  // The lookout on the knoll: a ring of sandbags, a man with field glasses and his radio operator.
  const ky = g(KNOLL.x, KNOLL.z);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.4, x = KNOLL.x + Math.cos(a) * 2.8, z = KNOLL.z + Math.sin(a) * 2.8;
    if (i === 7) continue;                                                                // (the way in)
    b.box(1.8, 0.5, 0.6, M.sandbag, x, g(x, z) - 0.05, z, { rotY: -a + Math.PI / 2 });
    b.box(1.6, 0.45, 0.55, M.sandbag, x, g(x, z) + 0.42, z, { rotY: -a + Math.PI / 2, solid: false });
  }
  const toRidge = Math.atan2(START.x - KNOLL.x, START.z - KNOLL.z);
  add(KNOLL.x + 0.6, KNOLL.z + 0.4, toRidge, { name: 'Hill lookout', stance: 'alert', look: 'guardCamo' });
  add(KNOLL.x - 0.9, KNOLL.z - 0.6, toRidge + 2.2, { name: 'Lookout radioman' });
  return out;
}

// Set dressing: carts and barrels in the streets, a well, sentry boxes at the gates, the road's
// telegraph poles and signpost, haystacks and wire outside the walls.
function dressing() {
  const poles = [-20, -60, -100, -140, -180].map(x => ['pole', x, roadZ(x) + 6]);   // (the telephone line from the crossroads up to the town)
  return [
    ...poles, ['signpost', -6, -70, 0.4],
    ['well', 110, -70], ['cart', 60, -45, 0.4], ['cart', 125, -55, -0.6], ['barrels', 40, -80, Math.PI / 2], ['barrels', 128, -90, 0],
    ['motorcycle', 100, -38, 0.3], ['truck', -14, -72, Math.PI / 2], ['halftrack', -8, -50, Math.PI / 2], ['kitchen', 100, -82, 0.2],
    ['supplies', 66, -24],
    ['sentryBox', 6, -68, Math.PI / 2], ['sentryBox', 56, -129, 0], ['sentryBox', 127, 8, Math.PI], ['sentryBox', 161, -46, -Math.PI / 2],
    ['sandbags', 50, -119, 0], ['sandbags', 151, -45, Math.PI / 2], ['pak40', 110, 13, Math.PI / 2],
    ['haystack', 40, 18], ['haystack', 58, 24], ['haystack', -20, -100], ['wire', 90, 12, 0], ['wire', 150, 10, 0],
    ['marketStall', 80, -48, 0], ['marketStall', 72, -51, 0.2], ['cafeSet', 96, -45], ['cafeSet', 99, -50, 1], ['fiat', 110, -52, 0.4],
    ['horseCart', 35, -100, 1.2], ['rock', 10, 62], ['rock', 185, 30, 1], ['rock', -60, -150, 2],
    // The farm: a well in the yard, hay, a cart, the field kitchen; vines down the slope to the south-west.
    ['well', FARM.x - 10, FARM.z + 2], ['haystack', FARM.x - 18, FARM.z + 26], ['haystack', FARM.x + 26, FARM.z + 22], ['cart', FARM.x - 16, FARM.z - 10, 0.8],
    ['kitchen', FARM.x + 9, FARM.z + 10, Math.PI / 2], ['barrels', FARM.x + 12, FARM.z - 10], ['motorcycle', FARM.x + 8, FARM.z - 14, 1.2],
    ...[0, 1, 2, 3, 4, 5].map(i => ['vineRow', FARM.x - 60 + i * 5, FARM.z + 40, 0.15]), ...[0, 1, 2, 3, 4].map(i => ['vineRow', FARM.x - 52 + i * 5, FARM.z + 62, 0.15]),
    // The crossroads: a sentry box, sandbags across the road's edge, a signpost, a cart pushed off the road.
    ['sentryBox', CROSS.x + 8, CROSS.z - 9, 0], ['sandbags', CROSS.x + 9, CROSS.z + 8, 0], ['signpost', CROSS.x - 6, CROSS.z + 8, 0.6], ['supplies', CROSS.x - 8, CROSS.z - 14],
    ['horseCart', -240, -40, 0.4], ['rock', -110, 60, 1], ['rock', -230, 120, 2], ['haystack', -185, 140], ['haystack', -60, 180],
  ];
}

// ---- what's to be found ----
function layout({ world, on }) {
  const P = (rx, rz, yy) => on(F.x + rx, F.z + rz, yy);
  const sp = world.spawn;
  const boxes = [
    { kind: 'parts', where: 'gate street', at: P(-52, 3) },
    { kind: 'parts', where: 'behind the church', at: P(-9, -40) },
    { kind: 'parts', where: 'the south alley', at: P(36, 44) },
    { kind: 'parts', where: 'by the east gap', at: P(70, 22) },
    { kind: 'weapon', weapon: 'mg42', where: 'the radio room', at: P(9, 27.5) },
  ];
  for (const [type, rx, rz] of [
    ['ammo', -16, 12], ['medical', 16, -12], ['explosives', -40, -38], ['ammo', 44, -38], ['bottles', -40, 44],
    ['heavy', 48, 30], ['ammo', -71, -40], ['medical', -71, 40], ['explosives', 71, -40], ['bottles', 20, -42],
  ]) boxes.push({ kind: 'supply', type, where: type, at: P(rx, rz) });
  // Out on the slopes and the ridge.
  for (const [type, x, z] of [['ammo', sp.x + 6, sp.z + 3], ['medical', sp.x + 4, sp.z - 6], ['explosives', FARM.x + 3, FARM.z + 19], ['ammo', CROSS.x - 9, CROSS.z - 12], ['medical', KNOLL.x + 1.5, KNOLL.z - 1.5], ['ammo', -40, 40]]) {
    boxes.push({ kind: 'supply', type, where: type, at: on(x, z) });
  }
  const benches = [
    { where: 'start', at: on(sp.x + 2.5, sp.z - 4) },
    { where: 'the gate street', at: P(-46, -6) },
  ];
  return { boxes, benches };
}

// ---- documents, the safe, the objectives ----
const SAFE = { id: 'gestapo-safe', name: 'THE GESTAPO SAFE', combination: '27 – 11 – 09' };

function intel(it, world, { pickups, arsenal, mission, hotspots }) {
  const h = world.site.hall;
  it.addSafe({
    ...SAFE, at: h.safe.at, yaw: h.safe.yaw, objective: 'safe', objectiveText: 'THE ARREST LISTS TAKEN',
    docs: [{ id: 'town-lists', title: 'Arrest lists',
      text: 'Geheime Staatspolizei, Aussenstelle.\n\nTo be arrested at dawn on Sunday and held in the town hall cellars for transport north:\n\n' +
        'The priest, Don Anselmo. The baker Ruggeri and both sons. The schoolteacher Maria Conti. Seven others named below, all suspected of carrying messages for the partisans.\n\n' +
        'The informant\'s name is not to be written down. — W.' }],
    contents: () => {
      const got = [];
      const part = pickups?.givePart?.();
      if (part) got.push(`part: ${part.name}`);
      if (arsenal) { arsenal.weapons.pistol.reserve += 8; got.push('+8 pistol rounds'); }
      return got;
    },
  });
  it.addDocument({ id: 'town-combination', title: 'Memo: the office safe', at: h.docs.records, reveals: SAFE.id,
    text: `The office safe has been reset after Unterscharführer Brandt's transfer.\nNew combination: ${SAFE.combination}.\n\nOne copy only. Keep it in the records room, not in the office. — W.` });
  it.addDocument({ id: 'town-roster', title: 'Duty roster', at: h.docs.guardroom,
    text: 'Bell tower: two men, changed at 06:00 and 18:00. They see the whole valley road and the ridge to the south-west.\nGate: two men. Piazza, streets: one each.\n' +
      'The commander walks to the church every day after lunch. He does not like to be kept waiting.' });
  it.addDocument({ id: 'town-radio', title: 'Radio log', at: h.docs.radio,
    text: '11:40  COAST to BELL: a truck of reinforcements stands by at the crossroads. 6 minutes up the hill road.\n12:05  BELL to COAST: understood. Siren on the piazza if needed.' });
  it.addDocument({ id: 'town-orders', title: 'An order from Verona', at: h.docs.desk,
    text: 'Weiss —\n\nThe arrests are to proceed on Sunday as planned. The town is to understand what it means to shelter bandits. Report when done.\n\n— Kommandeur der Sipo, Verona' });
  it.addDocument({ id: 'town-sermon', title: "The priest's notes", at: world.site.church.docAt,
    text: 'For Sunday: "Do not be afraid." The bells have been silent since they came. If anything happens to me, the children are to go to the Contis\' farm in the valley.' });
  // In the walk-in houses: a partisan's note and a child's drawing of the bell tower.
  const [w1, w2] = world.site.walkIns;
  if (w1) it.addDocument({ id: 'town-partisan', title: 'A note under a floorboard', at: new THREE.Vector3(w1.cx - 1, w1.top - 6.4 + 0.08, w1.cz),
    text: 'Englishman — the spotters in the tower cannot see the alley behind the church, nor the roofs on the south side. The gate guards drink after dark. ' +
      'Weiss keeps his own copy of the safe number in his pocket. Good luck. — A friend.' });
  if (w2) it.addDocument({ id: 'town-drawing', title: "A child's drawing", at: new THREE.Vector3(w2.cx + 1, w2.top - 3.2 + 0.05, w2.cz),
    text: 'A crayon drawing of the bell tower with two little soldiers at the top, and a big sun.\n\nOn the back, in a child\'s hand: "Papa says the bell will ring again when they are gone."' });
  // Out in the valley: the transport order on the sergeant's table at the farm, and the field
  // telephone at the crossroads (cut it and the town can't call up the reinforcements).
  const v = world.site.valley;
  it.addDocument({ id: 'town-transport', title: 'Transport order', at: v.docAt,
    text: 'Aussenkommando, San Vito. One truck, one driver, two men to report to the town hall at 05:00 on Sunday.\n\n' +
      'Twelve persons to be taken to Verona. No stops. The farm people here are to be kept to the house until the truck has gone.\n\n— Scharführer Lenz' });
  // Cut it by hand, quietly, or put a bullet through the box from wherever you can see it.
  const phoneDown = () => { v.phoneLine.visible = false; v.phoneCut = true; mission.ai.radioDown = true; };
  const phoneShot = () => { phoneDown(); v.junction.rotation.z = 0.5; v.junction.position.y -= 0.12; };   // (the box hanging off its bracket)
  it.addLever({ at: v.phoneAt, label: 'CUT THE TELEPHONE LINE TO THE TOWN', busy: 'CUTTING THE LINE…', time: 2.5,
    onUse: () => { phoneDown(); phoneBox.broken = true; mission.audio.click?.(0, 1800, 0.4); } });
  const phoneLever = it.levers.at(-1);
  const phoneBox = hotspots.add({ kind: 'phone', title: 'FIELD TELEPHONE', meshes: [v.junction], onHit: (h) => {
    phoneShot();
    phoneLever.used = true;                                  // (nothing left to cut)
    const at = h.center();
    mission.fx.emit(at, new THREE.Vector3(0, 1, 0), { color: 0xffe0a0, count: 10, speed: 3, size: 0.06, life: 0.4, grow: 1, gravity: -6 });
    mission.stealth.noise(at, 18, 'impact');
  }, onRestore: phoneShot });
  mission.papersDoc = { id: 'town-papers', title: "Weiss's papers", reveals: SAFE.id,
    text: `Service book of SS-Sturmbannführer E. Weiss. A cigarette case. In the lining of the case, a slip of paper: ${SAFE.combination}.` };
  mission.documentsTotal = 10;
}

const spotters = (m) => m.world.soldiers.filter(s => s.name === 'Bell spotter');
const def = {
  evening: { at: 420 },            // evening falls 7 minutes in on a clear-day run (the golden hour ends): main.js nightfall
  target: 'Sturmbannführer Weiss',
  targetArea: { x: F.x, z: F.z + 20 },
  extraction: START,
  killText: 'WEISS IS DEAD · GET BACK TO THE RIDGE',
  papersText: "WEISS'S PAPERS TAKEN",
  objectives: [
    { id: 'officer', text: 'Eliminate Sturmbannführer Weiss' },
    { id: 'safe', text: 'Take the arrest lists from the safe in the Gestapo office', optional: true },
    { id: 'spotters', text: 'Silence the observation post in the bell tower', optional: true, when: (m) => spotters(m).every(s => !s.alive), message: 'THE BELL TOWER IS SILENT',
      marker: { at: (m) => m.world.site.towerTop, kind: 'radio', label: 'OBSERVATION POST', height: 1.5 } },
    { id: 'papers', text: "Take Weiss's papers", optional: true },
    { id: 'car', text: 'Destroy the Gestapo staff car', optional: true, destroy: { title: 'STAFF CAR ENGINE' }, message: 'STAFF CAR DESTROYED' },
    { id: 'truck', text: "Wreck the arrest squad's truck at the Contis' farm", optional: true, destroy: { title: 'ARREST TRUCK ENGINE', broken: true }, message: 'THE ARREST TRUCK WILL NOT RUN',
      marker: { at: (m) => m.world.site.valley.truckAt, kind: 'radio', label: 'ARREST TRUCK', height: 3 } },
    { id: 'phone', text: 'Cut the field telephone at the crossroads (no call for reinforcements)', optional: true, when: (m) => !!m.world.site.valley?.phoneCut, message: 'THE TELEPHONE LINE IS CUT · NO REINFORCEMENTS',
      marker: { at: (m) => m.world.site.valley.phoneAt, kind: 'radio', label: 'FIELD TELEPHONE', height: 2.5 } },
    { id: 'extract', text: 'Get back to the ridge you came from', hidden: true },
  ],
};

const briefing = `
  <p class="brief">The Gestapo has taken over the town hall of this walled hill town. Their commander,
    Sturmbannführer Weiss, means to arrest a dozen townspeople on Sunday. Two spotters in the church
    bell tower watch the valley road and the ridge you start from.</p>
  <ul class="goals">
    <li><b>Eliminate Sturmbannführer Weiss.</b> He keeps a routine: the town hall, the piazza, the church.</li>
    <li><b>Optional:</b> take the arrest lists from the safe in his office upstairs in the town hall.
      The combination is written down somewhere, and he carries it; or crack it by ear.</li>
    <li><b>Optional:</b> silence the observation post in the bell tower: a ladder inside climbs to the belfry.</li>
    <li><b>Optional:</b> take his papers, and destroy his staff car outside the town hall.</li>
    <li><b>In the valley:</b> the arrest squad is billeted at the Contis' farm, below the ridge: wreck the truck
      that is to take the prisoners north. A checkpoint holds the crossroads on the valley road: cut its field
      telephone and the town can't call for help. A lookout with field glasses watches the ridge from a knoll.</li>
    <li><b>Then</b> get back to the ridge to the south-west, where green smoke marks the pick-up.</li>
    <li><b>Inside:</b> walk into the church, the town hall and some houses; read what you find (E). Some flat
      roofs have ladders: the rooftops are a way through the town.</li>
  </ul>
  <p class="brief">A farm lane runs down off the ridge, through the farmyard, to the crossroads. The road comes up to the west gate. There are gaps in the old walls to the north, east and south.
    Guards who spot you run for the siren on the piazza; a truck of reinforcements comes up the hill road.</p>`;

export default { id: 'town', looks: ['guardCamo', 'guardFlamer', 'guardItalian', 'guardMP', 'guardPionier', 'guardSergeant', 'officerLieutenant'],   // the characters this mission dresses its men in: loaded for it alone (main.js); keep in step with every `look:` above (tools/smoke.mjs reports one that's missing)
  props: ['ruinKit', 'fountain', 'vineRow', 'mgNest', 'well', 'cart', 'barrels', 'motorcycle', 'halftrack', 'kitchen', 'supplies', 'sentryBox', 'sandbags', 'pak40', 'haystack', 'wire', 'pole', 'signpost', 'marketStall', 'cafeSet', 'fiat', 'horseCart', 'rock'], subtitle: 'Operation Bell Tower · Umbria, 1944', map, site, def, intel, briefing };
