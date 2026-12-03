# The ez-tree trees' textures, from CC0 photographs (credited in public/textures/CREDITS.md):
#   leaves  ambientCG LeafSet019 (conifer sprays) for the silver fir, LeafSet009 (beech-like leaves)
#           for the beech: single leaves cut out by their opacity and laid into a twig's spray, so
#           one leaf card of ez-tree carries a cluster (a card per leaf would cost ten times the cards)
#   bark    Poly Haven bark_brown_02 (grey, fissured: the fir), chinese_hackberry_bark (smooth, lichen
#           spots, greyed: the beech), colour and GL normal map
# Run with the downloads in one folder (the 1K PNG zips of ambientCG unpacked, Poly Haven's 1k jpgs):
#   python3 tools/eztree/textures.py <downloads>   → tools/eztree/tex/*.webp (what the grower
#   page shows and export.mjs puts into the models), then node tools/eztree/export.mjs
import sys, os, math, random
from PIL import Image, ImageDraw, ImageEnhance

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), 'tex'); os.makedirs(OUT, exist_ok=True)

def leaves(name):
    col = Image.open(f'{SRC}/{name}/{name}_1K-PNG_Color.png').convert('RGB')
    op = Image.open(f'{SRC}/{name}/{name}_1K-PNG_Opacity.png').convert('L')
    rgba = col.copy(); rgba.putalpha(op)
    # The pieces: connected areas of the opacity, found on a small copy.
    S = 128; m = op.resize((S, S)); px = m.load(); seen = set(); boxes = []
    for y in range(S):
        for x in range(S):
            if px[x, y] > 100 and (x, y) not in seen:
                st = [(x, y)]; seen.add((x, y)); x0 = x1 = x; y0 = y1 = y; n = 0
                while st:
                    a, b = st.pop(); n += 1
                    x0, x1, y0, y1 = min(x0, a), max(x1, a), min(y0, b), max(y1, b)
                    for c, d in ((a+1, b), (a-1, b), (a, b+1), (a, b-1)):
                        if 0 <= c < S and 0 <= d < S and (c, d) not in seen and px[c, d] > 100: seen.add((c, d)); st.append((c, d))
                if n > 40: boxes.append(tuple(int(v * 1024 / S) for v in (x0 - 1, y0 - 1, x1 + 2, y1 + 2)))
    return [rgba.crop(b) for b in boxes]

def spray(pieces, out, n, spread, length, size, seed, stem=(78, 62, 44)):
    # A twig from the bottom middle of the card up toward its top, the pieces along it alternately
    # left and right, each pivoted about its own base on the twig (size: a piece's length, a share
    # of the card), smaller toward the tip, and one at the tip.
    rnd = random.Random(seed); W = 1024
    card = Image.new('RGBA', (W, W), (0, 0, 0, 0)); g = ImageDraw.Draw(card)
    top = W * (1 - length)
    g.line([(W / 2, W), (W / 2, top)], fill=stem + (255,), width=8)
    for i in range(n + 1):
        p = pieces[rnd.randrange(len(pieces))]
        if p.width > p.height: p = p.rotate(90, expand=True)          # (point up)
        f = i / n
        L = W * size * (1 - 0.4 * f) * (0.85 + 0.3 * rnd.random())
        q = p.resize((max(1, int(p.width * L / p.height)), max(1, int(L))), Image.LANCZOS)
        piv = Image.new('RGBA', (2 * q.height, 2 * q.height), (0, 0, 0, 0))
        piv.alpha_composite(q, (q.height - q.width // 2, 0))           # (its base at the middle)
        side = -1 if i % 2 else 1
        ang = 0 if i == n else side * spread * (0.8 + 0.4 * rnd.random())
        piv = piv.rotate(ang, resample=Image.BICUBIC)
        y = W - (W - top) * (0.2 + 0.8 * f)
        card.alpha_composite(piv, (int(W / 2 - piv.width / 2), int(y - piv.height / 2)))
    card = ImageEnhance.Color(card).enhance(0.9)
    card.resize((512, 512), Image.LANCZOS).save(f'{OUT}/{out}.png')

fir = leaves('LeafSet019'); beech = leaves('LeafSet009')
print('pieces', len(fir), len(beech))
spray(fir, 'fir_leaf', 22, 72, 0.94, 0.36, 3)
spray(beech, 'beech_leaf', 9, 52, 0.85, 0.27, 5)

def bark(name, out, sat=1.0, bright=1.0):
    c = Image.open(f'{SRC}/bark/{name}.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)
    c = ImageEnhance.Brightness(ImageEnhance.Color(c).enhance(sat)).enhance(bright)
    c.save(f'{OUT}/{out}_bark.png')
    Image.open(f'{SRC}/bark/{name}_nor.jpg').convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{OUT}/{out}_bark_n.png')
bark('bark_brown_02', 'fir', 0.8)
bark('chinese_hackberry_bark', 'beech', 0.35, 1.25)
# WebP for the models (export.mjs embeds these): leaves 512 with alpha, bark 512, normal maps 256.
for f in sorted(os.listdir(OUT)):
    if not f.endswith('.png'): continue
    im = Image.open(f'{OUT}/{f}'); n = f[:-4]
    size = 256 if n.endswith('_n') else 512
    im.resize((size, size), Image.LANCZOS).save(f'{OUT}/{n}.webp', quality=86 if 'leaf' in n else 82, method=6)
    print(n + '.webp', os.path.getsize(f'{OUT}/{n}.webp') // 1024, 'KB')
    os.remove(f'{OUT}/{f}')                       # (only the WebP is kept)
