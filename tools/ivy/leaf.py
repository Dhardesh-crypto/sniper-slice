# python3 tools/ivy/leaf.py   → tools/ivy/leaf.webp
# The ivy's leaf card, drawn: a short shoot with seven five-lobed ivy leaves (Hedera helix), dark
# green with pale veins, each its own shade. (tree.js's own card is a twig of oak-like leaves.)
import math, random
from PIL import Image, ImageDraw, ImageFilter, ImageChops
N, S = 512, 3
W = N * S
random.seed(11)

# Half a leaf's outline from the tip to the stalk, (across, along), the stalk's end at the origin, +y to the tip.
HALF = [(0, 1.0), (.07, .86), (.15, .72), (.2, .6), (.19, .53), (.3, .55), (.43, .56), (.56, .55), (.47, .43), (.4, .31), (.39, .22), (.46, .12), (.47, 0), (.4, -.07), (.28, -.11), (.14, -.08), (.04, -.01)]
VEINS = [(0, .95), (.5, .52), (-.5, .52), (.41, .02), (-.41, .02)]
def smooth(p, n=2):
    for _ in range(n):
        p = [q for i in range(len(p)) for q in ((p[i][0]*.75+p[(i+1)%len(p)][0]*.25, p[i][1]*.75+p[(i+1)%len(p)][1]*.25), (p[i][0]*.25+p[(i+1)%len(p)][0]*.75, p[i][1]*.25+p[(i+1)%len(p)][1]*.75))]
    return p
OUT = smooth(HALF + [(-x, y) for x, y in HALF[::-1]])

def leaf(img, cx, cy, size, ang, col):
    c, s = math.cos(ang), math.sin(ang)
    at = lambda x, y: ((cx + (x * c + y * s) * size) * W, (cy - (-x * s + y * c) * size) * W)
    m = Image.new('L', (W, W)); ImageDraw.Draw(m).polygon([at(*p) for p in OUT], fill=255)
    sh = ImageChops.offset(m, 6 * S, 8 * S).filter(ImageFilter.GaussianBlur(5 * S)).point(lambda v: int(v * .5))     # its shadow on the leaves below
    a = img.getchannel('A'); rgb = img.convert('RGB'); rgb.paste((10, 18, 8), mask=ImageChops.multiply(sh, a))
    L = Image.new('RGB', (W, W), col)
    d = ImageDraw.Draw(L)
    inner = m.filter(ImageFilter.GaussianBlur(9 * S)).point(lambda v: max(0, min(255, (v - 128) * 2)))
    L.paste(tuple(int(v * .78) for v in col), mask=ImageChops.invert(inner))                                       # darker to the rim
    pale = tuple(int(v * .62 + k * .38) for v, k in zip(col, (168, 186, 128)))
    V = Image.new('L', (W, W)); dv = ImageDraw.Draw(V)
    for k, (x, y) in enumerate(VEINS):
        dv.line([at(0, 0), at(x * .5 + (0 if k == 0 else .02 * (1 if x > 0 else -1)), y * .52), at(x * .96, y * .96)], fill=230, width=int((3.0 if k == 0 else 2.2) * S * size / .42), joint='curve')
        for t in (.35, .55, .75):
            bx, by = x * t, y * t; n = math.hypot(x, y); px, py = -y / n, x / n
            for q in (1, -1): dv.line([at(bx, by), at(bx + x * .12 + px * q * .12, by + y * .12 + py * q * .12)], fill=120, width=int(1.2 * S))
    L.paste(pale, mask=V.filter(ImageFilter.GaussianBlur(.8 * S)))
    rgb.paste(L, mask=m); a = ImageChops.lighter(a, m); rgb.putalpha(a)
    return rgb

img = Image.new('RGBA', (W, W), (40, 62, 30, 0))
d = ImageDraw.Draw(img)
d.line([(.5 * W, W), (.49 * W, .72 * W), (.52 * W, .45 * W), (.5 * W, .3 * W)], fill=(74, 62, 40, 255), width=6 * S, joint='curve')
for cx, cy, size, deg, g in [(.5, .84, .30, 128, 0), (.49, .80, .30, -122, 1), (.51, .60, .33, 92, 2), (.50, .64, .33, -84, 0), (.51, .46, .34, 48, 1), (.50, .46, .34, -50, 2), (.50, .42, .38, 2, 3)]:
    base = [(44, 70, 30), (38, 62, 28), (52, 80, 34), (62, 94, 40)][g]
    img = leaf(img, cx, cy, size, math.radians(deg), tuple(int(v * random.uniform(.92, 1.08)) for v in base))
img = img.resize((N, N), Image.LANCZOS)
# Colour bled out past the edges (mips would draw a dark rim).
a = img.getchannel('A'); rgb = img.convert('RGB'); bg = Image.new('RGB', (N, N), (46, 72, 32)); bg.paste(rgb, mask=a.point(lambda v: 255 if v > 200 else 0))
bg.putalpha(a); bg.save('tools/ivy/leaf.webp', quality=88, exact=True)
