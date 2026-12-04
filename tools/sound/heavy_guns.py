"""The heavy weapons' sounds, cut and layered from real recordings (4 Dec 2026).

  python3 tools/sound/heavy_guns.py [sound library] [--out dir]
      (default library: ../sound-library; default out: public/sounds)

The old ones (ElevenLabs and Pixabay) all sounded like light guns. Nothing here is synthesised: each sound
is one or more recordings, trimmed, slowed, filtered, layered and levelled to the loudest 50 ms of the
sound it replaces, so the gains in src/core/audio.js still hold. The recordings live outside the repo
(their licences forbid passing the files on; a built game may carry them):
  itch/western-front-sampler  Western Front Sound Sampler v2.1, Turkraft Games (use in games; no re-upload)
  itch/military-cc0           Modern Military Weapons Sound Pack v0.2, hamsunqiu (CC0, Freesound sources)
  itch/arsenal128             RetroFleshed Arsenal 128 v2 Real Audio (CC0, FreeFirearmsSFXLibrary)
No Sonniss sounds: a web game serves its files to anyone, which that licence doesn't allow without asking.
Where each comes from is in public/sounds/CREDITS.md."""
import os, subprocess, sys
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
args = [a for a in sys.argv[1:]]
OUT = os.path.join(ROOT, "public", "sounds")
if "--out" in args:
    i = args.index("--out"); OUT = args[i + 1]; del args[i:i + 2]
LIB = args[0] if args else os.path.join(os.path.dirname(ROOT), "sound-library")
OLD = os.path.join(ROOT, "public", "sounds")      # the sounds being replaced (their loudness is kept)
SR = 44100
WF = os.path.join(LIB, "itch", "western-front-sampler", "Audio_WAV")
MIL = os.path.join(LIB, "itch", "military-cc0")
ARS = os.path.join(LIB, "itch", "arsenal128", "RetroFleshed_Arsenal128_v2_RealAudio_CC0_WAV_OGG", "audio")

AVENGER = os.path.join(MIL, "machine_guns", "mg", "mg_single_near_02.wav")   # a real .50 cal M3P on an Avenger, ~920 rounds a minute (qubodup)
HMG = os.path.join(MIL, "machine_guns", "mg", "mg_single_near_04.wav")       # "Heavy Machine Gun" (ShawnyBoy), ~340 a minute
FIELD_GUN = os.path.join(WF, "Artillery", "field_gun_near_01.wav")
HOWITZER = os.path.join(WF, "Artillery", "howitzer_near_01.wav")
MORTAR = os.path.join(WF, "Artillery", "trench_mortar_near_01.wav")
AT_RIFLE = os.path.join(WF, "Rifles", "anti_tank_rifle_near_01.wav")
FLARE = os.path.join(WF, "Flares", "flare_launch_01.wav")
FLAME = os.path.join(WF, "Flamethrower", "flamethrower_loop.wav")
CLACK = os.path.join(ARS, "foley_mechanics", "wav", "foley_bolt_push_forward.wav")


