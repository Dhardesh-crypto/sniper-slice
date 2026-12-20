# Music

Each mission has a calm loop (about 2¼ min) and an alarm loop (about 1¾ min) in the same key, made
with ACE Music V1 Flash running on this Mac. `core/audio.js` starts the alarm's from its first bar
when the siren sounds and crossfades.

- `ace.py`: one entry per mission in `MISSIONS` (key, tempo, instruments, the place and its mood).
  It makes two takes a cue, drops those with words or holes in them, cuts a loop, EQs and levels it
  (calm −24 LUFS, alarm −21 LUFS) and writes `public/sounds/music_<mission>.mp3` and
  `music_alarm_<mission>.mp3`. Raise `ASSET_VERSION` (`src/core/version.js`) after replacing any.

```bash
PY=~/Documents/Valexos/Research/lemo-opuscar-main/.venv/bin/python
$PY tools/music/ace.py                              # all 18
$PY tools/music/ace.py town_calm --seeds 3,4        # new takes of one
$PY tools/music/ace.py town_calm --pick 1           # use the other take
```

About 1½ min a take. It can't hear humming or bell-like tones: a person has to listen.

## Before: SuperCollider

The scores up to December 2026, 64 bpm and 60 s each, with calm and alarm in step. Running
`build.py` writes over the same files.

- `compose.py`: the score. One entry per mission in `MISSIONS` (key, chord progression, pad, bass
  and solo instruments, the solo's motif, extras like ostinato or timpani, a synth layer).
  `calm()` and `alarm()` turn an entry into notes.
- `render.scd`: plays a cue in SuperCollider offline: CC0 samples (VSCO 2 CE / VCSL) and the
  Salamander Grand Piano (CC BY 3.0: credit it), from
  lemo-opuscar's `core/audio/instruments`, picked and levelled by its `sampler.py` index) plus
  synth pads, air, hum and drive, through one hall reverb.
- `build.py`: compose, render, fold the tail onto the start, EQ, level (calm −24 LUFS, alarm
  −21 LUFS), write `public/sounds/music_<mission>.mp3` and `music_alarm_<mission>.mp3`.

```bash
~/Documents/Valexos/Research/lemo-opuscar-main/.venv/bin/python tools/music/build.py            # all 18
~/Documents/Valexos/Research/lemo-opuscar-main/.venv/bin/python tools/music/build.py town_calm  # one
```

Needs SuperCollider (`/opt/homebrew/bin/brew install --cask supercollider`) and the lemo-opuscar
`vsco2ce` and `vcsl` sample libraries. `build/` is scratch (git-ignored).

The storm's thunder (`thunder.scd`, `thunder.py`: close strikes, far rolls, ground strikes and the
rumble-and-wind loop for `world/storm.js`) is rendered the same way, from filtered noise only:

```bash
~/Documents/Valexos/Research/lemo-opuscar-main/.venv/bin/python tools/music/thunder.py
```

No bells in the music: no glockenspiel, tubular bells, vibraphone or chimes; the synths use no FM
or ringing sines.

The melodies and the alarms' top line are piano (the user disliked the violin and wind solos).
