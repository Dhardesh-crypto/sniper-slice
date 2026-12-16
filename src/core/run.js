// This run's seed: what the side jobs and the conditions are drawn from. A loaded game takes the
// seed its save was made with (so it has the same weather and jobs); a new run draws a fresh one,
// unless it's a contract (core/contract.js), whose seed comes from its date.
import { readSlot, pendingSlot } from './saves.js';
import { contractFor, dayOf, readLink, validDay } from './contract.js';
import { contractNote, noteContract } from '../missions/campaign.js';

function pendingSeed() {
  const d = readSlot(pendingSlot());
  return d?.mission?.stats?.runSeed ?? d?.mission?.stats?.jobSeed ?? null;
}

// (Dev: sessionStorage 'sniper-slice.seed' forces one, to replay a run's weather and jobs.)
function forcedSeed() { try { const v = sessionStorage.getItem('sniper-slice.seed'); return v ? +v : null; } catch { return null; } }

export const today = () => dayOf(Date.now());

// The contract being played, or null: { ...contractFor(day), beat, onDay } (beat: the score a link
// asks you to beat; onDay: taken up on its own day, so it counts for the days in a row).
function findContract() {
  // A link: noted for this tab, and taken out of the address, so leaving the contract sticks.
  const link = typeof location !== 'undefined' ? readLink(location.search, today()) : null;
  let note = null;
  if (link) {
    note = { ...link, onDay: link.day === today() };
    if (noteContract(note)) {
      const u = new URL(location.href);
      u.searchParams.delete('contract'); u.searchParams.delete('beat');
      history.replaceState(null, '', u);
    }
  } else {
    const save = readSlot(pendingSlot());
    note = save ? save.contract ?? null : contractNote();
  }
  if (!note || !validDay(note.day, today())) return null;
  return { ...contractFor(note.day), beat: note.beat ?? null, onDay: !!note.onDay };
}
export const contract = findContract();

export const runSeed = pendingSeed() ?? contract?.seed ?? forcedSeed() ?? Math.floor(Math.random() * 2 ** 31);

export { seeded } from './seeded.js';
