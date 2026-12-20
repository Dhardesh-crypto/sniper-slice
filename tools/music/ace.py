"""The game's music from ACE Music V1 Flash, running on this Mac: two takes a cue → reject takes with
words or holes in them → cut a loop (the tail crossfaded onto the start, in step with its beat) → EQ →
level → public/sounds/music_<mission>.mp3 and music_alarm_<mission>.mp3.

usage (lemo-opuscar's venv has numpy/scipy/soundfile/faster_whisper):
  ~/Documents/Valexos/Research/lemo-opuscar-main/.venv/bin/python tools/music/ace.py [cue ...] [--seeds 1,2]
A take that's already in build/ace/ is used again; new seeds make new ones. --pick 2 forces a seed.
"""
import argparse, json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(os.path.dirname(HERE))
BUILD = os.path.join(HERE, 'build', 'ace')
SOUNDS = os.path.join(GAME, 'public', 'sounds')
ACE = os.path.expanduser('~/.local/bin/acemusic')
SR = 48000
SECONDS = {'calm': 150, 'alarm': 110}              # asked for; the loop comes out a little shorter
FADE = 4.0                                         # s of tail laid over the start
TARGET = {'calm': -24.0, 'alarm': -21.0}           # LUFS, as the scores before: the music slider keeps its meaning

# What every cue says besides its own line. The user dislikes bells and solo violin, winds and brass.
CALM = ('Instrumental, no vocals, no choir. 1944 wartime stealth underscore, sparse and restrained, quiet, a lot of space, '
        'even dynamics throughout, no build, no climax, no drum kit, seamless loop, game background music. '
        'No bells, no chimes, no music box, no saxophone, no flute, no trumpet, no solo violin.')
ALARM = ('Instrumental, no vocals, no choir. 1944 wartime action underscore for a manhunt, driving and urgent, orchestral, '
         'even intensity from the first second to the last, no intro, no drop, no outro, seamless loop, game background music. '
         'No bells, no chimes, no siren, no electric guitar, no saxophone, no flute, no solo violin.')

# mission: key, (calm tempo, what plays and where we are, its lead), (alarm tempo, what drives it, its lead)
MISSIONS = {
    'vineyard': ('D minor', (66, 'Nylon-string guitar picked slowly, soft felt piano, low cellos held, warm Tuscan hills on a July evening, beautiful and uneasy', 'nylon guitar'),
                 (132, 'Fast nylon guitar ostinato, staccato low strings, deep taiko and frame drum', 'staccato strings')),
    'town': ('G minor', (60, 'Muted upright piano, pizzicato double bass, a faint accordion chord now and then, narrow stone streets at night, informers behind the shutters', 'muted piano'),
             (138, 'Pounding low piano octaves, marching snare, staccato cellos and basses', 'low piano')),
    'harbour': ('C minor', (58, 'Low accordion drone, slow plucked double bass, dark soft piano chords, black water against the quay, oil and fog', 'plucked double bass'),
                (126, 'Heavy anvil-like low drums, churning low strings like a ship engine, deep bass pulse', 'churning cellos')),
    'forest': ('E minor', (54, 'Long low string drones, sparse prepared piano notes, a very soft frame drum like a heartbeat, mist between pine trunks, a sniper hunting a sniper', 'sparse piano'),
               (140, 'Fast hand drums and frame drums, scraping staccato basses, breathless tremolo strings', 'hand drums')),
    'flak': ('F minor', (62, 'Distant slow military snare, sustained low strings, heavy solitary piano notes, mud and wire before dawn, dread', 'solitary piano'),
             (130, 'Rolling field drums, massive timpani, relentless low string ostinato like artillery', 'field drums')),
    'railway': ('A minor', (72, 'Soft brushed pulse like a distant train, plucked double bass ostinato, dark piano chords, rail yard at night, steam', 'plucked bass ostinato'),
                (144, 'Locomotive rhythm on low strings and snare, piston-like drums, driving piano ostinato', 'locomotive strings')),
    'bridge': ('B minor', (56, 'Wide slow low strings, lonely felt piano, river far below in a deep gorge, cold November, immense and still', 'felt piano'),
               (134, 'Ticking staccato strings, big low drums, rising repeated piano figures, a race against a tank column', 'ticking strings')),
    'airfield': ('F sharp minor', (64, 'Quiet pulsing low strings, muted piano, soft low hum like idling engines, frost on a runway at night, held breath', 'muted piano'),
                 (142, 'Racing string ostinato, propeller-like pulsing basses, sharp snare and deep drums', 'racing strings')),
    'radar': ('C sharp minor', (58, 'Low strings swelling and falling like the sea, dark piano, slow deep drum far away, winter cliffs the night before a landing, solemn and resolute', 'dark piano'),
              (136, 'Broad heroic low strings, thundering drums, insistent piano octaves, the last battle', 'low strings and drums')),
}


