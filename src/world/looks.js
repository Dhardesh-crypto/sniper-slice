// How each region's country looks in late summer and autumn 1944 (a map's `look`): the painted ground
// toned down from the flat greens it is mixed from (terrain.js), bare earth between the grass, the
// grass blades' own colours (vegetation.js), the crowns' and bushes' shades, and how much sun comes
// through a leaf (props.js). Vineyard has its own, in its file: these were made after it.
//   tone: [r, g, b, calm]   the painted ground, multiplied, and drawn `calm` of the way to grey first
//   bare(x, z)              0 grass … 1 bare earth;  earth: its tint, and how much of the photo's own brown it keeps
import { fbm, smoothstep } from './noise.js';

const patches = (most, from = 0.44, seed = 5) => (x, z) => smoothstep(from, from + 0.26, fbm(x * 0.022 + seed, z * 0.022 - 9, 4)) * most;

const PATCH = patches(0.8, 0.46);   // (Liguria's: not on the harbour's quay)
const OLIVE = { crown: [0.86, 0.84, 0.72], far: [0.86, 0.84, 0.72] }, OAK = { crown: [0.42, 0.37, 0.25] },
  BIRCH = { crown: [0.66, 0.58, 0.34], far: [0.66, 0.58, 0.34] }, LARCH = { crown: [0.6, 0.47, 0.27], far: [0.6, 0.47, 0.27] };

export const LOOKS = {
  // Umbria: grass going to straw on a warm clay hill, greener than Tuscany in the hollows.
  umbria: { leafLight: 0.6, tone: [1.12, 0.9, 0.86, 0.35], earth: [1.05, 1.04, 1.02, 0.42], bare: patches(0.7, 0.48),
    grass: { base: 0x4c4f2a, tip: 0x767240, dead: 0x968756 }, trees: { beech: OAK, olive: OLIVE }, shades: { bush: [0.66, 0.58, 0.42] } },
  // Liguria: salt-dry maquis and pale stony earth.
  liguria: { leafLight: 0.6, tone: [1.12, 0.92, 0.9, 0.4], earth: [1.12, 1.12, 1.12, 0.3], bare: (x, z) => PATCH(x, z) * smoothstep(96, 124, z),
    grass: { base: 0x504f2e, tip: 0x8c8556, dead: 0xb0a47c }, trees: { beech: OAK, olive: OLIVE }, shades: { bush: [0.62, 0.58, 0.42] } },
  // An Apennine limestone ridge in late autumn: bleached grass, grey stone.
  limestone: { leafLight: 0.5, tone: [0.86, 0.77, 0.66, 0.35], earth: [1.2, 1.24, 1.26, 0.1], bare: patches(0.75, 0.42),
    grass: { base: 0x57523a, tip: 0x948a62, dead: 0xb2a684 }, trees: { olive: OLIVE }, shades: { bush: [0.6, 0.54, 0.42] } },
  // The Po plain at harvest: the one green country, but a tired green, with stubble and ploughland.
  plain: { leafLight: 0.5, tone: [0.98, 0.84, 0.8, 0.4], earth: [0.98, 1.0, 1.0, 0.32], bare: patches(0.45, 0.52),
    grass: { base: 0x3e4a26, tip: 0x79804a, dead: 0x9c9462 }, trees: { beech: OAK, birch: BIRCH }, shades: { hedge: [0.46, 0.46, 0.3], bush: [0.6, 0.58, 0.4] } },
  // High meadows: short tawny grass, larches turning.
  alpine: { leafLight: 0.5, tone: [1.02, 0.86, 0.82, 0.4], earth: [1.05, 1.08, 1.1, 0.25], bare: patches(0.6, 0.48),
    grass: { base: 0x4a4c2a, tip: 0x858050, dead: 0xa89a6a }, trees: { larch: LARCH, birch: BIRCH }, shades: { bush: [0.6, 0.55, 0.38] } },
  // A heath airfield at dawn: heather and wet straw.
  heath: { leafLight: 0.5, tone: [1.05, 0.94, 0.92, 0.35], earth: [0.9, 0.92, 0.96, 0.32], bare: patches(0.5, 0.5),
    grass: { base: 0x4a4630, tip: 0x8e8258, dead: 0xa89870 }, trees: { birch: BIRCH } },
  // The headland: wind-bitten turf over chalk.
  headland: { leafLight: 0.5, tone: [0.98, 0.92, 0.88, 0.45], earth: [1.15, 1.18, 1.2, 0.2], bare: patches(0.65, 0.47),
    grass: { base: 0x4c4e30, tip: 0x89845a, dead: 0xaba07a } },
  // Mountain pines in the rain: no sun to come through; only the greens calmed.
  pines: { grass: { base: 0x333c22, tip: 0x6a7044, dead: 0x857c56 }, trees: { fir: { crown: [0.42, 0.39, 0.27] }, beech: { crown: [0.4, 0.4, 0.28] } }, shades: { fern: [0.42, 0.44, 0.3] } },
};
