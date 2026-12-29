// The conditions for this run: most often the weather the mission was written for, but sometimes
// an overcast day, rain, a morning mist, or dusk (the searchlights lit: searchlights.js), drawn from the run's seed. Each changes the light
// (the sun dimmed behind cloud, more fill from the sky), how close the haze comes in, how much of
// the far country shows through it, the weather (rain, mist), and how far a guard can see you.
// It edits the map before the world is built from it.
import * as THREE from 'three';
import { LIGHT } from './world.js';
import { seeded } from '../core/run.js';

const KINDS = {
  briefed: { weight: 0.4, label: null },
  overcast: { weight: 0.16, label: 'Overcast' },
  rain: { weight: 0.12, label: 'Rain' },
  mist: { weight: 0.15, label: 'Morning mist' },
  dusk: { weight: 0.17, label: 'Dusk' },
  storm: { weight: 0.08, label: 'Thunderstorm' },   // rain, a dark sky, a gale, and lightning (storm.js)
  // Only for a map written with mist and rain of its own (the forest): the rain has stopped and a
  // low morning sun breaks through the mist, its shafts in the haze between the trees (fx/shafts.js).
  // One forest run in three (5 Dec 2026).
  sunbreak: { weight: 0.2, label: 'Sun through the mist', ownMist: true },
};

// Winter, on top of whatever the weather is: drawn for one run in four, or set in the menu
// (season: 'random' | 'summer' | 'winter'). Snow lies everywhere (winter.js); it falls under cloud.
export function pickConditions(map, seed, season = 'random') {
  const c = pickWeather(map, seed);
  const winter = season === 'winter' || (season === 'random' && seeded(seed ^ 0x5ea5) () < 0.25);
  if (!winter) return c;
  const L = { ...LIGHT, ...(c.kind === 'briefed' && map.softLight || map.light) };
  map.winter = true;
  map.light = { ...L, sun: c.kind === 'dusk' ? L.sun : 0xf0f2ff, sunIntensity: L.sunIntensity * 0.8, zenith: Math.max(L.zenith, c.kind === 'dusk' ? L.zenith : 62),
    hemiSky: 0xcbd5e4, hemiGround: 0xdfe4ea, hemi: (L.hemi ?? 0.5) * 1.15, env: (L.env ?? 0.22) * 1.1, exposure: (L.exposure ?? 0.85) - 0.08,
    warmth: (L.warmth ?? 1) * (c.kind === 'dusk' ? 0.8 : 0.3), saturation: (L.saturation ?? 1.08) * 0.92 };   // (snow light is cold: the grade cools)
  const fog = new THREE.Color(map.fog?.color ?? 0xb9c6cc).lerp(new THREE.Color(0xd2d9e2), 0.6);
  map.fog = { ...map.fog, color: fog.getHex(), near: Math.min(map.fog?.near ?? 400, 260), far: Math.min(map.fog?.far ?? 1600, 1400) };
  const snowing = c.kind === 'overcast' || c.kind === 'rain' || c.kind === 'storm' ? (c.kind === 'overcast' ? 0.5 : 0.9) : 0;
  map.weather = { ...map.weather, rain: 0, snow: snowing };
  if (snowing) map.sightScale = (map.sightScale ?? 1) * (c.kind === 'overcast' ? 0.95 : 0.85);
  else map.sightScale = (map.sightScale ?? 1) * 1.1;   // (a dark uniform on snow shows from far off)
  if (c.kind === 'storm') map.weather.storm = 0;   // (no thunder in the snow: a storm in winter is a blizzard)
  const label = c.kind === 'rain' || c.kind === 'storm' ? 'Winter, heavy snow' : c.kind === 'overcast' ? 'Winter, snowing' : c.label ? `Winter, ${c.label.toLowerCase()}` : 'Winter';
  return { kind: c.kind === 'storm' ? 'rain' : c.kind, label, winter: true, snowing };   // (a blizzard is briefed and blown as heavy rain's snow)
}

// Dusk, as settings for a map: the sun on the hills, the sky going from orange to blue; the
// searchlights come on. A strong blue fill from the sky keeps the trees and the grass readable in
// the foreground. Drawn as a run's weather (below), or fallen during a mission that starts by day
// (a mission's `evening`: main.js nightfall): the same evening either way.
export function duskOf(map) {
  const L = { ...LIGHT, ...(map.softLight ?? map.light) };
  const fog = new THREE.Color(map.fog?.color ?? 0xb9c6cc).lerp(new THREE.Color(0x8c7c84), 0.6).multiplyScalar(0.42);   // (no brighter than the evening sky it stands against)
  return {
    light: { ...L, zenith: 87, sun: 0xff8448, sunIntensity: L.sunIntensity * 0.45, turbidity: 9, rayleigh: 3.4, clouds: 0.45,
      hemi: (L.hemi ?? 0.5) * 1.6, hemiSky: 0x8c9cc4, hemiGround: 0x5a4c3e, env: (L.env ?? 0.22) * 1.35, exposure: (L.exposure ?? 0.85) + 0.25,
      warmth: (L.warmth ?? 1) + 0.4 },   // (the low sun warms the grade)
    fog: { color: fog.getHex(), near: 220, far: 1300 },
    horizonFade: 0, horizonLight: [0.058, 0.044, 0.05], sightScale: 0.75, dusk: true,   // (the far country was rendered by day: horizon.js)
  };
}