# Takes the user chose by ear: these seeds are used whatever the measurements say.
CHOSEN = {'vineyard_calm': 2, 'vineyard_alarm': 2}


def cues():
    out = {}
    for m, (key, calm, alarm) in MISSIONS.items():
        for kind, (bpm, what, lead), rest in (('calm', calm, CALM), ('alarm', alarm, ALARM)):
            parts = ['Intro', 'Verse', 'Chorus', 'Verse', 'Bridge', 'Chorus'] if kind == 'calm' else ['Verse', 'Chorus', 'Verse', 'Chorus']
            out[f'{m}_{kind}'] = (f'{what}. {key}, {bpm} bpm. {rest}', '\n\n'.join(f'[{p} - {lead}, instrumental]' for p in parts) + '\n')
    return out


def generate(name, seed):
    d = os.path.join(BUILD, name); os.makedirs(d, exist_ok=True)
    wav = os.path.join(d, f's{seed}.wav')
    if os.path.exists(wav): return wav
    style, shape = cues()[name]
    ly = os.path.join(d, 'shape.txt'); open(ly, 'w').write(shape)
    tmp = os.path.join(d, f's{seed}.part.wav')
    subprocess.run([ACE, 'run', style, '--lyrics-file', ly, '--duration', str(SECONDS[name.split('_')[1]]), '--seed', str(seed), '-q', '-o', tmp], check=True)
    os.rename(tmp, wav)
    return wav


def db(x): return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9)


def onsets(x, hop=480):                                # how much louder each 10 ms is than the last: where the beats are
    m = x.mean(1); n = len(m) // hop
    e = np.log(np.sqrt((m[:n * hop].reshape(n, hop) ** 2).mean(1)) + 1e-4)
    return np.maximum(np.diff(e, prepend=e[0]), 0)