def load(path, start=0.0, dur=None):
    cmd = ["ffmpeg", "-v", "error", "-ss", str(start)] + (["-t", str(dur)] if dur else []) + ["-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, dtype=np.float32).astype(np.float64)


def filt(x, hp=None, lp=None):
    """Zero-phase high and low pass, 24 dB an octave, through the spectrum."""
    f = np.fft.rfftfreq(len(x), 1.0 / SR)
    h = np.ones_like(f)
    if hp: h /= np.sqrt(1.0 + (hp / np.maximum(f, 1e-3)) ** 8)
    if lp: h /= np.sqrt(1.0 + (f / lp) ** 8)
    return np.fft.irfft(np.fft.rfft(x) * h, len(x))


def low_shelf(x, below=150.0, db=5.0):
    """More weight: everything under `below` Hz raised by `db` (a gentle shelf)."""
    f = np.fft.rfftfreq(len(x), 1.0 / SR)
    g = 10 ** (db / 20.0)
    h = 1.0 + (g - 1.0) / (1.0 + (f / below) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * h, len(x))


def sweep_lp(x, f0, f1):
    """A low pass closing from f0 to f1 Hz over the sound (something flying away), in 20 ms blocks."""
    out = np.zeros_like(x); n = int(0.02 * SR); win = np.hanning(2 * n)
    for i in range(0, len(x), n):
        seg = x[max(0, i - n // 2): i + n + n // 2]
        k = i / max(1, len(x))
        cut = f0 * (f1 / f0) ** k
        y = filt(seg * np.hanning(len(seg)), lp=cut)
        out[max(0, i - n // 2): max(0, i - n // 2) + len(y)] += y
    return out


def varispeed(x, rate):
    """Played back slower (rate < 1: lower and longer) or faster, as tape is."""
    pos = np.arange(0, len(x) - 1, rate)
    return np.interp(pos, np.arange(len(x)), x)


def env(n, attack=0.002, decay=None):
    """A fade in over `attack` s and, if `decay` is given, an exponential fall with that time constant."""
    t = np.arange(n) / SR
    e = np.minimum(1.0, t / max(attack, 1e-4))
    if decay: e *= np.exp(-t / decay)
    return e


def fade_out(x, d):
    n = min(len(x), int(d * SR)); x = x.copy(); x[-n:] *= np.linspace(1, 0, n) ** 2; return x


def mix(length, *parts):
    """parts: (signal, start seconds, gain in dB)."""
    out = np.zeros(int(length * SR))
    for x, at, db in parts:
        i = int(at * SR); x = x[: max(0, len(out) - i)]
        out[i: i + len(x)] += x * 10 ** (db / 20.0)
    return out


def onsets(x, thr_db=-12.0):
    w = int(0.005 * SR); n = len(x) // w
    e = np.sqrt((x[: n * w].reshape(n, w) ** 2).mean(1)); db = 20 * np.log10(e / e.max() + 1e-9)
    on = []
    for i in range(3, n):
        if db[i] > thr_db and db[i] - db[i - 3] > 6 and (not on or i - on[-1] > 8): on.append(i)
    return [i * w for i in on]


def peak50(x):
    w = int(0.05 * SR); n = max(1, len(x) // w)
    return np.sqrt((x[: n * w].reshape(n, w) ** 2).mean(1)).max()


def save(name, x, like=None):
    """Level to the loudest 50 ms of the sound it replaces (or of `like`), then write a 160 kb/s mp3."""
    ref = load(os.path.join(OLD, (like or name) + ".mp3"))
    x = x * peak50(ref) / max(peak50(x), 1e-9)
    if np.abs(x).max() > 0.98: x *= 0.98 / np.abs(x).max()         # (a peak over full scale would clip)
    x = fade_out(x, 0.03)
    os.makedirs(OUT, exist_ok=True)
    p = subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-b:a", "160k",
                        os.path.join(OUT, name + ".mp3")], input=x.astype(np.float32).tobytes(), check=True)
    print(f"{name:20s} {len(x) / SR:5.2f} s")


def main():
    av = load(AVENGER)
    rounds = onsets(av)
    # The MG42 you carry and the nests' guns: one round, played at the gun's rate (a real .50 cal round, a
    # touch faster so it's a rifle calibre, with its weight under it); the echo when the trigger's let go is
    # the same recording's own tail after its last round.
    r = rounds[len(rounds) // 2]
    one = av[r - int(0.004 * SR): r + int(0.085 * SR)]
    save("shot_mg42", low_shelf(varispeed(one, 1.04), 160, 5) * env(len(varispeed(one, 1.04)), 0.001))
    tail = av[rounds[-2] + int(0.07 * SR): rounds[-2] + int(1.1 * SR)]
    save("mg42_tail", low_shelf(tail, 160, 4) * env(len(tail), 0.01))
    # A Thunderbolt's eight .50s strafing: the whole Avenger burst and its echo, with more weight.
    burst = av[rounds[0] - int(0.01 * SR): rounds[0] + int(2.9 * SR)]
    save("strafe_50cal", low_shelf(burst, 140, 6))
    # The 2 cm flak, "pom-pom": the slow heavy machine gun slowed to a cannon's 270 rounds a minute, each
    # round with the anti-tank rifle's report (13 mm) under it.
    hmg = varispeed(load(HMG), 0.8)
    at = filt(load(AT_RIFLE, 0, 0.5), lp=1400) * env(int(0.5 * SR), 0.001, 0.12)
    parts = [(low_shelf(hmg, 140, 6), 0, 0)] + [(at, o / SR, -6) for o in onsets(hmg)]
    save("flak20_fire", mix(3.0, *parts))
    # The 8.8 cm flak: a real field gun.
    fg = load(FIELD_GUN)
    save("flak88_fire", low_shelf(fg, 120, 3))
    # A tank's main gun (new: it used the explosion before): the field gun slowed a little, a howitzer under it.
    save("tank_gun", mix(2.6, (low_shelf(varispeed(fg, 0.9), 120, 4), 0, 0), (load(HOWITZER), 0.005, -6)), like="flak88_fire")
    # Panzerschreck: the rocket's ignition crack, its motor roaring away (a flamethrower's burn, closing
    # down as it goes) and a flare's launch rush slowed to a big rocket's.
    crack = filt(load(AT_RIFLE, 0, 0.2), hp=300) * env(int(0.2 * SR), 0.001, 0.05)
    roar = load(FLAME, 0.3, 1.2); roar = sweep_lp(roar * env(len(roar), 0.015, 0.35), 7000, 1200)
    rush = varispeed(load(FLARE), 0.7)
    thud = filt(load(FIELD_GUN, 0, 0.5), lp=250) * env(int(0.5 * SR), 0.002, 0.15)
    save("shot_panzerschreck", mix(2.4, (crack, 0, 0), (roar, 0.01, -3), (rush, 0.0, -2), (thud, 0, -4)))
    # Panzerfaust: a recoilless blast (a field gun's report, sharp) with the back-blast rushing out
    # behind you, and the bomb's short flight off.
    blast = filt(load(FIELD_GUN, 0, 1.6), hp=70) * env(int(1.6 * SR), 0.001, 0.45)
    back = filt(load(FLAME, 0.5, 0.5), hp=600) * env(int(0.5 * SR), 0.004, 0.09)
    flight = filt(load(FLARE, 0, 0.6), hp=500) * env(int(0.6 * SR), 0.01, 0.15)
    save("shot_panzerfaust", mix(2.2, (blast, 0, 0), (load(AT_RIFLE), 0, -3), (back, 0.0, -2), (flight, 0.03, -8)))
    # PIAT: a spring-fired projector, no rocket: the heavy spring's clack and the bomb's thunk out of the
    # tube (a trench mortar firing), lower and heavier.
    clack = varispeed(load(CLACK), 0.65)
    thunk = low_shelf(varispeed(load(MORTAR), 0.9), 120, 4)
    save("shot_piat", mix(2.0, (clack, 0, -4), (thunk, 0.02, 0)))


if __name__ == "__main__":
    main()
