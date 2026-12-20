# Frames from sim.py -> one sheet for the game, and a coloured preview on a mid-grey ground.
#   Blender --factory-startup -b -P pack.py -- <framesdir> <outprefix> --cell WxH --cols N [--loop K] [--heat H] [--preview]
# Sheet channels: R = the fire (how hot, 0..1), G = the light on the smoke (times B), B = how much the smoke hides.
import bpy, sys, os, glob
import numpy as np
A = sys.argv[sys.argv.index('--') + 1:]
opt = lambda k, d: A[A.index(k) + 1] if k in A else d
cw, ch = map(int, opt('--cell', '256x256').split('x')); cols = int(opt('--cols', 8)); loop = int(opt('--loop', 0)); heat = float(opt('--heat', 1))
def load(p):
    i = bpy.data.images.load(p); i.colorspace_settings.name = 'Non-Color'; w, h = i.size
    a = np.empty(w * h * 4, np.float32); i.pixels.foreach_get(a); bpy.data.images.remove(i)
    a = a.reshape(h, w, 4); fy, fx = h // ch, w // cw            # (bottom row first; averaged down to the cell)
    return a[:ch * fy, :cw * fx].reshape(ch, fy, cw, fx, 4).mean((1, 3))
F = [load(p) for p in sorted(glob.glob(os.path.join(A[0], '*.exr')))]
if loop:                                                          # the tail melts into the frames before the start
    n = len(F) - loop
    F = [F[i] if i >= loop else F[i] * (w := (i + .5) / loop) + F[n + i] * (1 - w) for i in range(n)]
if fade := int(opt('--fade', 0)): F = [a * np.array([1, 1, 1, 1]) * min(1, (len(F) - 1 - i) / fade) for i, a in enumerate(F)]   # the last frames thin away
E = []
for a in F:                                                       # (bpy hands over premultiplied pixels)
    al = np.clip(a[..., 3], 0, 1); r = 1 - np.exp(-np.maximum(a[..., 0], 0) * heat)
    g = np.clip(a[..., 1], 0, 1)                                  # (times the cover, as rendered: dark where there's no smoke, so no noise to compress)
    x, y = np.linspace(0, 1, cw)[None], np.linspace(0, 1, ch)[:, None]
    edge = np.clip(np.minimum(x, 1 - x) / .06, 0, 1) * np.clip((1 - y) / .1, 0, 1)   # nothing cut off at the cell's sides and top
    E.append(np.stack([r * edge, g * edge, al * edge], -1))
def sheet(C, cols):
    rows = -(-len(C) // cols); S = np.zeros((rows * C[0].shape[0], cols * C[0].shape[1], 3), np.float32)
    h, w = C[0].shape[:2]
    for i, c in enumerate(C): r = rows - 1 - i // cols; S[r * h:(r + 1) * h, (i % cols) * w:(i % cols + 1) * w] = c
    return S
def save(S, p, cs):
    h, w = S.shape[:2]; im = bpy.data.images.new('o', w, h, alpha=False, float_buffer=False); im.colorspace_settings.name = cs
    im.pixels.foreach_set(np.concatenate([S, np.ones((h, w, 1), np.float32)], -1).astype(np.float32).ravel()); im.filepath_raw = p; im.file_format = 'PNG'; im.save()
def ramp(v):                                                      # the same colours as src/fx/flipbook.js
    v = v[..., None]; s = lambda a, b: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
    return np.array([1, .10, .012]) * s(0, .45) * .9 + np.array([1.2, .55, .08]) * s(.3, .8) * 1.2 + np.array([1, .9, .55]) * s(.7, 1) * 1.6
if '--preview' in A:
    bg = np.array([.10, .12, .13]); P = []
    for c in E:
        x = bg * (1 - c[..., 2:3]) + np.array([.16, .15, .14]) * c[..., 1:2] + ramp(c[..., 0])
        x = x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14); P.append(np.clip(x, 0, 1) ** (1 / 2.2))
    save(sheet(P, min(cols, len(P))), A[1] + '_preview.png', 'Non-Color')
else: save(sheet(E, cols), A[1] + '.png', 'Non-Color')
q = np.stack(E); print('PACKED', len(E), 'max', q.max((0, 1, 2)).round(2), 'fire mean per frame', q[..., 0].mean((1, 2)).round(3)[::max(1, len(E) // 10)])
