// The daily contract: one mission a day, the same for everyone, on equal terms (the day's kit,
// normal difficulty, no learnt perks), scored, with a link that sets a friend the same one.
// All of it follows from the date (UTC): nothing is fetched and there is no server, so the score in
// a link is only what the sender says it is. Guards still act partly by chance, so it is the same
// contract, not the same run twice. Pure: no browser in here (core/run.js finds the one being played).
import { seeded } from './seeded.js';
import { CAMPAIGN } from '../missions/campaign.js';
import { CATALOG, PARTS } from '../weapons/defs.js';

const DAY = 864e5, FIRST = '2026-12-01', MAX_BEAT = 99999;

// What's asked on top of the orders. sum: { stats, rating, alarms }. `not`: maps where it can't
// fairly be asked (no long view); `rifles`: the kit it needs.
export const BONUS = {
  ghost: { text: 'Never be spotted, and raise no alarm', met: s => s.rating === 'GHOST' },
  quiet: { text: 'Finish without the alarm being raised', met: s => s.alarms === 0 },
  clean: { text: 'Let no body be found', met: s => s.stats.bodiesFound === 0 },
  long: { text: 'Make a kill from 200 m or more', met: s => s.stats.longest >= 200, not: ['forest', 'town'], rifles: ['springfield', 'enfield', 'g43'] },
  heads: { text: 'Make five headshots', met: s => s.stats.headshots >= 5 },
  sparing: { text: 'Kill no more than five men', met: s => s.stats.kills <= 5 },
};

export const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const numberOf = (day) => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY);
export const dayBefore = (day) => dayOf((numberOf(day) - 1) * DAY);
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];

// A real date, from the first contract up to today.
export function validDay(day, today) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const ms = Date.parse(`${day}T00:00:00Z`);
  return !Number.isNaN(ms) && dayOf(ms) === day && day >= FIRST && day <= today;
}

// Nine days bring the nine missions, each once, in a new order every time.
function order(round) {
  const rnd = seeded(round * 7919 + 17), list = CAMPAIGN.map(m => m.id);
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
function missionOn(n) {
  const len = CAMPAIGN.length, round = Math.floor(n / len), list = order(round);
  // (never the same one two days running, where one round meets the next: the last place never moves, so this holds both ways)
  if (list[0] === order(round - 1)[len - 1]) [list[0], list[1]] = [list[1], list[0]];
  return list[n % len];
}

export function contractFor(day) {
  const n = numberOf(day), rnd = seeded(Math.imul(n, 2654435761) >>> 0), mission = missionOn(n);
  const seed = Math.floor(rnd() * 2 ** 31);
  // The bonuses take turns (drawn at random, the same one came up five days in ten).
  const kinds = Object.keys(BONUS);
  let b = n % kinds.length;
  while (BONUS[kinds[b]].not?.includes(mission)) b = (b + 2) % kinds.length;   // (two on: the next one is tomorrow's)
  const bonus = kinds[b];
  const rifle = pick(rnd, BONUS[bonus].rifles ?? Object.keys(CATALOG).filter(id => CATALOG[id].slot === 'rifle'));
  const pistol = pick(rnd, Object.keys(CATALOG).filter(id => CATALOG[id].slot === 'pistol'));
  const fit = { [rifle]: { scope: pick(rnd, PARTS.rifle.scope).id, muzzle: pick(rnd, PARTS.rifle.muzzle).id }, [pistol]: {} };
  if (CATALOG[rifle].integralSuppressor) delete fit[rifle].muzzle;
  return { day, mission, seed, bonus, kit: { rifle, pistol, heavy: null, fit } };
}

// The kit in words: "Gewehr 43 (Marksman scope, Suppressor) and Walther P38".
export function kitText({ rifle, pistol, fit }) {
  const parts = Object.entries(fit[rifle] ?? {}).map(([slot, id]) => PARTS.rifle[slot].find(p => p.id === id)).filter(p => p && !p.stock).map(p => p.name.toLowerCase());
  return `${CATALOG[rifle].name}${parts.length ? ` (${parts.join(', ')})` : ''} and ${CATALOG[pistol].name}`;
}

// ---- the link ----
export const linkTo = (base, day, score) => `${base}?contract=${day}${score ? `&beat=${score}` : ''}`;
// { day, beat } from an address's query, or null when there is no (good) contract in it.
export function readLink(search, today) {
  const q = new URLSearchParams(search), day = q.get('contract'), beat = q.get('beat');
  if (!validDay(day, today)) return null;
  return { day, beat: /^\d{1,5}$/.test(beat ?? '') && +beat > 0 && +beat <= MAX_BEAT ? +beat : null };
}

// ---- the score ----
const PAR = 15 * 60;   // s
const less = (n, each, most) => -Math.min(n * each, most);
// s: { stats, rating, alarms, time, optional, side, bonus }. Returns { total, rows: [[what, points]] }.
export function scoreContract({ stats, rating, alarms, time, optional = 0, side = 0, bonus }) {
  const reloads = stats.reloads ?? 0, over = Math.max(0, Math.floor(time - PAR));
  const times = (n) => (n > 1 ? ` × ${n}` : '');
  const rows = [
    ['Contract done', 10000],
    ['Over 15 minutes', less(over, 2, 3000)],
    [`Alarm raised${times(alarms)}`, less(alarms, 1000, 3000)],
    [`Spotted${times(stats.spotted)}`, less(stats.spotted, 300, 1500)],
    [`Body found${times(stats.bodiesFound)}`, less(stats.bodiesFound, 250, 1000)],
    [`Back to a checkpoint${times(reloads)}`, less(reloads, 500, 1500)],
    [`Optional objective${times(optional)}`, optional * 400],
    [`Side job${times(side)}`, side * 750],
    [`Longest kill, ${Math.round(stats.longest)} m`, Math.round(Math.min(stats.longest, 400)) * 2],
    ['Bonus', BONUS[bonus].met({ stats, rating, alarms }) ? 1500 : 0],
  ].filter(([, n], i) => i === 0 || n);   // (only what counted)
  return { total: rows.reduce((t, [, n]) => t + n, 0), rows };
}