def loop(x):
    """The steady middle of a take, its last FADE seconds laid over its first: the end is moved (within 6 s)
    to where the two line up best, so the beat carries over the seam."""
    lv = np.array([db(x[i:i + SR // 2]) for i in range(0, len(x) - SR // 2, SR // 2)]); body = np.median(lv)
    on = np.flatnonzero(lv > body - 9)                 # leave out a slow start and the fade at the end
    a, b = on[0] * SR // 2, (on[-1] + 1) * SR // 2
    f = int(FADE * SR); head = onsets(x[a:a + f])
    best = max(range(b - f - 6 * SR, b - f, 480), key=lambda s: np.corrcoef(head, onsets(x[s:s + f]))[0, 1])
    t = np.linspace(0, np.pi / 2, f)[:, None]
    y = x[a:best].copy(); y[:f] = x[a:a + f] * np.sin(t) + x[best:best + f] * np.cos(t)
    return y, float(np.corrcoef(head, onsets(x[best:best + f]))[0, 1])


def listen(wav):
    """What a take is like: level swing, and why it can't be used (if it can't)."""
    from faster_whisper import WhisperModel
    global W
    W = globals().get('W') or WhisperModel('small.en', device='cpu', compute_type='int8', cpu_threads=4)
    x, r = sf.read(wav, dtype='float64', always_2d=True)
    if r != SR: x = resample_poly(x, SR, r)
    if x.shape[1] == 1: x = np.repeat(x, 2, 1)
    y, seam = loop(x)
    n = SR; lv = np.array([db(y[i:i + n]) for i in range(0, len(y) - n, n)])
    words = ' '.join(s.text.strip() for s in W.transcribe(wav, language='en', vad_filter=True)[0] if s.no_speech_prob < .6)
    if re.fullmatch(r'(thank(s| you)( so much)?( for watching)?[.! ]*)+|you|\W*', words, re.I): words = ''   # (what Whisper makes up over plain music)
    hole = int((lv < np.median(lv) - 18).sum())
    bad = [w for w, c in ((f'words: {words[:50]}', bool(words)), (f'{hole} s of silence', hole > 4), ('short', len(y) < 60 * SR)) if c]
    return dict(wav=wav, y=y, seam=seam, swing=float(np.percentile(lv, 95) - np.percentile(lv, 10)), secs=len(y) / SR, bad=bad)


def lufs(path):
    out = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', out)[-1])


def finish(name, y):
    d = os.path.join(BUILD, name); kind = name.split('_')[1]; mission = name.split('_')[0]; n = len(y)
    z = np.concatenate([y, y, y])                      # (filtered on a continuous loop: no seam)
    z = sosfilt(butter(2, 35, 'highpass', fs=SR, output='sos'), z, axis=0)
    band = sosfilt(butter(2, [2000, 4000], 'bandpass', fs=SR, output='sos'), z, axis=0)
    z = (z - band * (1 - 10 ** (-3 / 20)))[n:2 * n]    # (the voice range back a little: the guards and Kestrel stay clear)
    wav = os.path.join(d, 'loop.wav'); sf.write(wav, z, SR, subtype='FLOAT')
    z *= 10 ** ((TARGET[kind] - lufs(wav)) / 20)
    z *= min(1, 0.89 / np.abs(z).max())
    sf.write(wav, z, SR, subtype='PCM_24')
    mp3 = os.path.join(SOUNDS, f'music_{mission}.mp3' if kind == 'calm' else f'music_alarm_{mission}.mp3')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-b:a', '160k', mp3], check=True)
    return lufs(wav)


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('cues', nargs='*'); p.add_argument('--seeds', default='1,2'); p.add_argument('--pick', type=int)
    a = p.parse_args(); names = a.cues or list(cues()); seeds = [a.pick] if a.pick else [int(s) for s in a.seeds.split(',')]
    mine = 'No ACE Music service' in subprocess.run([ACE, 'ps'], capture_output=True, text=True).stdout
    if mine: subprocess.run([ACE, 'service', 'start'], check=True, capture_output=True)
    try:
        with ThreadPoolExecutor(1) as ears:            # (listened to on the CPU while the next take is made on the GPU)
            heard = {n: [ears.submit(listen, generate(n, s)) for s in (seeds if a.pick or '--seeds' in sys.argv else [CHOSEN[n]] if n in CHOSEN else seeds)] for n in names}
            for n in names:
                takes = [h.result() for h in heard[n]]
                good = [t for t in takes if not t['bad']]
                for t in takes: print(f"{n:16s} {os.path.basename(t['wav'])}: {t['secs']:.0f} s, swing {t['swing']:.0f} dB, seam {t['seam']:.2f}", 'REJECTED ' + '; '.join(t['bad']) if t['bad'] else '', flush=True)
                if not good: print(f'{n:16s} NO USABLE TAKE: try other seeds', flush=True); continue
                best = min(good, key=lambda t: t['swing'] - 6 * t['seam'])
                L = finish(n, best['y'])
                json.dump({'model': 'ACE Music V1 Flash (local)', 'take': os.path.basename(best['wav']), 'style': cues()[n][0]}, open(os.path.join(BUILD, n, 'used.json'), 'w'), indent=1)
                print(f"{n:16s} -> {os.path.basename(best['wav'])} at {L:.1f} LUFS", flush=True)
    finally:
        if mine: subprocess.run([ACE, 'service', 'stop'], capture_output=True)
