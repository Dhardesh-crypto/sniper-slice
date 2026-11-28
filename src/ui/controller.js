// The Controller tab (index.html): the pad's own settings, its buttons remapped, and a live picture of
// what the pad is pressing (what padmap.js made of it: the face buttons by position, after any swap,
// the sticks with their dead zones drawn in). Reached from the menu and the pause screen (the same
// menu), worked by the pad as the rest of it is (ui/padnav.js: the selects and sliders take left /
// right). The sliders, checks and lists are main.js's bind(); this is the remap, the picture, the
// status line, the vibration test and the reset.
import { PAD, NAMES, REMAPPABLE, JOB_NAMES, layoutOf, rebind } from '../core/padmap.js';
import { padDefaults } from '../core/settings.js';

const WHERE = { [PAD.A]: 'bottom', [PAD.B]: 'right', [PAD.X]: 'left', [PAD.Y]: 'top', [PAD.R3]: 'right stick click', [PAD.LB]: 'left shoulder' };
const BROWSER = { chrome: 'Chrome', safari: 'Safari', firefox: 'Firefox' };

// The pad drawn: [button, x, y, r, label-or-null (null: the pad's own name)].
const BUTTONS = [
  [PAD.LT, 70, 18, 13], [PAD.LB, 70, 46, 11], [PAD.RT, 330, 18, 13], [PAD.RB, 330, 46, 11],
  [PAD.VIEW, 165, 70, 9], [PAD.MENU, 235, 70, 9], [PAD.HOME, 215, 104, 8, '⌂'],
  [PAD.UP, 130, 138, 10, '↑'], [PAD.DOWN, 130, 178, 10, '↓'], [PAD.LEFT, 110, 158, 10, '←'], [PAD.RIGHT, 150, 158, 10, '→'],
  [PAD.Y, 300, 72, 12], [PAD.A, 300, 120, 12], [PAD.X, 276, 96, 12], [PAD.B, 324, 96, 12],
];
const STICKS = [{ id: 'l', x: 90, y: 96, ax: 0, click: PAD.L3 }, { id: 'r', x: 260, y: 158, ax: 2, click: PAD.R3 }];
const R = 26;   // a stick's ring

export class ControllerTab {
  constructor({ input, settings, save, changed }) {
    Object.assign(this, { input, settings, save, changed });
    this.live = document.getElementById('pad-live');
    this.remap = document.getElementById('pad-remap');
    this.status = document.getElementById('pad-status');
    this.rumbleNote = document.getElementById('pad-rumble-note');
    this.kind = null;
    document.getElementById('pad-rumble-test').addEventListener('click', () => this.input.pad.rumble(0.6, 0.9, 350));
    document.getElementById('pad-reset').addEventListener('click', () => { Object.assign(this.settings, padDefaults()); this.save(); this.changed(true); });
    this.render();
  }

  get pad() { return this.input.pad; }
  names() { return NAMES[this.pad.kind] ?? NAMES.xbox; }

  // The remap lists and the pad picture, for the pad and layout in use (again when either changes).
  render() {
    const n = this.names(), st = this.settings, L = layoutOf(st.padLayout, st.padCustom);
    this.kind = this.pad.kind;
    const focused = this.remap.contains(document.activeElement) ? document.activeElement.dataset.remap : undefined;
    const jobs = REMAPPABLE.map(i => L[i]);
    this.remap.innerHTML = REMAPPABLE.map(i => `<label><span>${n[i]} <small class="dimmed">(${WHERE[i]})</small></span>
      <select data-remap="${i}">${jobs.map(j => `<option value="${j}"${j === L[i] ? ' selected' : ''}>${JOB_NAMES[j]}</option>`).join('')}</select></label>`).join('')
      + '<p class="set-note">Giving a button a job moves that button\'s old job to the one that had it, so nothing is lost. The menus keep their buttons: ' + n[PAD.A] + ' presses, ' + n[PAD.B] + ' goes back, + plays.</p>';
    for (const el of this.remap.querySelectorAll('select')) el.addEventListener('input', () => this.assign(+el.dataset.remap, el.value));
    // The list just changed by pad keeps the focus (redrawn, it would be gone and the menu would fall back to Play).
    const again = focused !== undefined && this.remap.querySelector(`[data-remap="${focused}"]`);
    if (again) { again.classList.add('padfocus'); again.focus({ preventScroll: true }); }
    const svgButtons = BUTTONS.map(([i, x, y, r, label]) => `<g class="pb" data-b="${i}"><circle cx="${x}" cy="${y}" r="${r}"/><text x="${x}" y="${y + 4}">${label ?? n[i]}</text></g>`).join('');
    const svgSticks = STICKS.map(s => `<g class="ps" data-s="${s.id}"><circle class="ring" cx="${s.x}" cy="${s.y}" r="${R}"/><circle class="dead" cx="${s.x}" cy="${s.y}" r="5"/>
      <line class="vec" x1="${s.x}" y1="${s.y}" x2="${s.x}" y2="${s.y}"/><circle class="dot" cx="${s.x}" cy="${s.y}" r="7"/></g>`).join('');
    this.live.innerHTML = `<svg viewBox="0 0 400 220" role="img"><path class="body" d="M60 60 Q60 40 110 40 L290 40 Q340 40 340 60 L385 190 Q390 215 360 212 Q330 210 300 170 L100 170 Q70 210 40 212 Q10 215 15 190 Z"/>${svgSticks}${svgButtons}</svg>
      <div class="readout"><div data-r="pressed"></div><div data-r="l"></div><div data-r="r"></div><div data-r="job"></div></div>`;
  }

