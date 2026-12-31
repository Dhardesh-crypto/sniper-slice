// The relief of this map's stone (stone_h.png, tools/wall-relief.mjs) and the noise the worn edges are
// made with (wear.js, arch.js). Loaded with the models, before the walls are built; without it, or
// with ?noedges in the address, every edge stays as straight as it was.
import * as THREE from 'three';
import { setRelief } from './textures.js';
import { asset } from '../core/version.js';

const OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).has('noedges');

let relief = null;
export const wornEdges = () => !!relief;
export async function loadRelief(style) {
  if (OFF) return;
  const read = (f) => new THREE.ImageLoader().loadAsync(asset(`textures/${f}.png`)).catch(() => null);
  const img = (style && await read(`styles/${style}/stone_h`)) || await read('stone_h');
  if (!img) return;
  const n = img.width, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, n, n).data, h = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) h[i] = d[i * 4] / 255;
  relief = { n, h }; setRelief(img);
}
export function stoneAt(u, v) {                 // (u, v in repeats of the photograph, v up)
  const { n, h } = relief, x = (u - Math.floor(u)) * n - 0.5, y = (1 - (v - Math.floor(v))) * n - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const X0 = (x0 + n) % n, X1 = (x0 + 1) % n, Y0 = ((y0 + n) % n) * n, Y1 = ((y0 + 1) % n) * n;
  return (h[Y0 + X0] * (1 - fx) + h[Y0 + X1] * fx) * (1 - fy) + (h[Y1 + X0] * (1 - fx) + h[Y1 + X1] * fx) * fy;
}
export const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, y) {                   // value noise, 0…1
  const x0 = Math.floor(x), y0 = Math.floor(y), a = x - x0, b = y - y0, fx = a * a * (3 - 2 * a), fy = b * b * (3 - 2 * b);
  return (hash(x0, y0) * (1 - fx) + hash(x0 + 1, y0) * fx) * (1 - fy) + (hash(x0, y0 + 1) * (1 - fx) + hash(x0 + 1, y0 + 1) * fx) * fy;
}
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
