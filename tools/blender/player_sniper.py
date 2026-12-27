# The player's sniper (Tripo, models-src/tripo/player_sniper.glb), toned before he is rigged:
# the smock's front matched to its faded back, the leather browner, the face and hands dirtier.
#   npx gltf-transform simplify models-src/tripo/player_sniper.glb light.glb --ratio 0.13 --error 0.002
#   blender -b -P tools/blender/player_sniper.py -- light.glb toned.glb
#   blender -b -P tools/blender/tripo_rig.py -- toned.glb models-src/player_sniper.glb --arms 86
# Where each texel sits on the body comes from splatting the triangles into the texture's space.
import bpy, sys, math, numpy as np
src, out = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
o = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.polygons)); me = o.data
me.calc_loop_triangles()
T = len(me.loop_triangles)
co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ np.array(o.matrix_world.to_3x3()).T
uv = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
tl = np.empty(T * 3, int); me.loop_triangles.foreach_get('loops', tl); tl = tl.reshape(-1, 3)
tv = np.empty(T * 3, int); me.loop_triangles.foreach_get('vertices', tv); tv = tv.reshape(-1, 3)
P, U = co[tv], uv[tl]
nrm = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-12
N = 1024; pos = np.zeros((N, N, 3)); nx = np.zeros((N, N)); hit = np.zeros((N, N), bool)
G = 14
for i in range(G + 1):
    for j in range(G + 1 - i):
        w = np.array([i, j, G - i - j]) / G
        q = (np.einsum('k,nkd->nd', w, U) * N).astype(int) % N
        pos[q[:, 1], q[:, 0]] = np.einsum('k,nkd->nd', w, P); nx[q[:, 1], q[:, 0]] = nrm[:, 0]; hit[q[:, 1], q[:, 0]] = True
for _ in range(6):      # (the gutters round each island)
    for ax, s in ((0, 1), (0, -1), (1, 1), (1, -1)):
        m = ~hit & np.roll(hit, s, ax)
        pos[m] = np.roll(pos, s, ax)[m]; nx[m] = np.roll(nx, s, ax)[m]; hit |= m
R = 2048; k = R // N; big = lambda a: a.repeat(k, 0).repeat(k, 1)
lo, hi = co.min(0), co.max(0); H = hi[2] - lo[2]
z = big((pos[..., 2] - lo[2]) / H); side = big(np.abs(pos[..., 1] - (lo[1] + hi[1]) / 2) / H); front = big(nx); hit = big(hit)
img = next(n.inputs['Base Color'].links[0].from_node.image for n in me.materials[0].node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
img.scale(R, R)
px = np.empty(R * R * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(R, R, 4); c = px[..., :3].copy()
mx, mn = c.max(-1), c.min(-1); sat = (mx - mn) / (mx + 1e-4); r, g, b = c[..., 0], c[..., 1], c[..., 2]
red = np.clip(((r - g) / (mx + 1e-4) - 0.24) / 0.10, 0, 1)
smooth = lambda x, a, b_: np.clip((x - a) / (b_ - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b_ - a), 0, 1))
hands = hit * np.where(side > 0.40, 1, (side > 0.345) * red)
face = hit * (z > 0.83) * (side < 0.055) * (front > -0.2) * red
belt = hit * (z > 0.50) * (z < 0.66) * (side < 0.2)
leather = belt * red * (sat > 0.5) * (mx < 0.6)
smock = hit * (z > 0.40) * (z < 0.86) * (side < 0.40) * (1 - leather)
back, fr = (smock > 0.5) & (front < -0.4), (smock > 0.5) & (front > -0.2)
mb, sb, mf, sf = c[back].mean(0), c[back].std(0), c[fr].mean(0), c[fr].std(0)
print('back', mb, sb, 'front', mf, sf, 'leather', (leather > .5).sum(), 'face', (face > .5).sum())
w = (smock * (1 - smooth(-front, 0.0, 0.7)))[..., None]
lum = c.mean(-1, keepdims=True); flat = mb.mean() + (lum - mb.mean()) * 0.62          # (patches closer in brightness...)
hue = mb / mb.mean() * 0.72 + (c / (lum + 1e-3)) * 0.28                              # (...and nearly one faded colour)
c = c * (1 - w) + np.clip(flat * hue, 0, 1) * w
grey = c.mean(-1, keepdims=True)
c = c * (1 - leather[..., None]) + (grey * np.array([1.12, 0.86, 0.62]) * 0.8) * leather[..., None]
# Dirt: soft noise over the skin, plus smears of camouflage cream.
rng = np.random.default_rng(4)
def noise(n):
    a = rng.random((n + 1, n + 1)); t = np.linspace(0, n, R, endpoint=False); i = t.astype(int); f = t - i; f = f * f * (3 - 2 * f)
    row = a[i][:, i] * (1 - f)[None] + a[i][:, i + 1] * f[None]; row2 = a[i + 1][:, i] * (1 - f)[None] + a[i + 1][:, i + 1] * f[None]
    return row * (1 - f)[:, None] + row2 * f[:, None]
n = noise(40) * .5 + noise(110) * .3 + noise(300) * .2
skin = np.maximum(face, hands * np.clip(red + .3, 0, 1))[..., None]
grey = c.mean(-1, keepdims=True)
s = (c * 0.72 + grey * 0.28) * np.array([0.84, 0.84, 0.80])
d = (smooth(n, 0.42, 0.68) * 0.62)[..., None]
s = s * (1 - d) + np.array([0.19, 0.155, 0.10]) * d
c = c * (1 - skin) + s * skin
px[..., :3] = np.clip(c, 0, 1); img.pixels.foreach_set(px.ravel()); img.update(); img.pack()
for i in bpy.data.images:
    if i is not img and i.size[0] > R: i.scale(R, R); i.pack()
# Hands: made flat and open, they lay along the rifle like boards. The fingers are wrapped round an
# arc from the knuckles (the hand's last 9 cm, scaled), a loose fist that also hangs right at his side.
wm = o.matrix_world; inv = wm.inverted(); k = H / 1.8
KN, RAD, MAX = 0.088 * k, 0.034 * k, 2.35     # knuckles to fingertips, the arc's radius, how far round (rad)
for sgn, tip in ((1, hi[1]), (-1, -lo[1])):
    hv = [(v, wm @ v.co) for v in me.vertices]
    hv = [(v, p) for v, p in hv if sgn * p.y > tip - KN]
    kz = float(np.median([p.z for v, p in hv if sgn * p.y < tip - KN + 0.012 * k]))      # the knuckles' height
    for v, p in hv:
        d = sgn * p.y - (tip - KN); a = min(d / KN * MAX, MAX); h = p.z - kz
        c_ = (tip - KN, kz - RAD)                    # the arc's middle, below the knuckles
        r_ = RAD + h
        v.co = inv @ __import__('mathutils').Vector((p.x, sgn * (c_[0] + math.sin(a) * r_), c_[1] + math.cos(a) * r_))
me.update()
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_image_format='JPEG', export_jpeg_quality=95)
