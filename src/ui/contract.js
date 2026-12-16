// The daily contract on the screen (core/contract.js): its card above the campaign, its orders on the
// dispatch card, and the score at the end with the challenge to send on.
import { BONUS, contractFor, kitText, linkTo, scoreContract } from '../core/contract.js';
import { contract, today } from '../core/run.js';
import { missionById, noteContract } from '../missions/campaign.js';
import { fill } from './glyphs.js';

const n = (x) => x.toLocaleString('en-GB');
export const dayText = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const take = (day, beat = null) => { noteContract({ day, beat, onDay: day === today() }); location.reload(); };
export const leaveContract = () => { noteContract(null); location.reload(); };

// The card. ask(button, question, go): how main.js asks before a mission under way is dropped.
export function renderContract({ el, profile, ask, conditions }) {
  const now = today(), c = contract ?? contractFor(now), m = missionById(c.mission), best = profile.contractBest(c.day), run = profile.contractRun(now);
  const facts = [
    contract && `Conditions: ${(conditions.label ?? 'fair').toLowerCase()}`,
    `Kit: ${kitText(c.kit)}`,
    `Bonus: ${BONUS[c.bonus].text.toLowerCase()}`,
    best != null && `Your best: ${n(best)}`,
    run > 1 && `${run} days in a row`,
  ].filter(Boolean);
  el.classList.toggle('current', !!contract);
  el.innerHTML = `<div><small class="tag">${c.day === now ? "Today's contract" : 'Contract'} · ${dayText(c.day)}</small>
      <b>${m.name}</b><small>${m.place}</small>
      ${contract?.beat ? `<p class="beat">Score to beat: ${n(contract.beat)}</p>` : ''}
      <small>${facts.join(' · ')}</small>
      <small>The same mission, weather, kit and side jobs for everyone, on normal difficulty.</small></div>
    <div class="do">${contract ? `<span class="st">playing</span>${c.day === now ? '' : '<button data-do="today">Today\'s contract</button>'}<button data-do="leave">Back to the campaign</button>` : '<button data-do="play">Play contract</button>'}</div>`;
  const on = (what, question, go) => el.querySelector(`[data-do="${what}"]`)?.addEventListener('click', (e) => ask(e.currentTarget, question, go));
  on('play', `Start today's contract: ${m.name}?`, () => take(now));
  on('today', "Start today's contract?", () => take(now));
  on('leave', 'Leave the contract?', leaveContract);
}

// The orders, in the place of the story's (missions/story.js): no voice.
export function contractOrders() {
  const m = missionById(contract.mission);
  return {
    date: `Contract · ${dayText(contract.day)}`, title: m.name.replace('Operation ', ''),
    intro: `${m.brief}\n\nYour kit: ${kitText(contract.kit)}.\nBonus: ${BONUS[contract.bonus].text.toLowerCase()}.${contract.beat ? `\n\nScore to beat: ${n(contract.beat)}.` : ''}`,
  };
}
export const contractBrief = () => `<p class="brief"><b>Contract bonus:</b> ${BONUS[contract.bonus].text}. Alarms, being spotted, bodies found, going back to a checkpoint and every second over 15 minutes cost points; optional objectives, side jobs and a long kill earn them.</p>`;

// The end: the score, how it came about, and the challenge.
export function contractEnd({ profile, mission, rating, alarms }) {
  const done = mission.objectives.filter(o => o.optional && o.done && !o.hidden), side = done.filter(o => o.id.startsWith('side-')).length;
  const score = scoreContract({ stats: mission.stats, rating, alarms, time: mission.time, optional: done.length - side, side, bonus: contract.bonus });
  const kept = profile.addContract(contract.day, score.total, contract.onDay), beat = contract.beat;
  const lines = [];
  if (beat) lines.push(score.total > beat ? `You beat ${n(beat)} by ${n(score.total - beat)}.` : score.total === beat ? `A draw at ${n(beat)}.` : `${n(beat - score.total)} short of ${n(beat)}.`);
  lines.push(kept.was == null ? 'Your first score on this contract.' : score.total > kept.was ? `Your best yet: it was ${n(kept.was)}.` : `Your best is still ${n(kept.best)}.`);
  if (kept.run > 1) lines.push(`${kept.run} days in a row.`);
  return { score, lines, link: linkTo(location.origin + location.pathname, contract.day, score.total) };
}

// Copies the challenge. Where the browser won't (a pad's button isn't a click to it), the link is
// shown, selected, to copy by hand.
export async function copyChallenge({ button, box, link, total }) {
  const text = `Sniper Slice contract, ${dayText(contract.day)}: ${missionById(contract.mission).name}. I scored ${n(total)}. Beat it: ${link}`;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
    setTimeout(() => { button.textContent = 'Copy challenge'; }, 2500);
  } catch {
    box.hidden = false; box.value = link; box.focus(); box.select();
  }
}

// Asks before dropping a mission under way. On the pad a browser dialog can't be answered, so the
// button itself asks: press again to go.
export const asker = ({ input, started }) => (button, question, go) => {
  if (!started()) { go(); return; }
  if (input.device !== 'pad') { if (confirm(`${question}\n\nThe mission under way is dropped.`)) go(); return; }
  if (button.dataset.armed) { go(); return; }
  button.dataset.armed = '1';
  button.textContent = fill('{OK} again to go');
};
