// Player settings, remembered in this browser when storage is available.
const KEY = 'sniper-slice.settings';
// lungMarker: 'always' (whenever scoped) | 'breath' (only while holding breath) | 'off'
// killCam: 'always' (every kill) | 'sometimes' (headshots, organ shots, long range) | 'off'
// quality: 'high' | 'medium' | 'low' (see Post.setQuality)
// padLayout: 'se5' (Sniper Elite 5's) | 'slackwater' (Slackwater's face buttons) | 'classic' (the first pad layout) | 'custom': core/padmap.js
// padScopeSens: × on the stick's look while scoped · padCurve: the look curve's power · padDeadL / R: dead zones
// padCustom: the player's own face-button layout (padLayout 'custom'), core/padmap.js rebind
// padSwap: 'auto' | 'off' | 'on': a Switch pad's A/B and X/Y sent by label and swapped back (core/padmap.js)
// flashes: 'full' | 'reduced' (lightning: one soft glow, no flicker: world/storm.js)
const DEFAULTS = { sensitivity: 1.0, fov: 68, invertY: false, lungMarker: 'always', killCam: 'sometimes', quality: 'medium', motionBlur: true, volume: 0.8, music: 0.5, aimMode: 'hold', season: 'random', padSensitivity: 1.0, padInvertY: false, padLayout: 'se5', padSwap: 'auto', padScopeSens: 1.0, padCurve: 1.8, padDeadL: 0.18, padDeadR: 0.18, padCustom: null, vibration: true, hints: true, ballistics: 'normal', guards: 'normal', combat: 'normal', flashes: 'full' };

export function loadSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

// The Controller tab's reset: its own settings back as they come.
export const PAD_KEYS = ['padSensitivity', 'padInvertY', 'padLayout', 'padSwap', 'padScopeSens', 'padCurve', 'padDeadL', 'padDeadR', 'padCustom', 'vibration'];
export const padDefaults = () => Object.fromEntries(PAD_KEYS.map(k => [k, DEFAULTS[k]]));

export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked: keep in memory */ }
}