  // A button takes a job: the custom layout (from whichever was in use), saved at once.
  assign(button, job) {
    const st = this.settings;
    st.padCustom = rebind(layoutOf(st.padLayout, st.padCustom), button, job);
    st.padLayout = 'custom';
    this.save();
    this.changed();
  }

  // Each frame while the tab is open.
  frame() {
    const p = this.pad, n = this.names(), st = this.settings;
    if (p.kind !== this.kind) this.render();
    const g = p.pad;
    this.status.textContent = !p.connected ? 'No controller seen yet: press any button on it.'
      : `${g.id} · ${BROWSER[p.browser] ?? p.browser} · ${g.mapping === 'standard' ? 'standard mapping' : 'raw report, mapped here'}${p.kind === 'nintendo' ? (p.swapped ? ' · A/B and X/Y came by label: swapped back' : ' · face buttons by position') : ''}`;
    const rumble = !!g?.vibrationActuator?.playEffect;
    this.rumbleNote.textContent = !p.connected ? '' : rumble ? '' : '(this browser can\'t shake the pad)';
    const now = p.edges.now ?? [];
    for (const el of this.live.querySelectorAll('.pb')) el.classList.toggle('on', !!now[+el.dataset.b]);
    const L = layoutOf(st.padLayout, st.padCustom), axes = p.axes, sticks = { l: p.sticks.ls, r: p.sticks.rs };
    for (const s of STICKS) {
      const el = this.live.querySelector(`[data-s="${s.id}"]`);
      const x = axes[s.ax] ?? 0, y = axes[s.ax + 1] ?? 0, out = sticks[s.id];
      const dead = s.id === 'l' ? st.padDeadL : st.padDeadR;
      el.querySelector('.dead').setAttribute('r', (R * dead).toFixed(1));
      const dot = el.querySelector('.dot'), vec = el.querySelector('.vec');
      dot.setAttribute('cx', s.x + x * R); dot.setAttribute('cy', s.y + y * R);
      vec.setAttribute('x2', s.x + (out?.x ?? 0) * R); vec.setAttribute('y2', s.y + (out?.y ?? 0) * R);
      el.classList.toggle('on', !!out); el.classList.toggle('click', !!now[s.click]);
      this.live.querySelector(`[data-r="${s.id}"]`).textContent = `${s.id === 'l' ? 'Left' : 'Right'} stick ${x.toFixed(2)}, ${y.toFixed(2)} → ${out ? `${out.x.toFixed(2)}, ${out.y.toFixed(2)}` : 'still (in the dead zone)'}`;
    }
    const held = now.map((v, i) => v && i).filter(i => i !== false);
    const label = (i) => n[i] ?? { [PAD.UP]: 'd-pad ↑', [PAD.DOWN]: 'd-pad ↓', [PAD.LEFT]: 'd-pad ←', [PAD.RIGHT]: 'd-pad →', [PAD.HOME]: 'Home' }[i] ?? `button ${i}`;
    this.live.querySelector('[data-r="pressed"]').textContent = held.length ? `Pressed: ${held.map(label).join(', ')}` : 'Pressed: nothing';
    const job = held.find(i => REMAPPABLE.includes(i));
    this.live.querySelector('[data-r="job"]').textContent = job !== undefined ? `${label(job)} in play: ${JOB_NAMES[L[job]].toLowerCase()}` : '';
  }
}