function pickWeather(map, seed) {
  const rnd = seeded(seed ^ 0x51ed27);
  // A map written with mist or rain of its own (the forest) keeps it; the dawn mist map can't have more.
  const misty = !!(map.fog?.density || map.weather?.rain);
  const allowed = Object.keys(KINDS).filter(k => k === 'briefed' || (KINDS[k].ownMist ? misty : !misty && !(k === 'mist' && map.weather?.mist)));
  let r = rnd() * allowed.reduce((s, k) => s + KINDS[k].weight, 0), kind = allowed[0];
  for (const k of allowed) { if ((r -= KINDS[k].weight) <= 0) { kind = k; break; } }
  // (Dev: sessionStorage 'sniper-slice.weather' forces one: the dev panel's weather menu sets it.)
  const forced = typeof sessionStorage !== 'undefined' && sessionStorage.getItem('sniper-slice.weather');
  if (forced && KINDS[forced]) kind = forced;
  if (kind === 'briefed') return { kind, label: null };

  const L = { ...LIGHT, ...(map.softLight ?? map.light) };   // (a map lit by a low, hard sun gives a softer one for these)
  const fog = new THREE.Color(map.fog?.color ?? 0xb9c6cc);
  const grey = new THREE.Color(0xaab2b7);
  if (kind === 'overcast' || kind === 'rain') {
    const wet = kind === 'rain';
    map.light = { ...L, clouds: 0.97, sun: 0xdfe4e8, sunIntensity: L.sunIntensity * (wet ? 0.22 : 0.35), turbidity: L.turbidity + 4,
      hemi: (L.hemi ?? 0.5) * 1.7, hemiSky: 0xc0c8ce, env: (L.env ?? 0.22) * 1.3, exposure: (L.exposure ?? 0.85) + 0.1,
      warmth: (L.warmth ?? 1) * 0.5, saturation: (L.saturation ?? 1.08) * 0.93 };   // (grey day: the grade cooler and flatter)
    fog.lerp(grey, wet ? 0.75 : 0.55).multiplyScalar(wet ? 0.85 : 0.95);
    map.fog = { color: fog.getHex(), near: wet ? 110 : 200, far: wet ? 760 : 1250 };
    map.horizonFade = wet ? 0.85 : 0.45;
    map.sightScale = wet ? 0.75 : 0.95;
    if (wet) map.weather = { ...map.weather, rain: 0.75 };
  } else if (kind === 'storm') {
    // Under a thunderhead: the sun all but gone, the sky low and slate-dark, the haze close and
    // grey-blue, the rain heavy (and a gale: main.js). The lightning lights it up (storm.js).
    map.light = { ...L, clouds: 1, sun: 0xc8d0dc, sunIntensity: L.sunIntensity * 0.1, turbidity: L.turbidity + 6, rayleigh: (L.rayleigh ?? 2) * 0.5,
      hemi: (L.hemi ?? 0.5) * 0.85, hemiSky: 0x8c96a4, hemiGround: 0x4a4a46, env: (L.env ?? 0.22) * 0.5, exposure: (L.exposure ?? 0.85) - 0.15,
      warmth: (L.warmth ?? 1) * 0.3, saturation: (L.saturation ?? 1.08) * 0.78 };   // (the reflections were baked from the clear sky: kept low)
    fog.lerp(new THREE.Color(0x6e7884), 0.85).multiplyScalar(0.8);
    map.fog = { color: fog.getHex(), near: 70, far: 620 };
    map.horizonFade = 0.92;
    map.sightScale = 0.68;
    map.weather = { ...map.weather, rain: 1, storm: 1 };
  } else if (kind === 'dusk') {
    Object.assign(map, duskOf(map));
  } else if (kind === 'sunbreak') {
    // The rain has stopped and a low sun from the east comes through the mist: the mist kept (a
    // little thinner, lit warm), the sun strong and low enough to come in under the crowns.
    map.light = { ...L, zenith: 66, azimuth: 105, sun: 0xffdcae, sunIntensity: 2.6, clouds: 0.3, turbidity: 6,
      hemi: (L.hemi ?? 0.5) * 0.75, exposure: (L.exposure ?? 0.85), warmth: 0.8, saturation: 1.0, shafts: 1, far: true };
    const f = map.fog?.density ? { ...map.fog, density: map.fog.density * 0.8 } : { color: fog.getHex(), density: 0.006 };
    f.color = new THREE.Color(f.color).lerp(new THREE.Color(0xd8d0c0), 0.4).getHex();
    map.fog = f;
    map.weather = { ...map.weather, rain: 0 };
  } else {
    map.light = { ...L, sunIntensity: L.sunIntensity * 0.8, exposure: (L.exposure ?? 0.85) + 0.05, warmth: (L.warmth ?? 1) * 0.6, saturation: (L.saturation ?? 1.08) * 0.95 };   // (mist: a cooler, softer grade)
    fog.lerp(new THREE.Color(0xd4d8d6), 0.5);
    map.fog = { color: fog.getHex(), near: 120, far: 900 };
    map.horizonFade = 0.7;
    map.sightScale = 0.7;
    map.weather = { ...map.weather, mist: 1 };
  }
  return { kind, label: KINDS[kind].label };
}
