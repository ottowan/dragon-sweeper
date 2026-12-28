"""Turns painted green-screen (or magenta) sheets into game sprites: python paint.py <element> <sprites dir> [baby|teen|adult|breath|evolve ...]

art/source holds, per stage, <element>-<stage>-fly and -moods (4x2 poses, facing right), and for the
adult -breath; a missing sheet is stood in for by the pose in <element>-<stage>-ref. <element>-breath-fx is the flame alone on black. Needs Pillow, numpy and opencv.
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from math import cos, pi, sin
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).parent
SRC, SIZE, PAD, GROUND = HERE / "source", 320, 60, 292
# How tall the dragon stands in a frame, before the game zooms the small ones in.
MOUTH = {"baby": (218, 208), "teen": (212, 180), "adult": (214, 136)}
# The light each element gives off: crumbs, glow and rays.
LIGHT = {"fire": (255, 160, 55), "water": (70, 190, 255), "earth": (150, 205, 70), "wind": (120, 225, 205), "light": (255, 214, 90), "dark": (170, 110, 255)}
# Every baby cheers and smirks with its tail on the wrong side; mirrored so it stays on the left.
FLIP = {"baby": (3, 7)}
# The adult's eyes in its dizzy pose, the same on every element: middle and half width, half height.
EYES = (277.3, 216, 10.5, 10.5), (304.5, 217.5, 5.8, 8.8)
BODY = {"baby": 172, "teen": 216, "adult": 258}


def key(im):
    a = np.asarray(im.convert("RGB")).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    if a[2:12, 2:12, 0].mean() > 180 and a[2:12, 2:12, 1].mean() < 90:
        return key_pink(a)
    m = np.maximum(r, b)
    al = np.clip(1 - (g - m - 6) / 110, 0, 1)
    al[r >= g] = 1  # fire is yellow: red runs higher than green, so it stays solid
    al[al < 0.06] = 0
    out = np.stack([r, np.where(r >= g, g, np.minimum(g, m)), b], -1)
    e = (al > 0) & (al < 1)
    out[e] = np.clip((out[e] - (1 - al[e])[:, None] * np.array([20, 0, 10])) / np.maximum(al[e], 0.35)[:, None], 0, 255)
    # firelight over the green screen turns lime: near an edge nothing may be greener than real fire
    edge = cv2.erode((al > 0.97).astype(np.uint8), np.ones((9, 9))) == 0
    lime = edge & (out[..., 1] > out[..., 0] * 0.72) & (out[..., 2] < out[..., 0] * 0.8)  # frost is left alone
    out[..., 1][lime] = out[..., 0][lime] * 0.72
    al = np.where(edge & (al < 1), np.clip((al - 0.12) / 0.8, 0, 1), al)
    return np.dstack([out, al * 255]).astype(np.uint8)


def key_pink(a):
    """Green dragons are painted on magenta; only the pink that red and blue share is taken away."""
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    over = np.minimum(r, b) - g
    al = np.clip(1 - (over - 14) / 150, 0, 1)
    al[al < 0.06] = 0
    out = np.clip((a - (1 - al)[..., None] * np.array([250, 4, 246])) / np.maximum(al, 0.35)[..., None], 0, 255)
    edge = cv2.erode((al > 0.97).astype(np.uint8), np.ones((7, 7))) == 0
    cut = np.where(edge, np.maximum(np.minimum(out[..., 0], out[..., 2]) - out[..., 1], 0), 0)
    out[..., 0] -= cut
    out[..., 2] -= cut
    al = np.where(edge & (al < 1), np.clip((al - 0.12) / 0.8, 0, 1), al)
    return np.dstack([out, al * 255]).astype(np.uint8)


def load(path):
    im = Image.open(path).convert("RGB")
    if im.width != 1344:  # some downloads come twice as large
        im = im.resize((1344, round(im.height * 1344 / im.width)), Image.LANCZOS)
    return im


def cells(path, cols=4, rows=2):
    """Each pose alone in its padded cell, with the loose sparks near it."""
    k = key(load(path))
    H, W = k.shape[:2]
    cw, ch = W / cols, H / rows
    _, lab, st, cen = cv2.connectedComponentsWithStats((k[..., 3] > 40).astype(np.uint8), connectivity=8)
    big = sorted(range(1, len(st)), key=lambda i: -st[i][4])[: cols * rows]
    big.sort(key=lambda i: (int(cen[i][1] / ch), cen[i][0]))
    out = []
    for n, b in enumerate(big):
        x0, y0 = int(n % cols * cw), int(n // cols * ch)
        keep = np.zeros(len(st), bool)
        for i in range(1, len(st)):
            keep[i] = i == b or (i not in big and st[i][4] > 5 and x0 <= cen[i][0] < x0 + cw and y0 <= cen[i][1] < y0 + ch)
        m = k.copy()
        m[..., 3] = np.where(cv2.dilate(keep[lab].astype(np.uint8), np.ones((5, 5))) > 0, m[..., 3], 0)
        big_m = np.pad(m, ((PAD, PAD), (PAD, PAD), (0, 0)))
        out.append(big_m[y0 : y0 + int(ch) + 2 * PAD, x0 : x0 + int(cw) + 2 * PAD])
    return out


def grey(c):
    a = c[..., 3:] / 255
    return (c[..., :3] * a + 128 * (1 - a)).astype(np.uint8)


def steady(first, frames):
    """Moves every pose so the belly stays put; the first pose sets the place."""
    ys, xs = np.nonzero(first[..., 3] > 200)
    cx, cy = int(np.median(xs)), int(np.median(ys))
    tpl = grey(first)[cy - 30 : cy + 45, cx - 40 : cx + 40]
    out = []
    for c in frames:
        r = cv2.matchTemplate(grey(c), tpl, cv2.TM_CCOEFF_NORMED)
        lim = np.full_like(r, -1)
        lim[max(0, cy - 75) : cy + 15, max(0, cx - 85) : cx + 5] = r[max(0, cy - 75) : cy + 15, max(0, cx - 85) : cx + 5]
        _, v, _, (x, y) = cv2.minMaxLoc(lim)
        dx, dy = (cx - 40 - x, cy - 30 - y) if v > 0.7 else (0, 0)
        out.append(cv2.warpAffine(c, np.float32([[1, 0, dx], [0, 1, dy]]), (c.shape[1], c.shape[0])))
    return out


def lone(path, like=None):
    """The single design pose, put where the flying one stands and as tall as it."""
    k = key(Image.open(path))
    _, lab, st, _ = cv2.connectedComponentsWithStats((k[..., 3] > 40).astype(np.uint8), connectivity=8)
    near = cv2.dilate((lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8), np.ones((25, 25)))
    k[..., 3] = np.where(near > 0, k[..., 3], 0)
    ys, xs = np.nonzero(k[..., 3] > 200)
    top, foot, mid, z = 90, 400, 228, 1.0
    if like is not None:
        ly, lx = np.nonzero(like[..., 3] > 200)
        top, foot, mid = ly.min(), ly.max(), int(np.median(lx))
    z = (foot - top) / (ys.max() - ys.min())
    m = np.float32([[z, 0, mid - z * np.median(xs)], [0, z, foot - z * ys.max()]])
    size = (like.shape[1], like.shape[0]) if like is not None else (456, 498)
    return unmul(cv2.warpAffine(premul(k), m, size, flags=cv2.INTER_AREA if z < 1 else cv2.INTER_CUBIC))


def dizzy(im):
    """Swirls over the adult's eyes; the painted ones are too small to read as dizzy."""
    a, k = np.asarray(im), 8
    skin = np.median(a[218:226, 288:296, :3].reshape(-1, 3), 0)
    big = Image.new("RGBA", (im.width * k, im.height * k))
    d = ImageDraw.Draw(big)
    for x, y, w, h in EYES:
        d.ellipse([(x - w) * k, (y - h) * k, (x + w) * k, (y + h) * k], fill=(*(int(v + (255 - v) * 0.12) for v in skin), 255), outline=(24, 16, 26, 255), width=int(1.5 * k))
        turn = [(q * 1.9 * 2 * pi, 0.05 + q * 0.68) for q in np.linspace(0, 1, 90)]
        d.line([((x + cos(t) * w * r) * k, (y + sin(t) * h * r) * k) for t, r in turn], fill=(24, 16, 26, 255), width=int((1.7 if w > 8 else 1.3) * k), joint="curve")
    out = im.copy()
    out.alpha_composite(big.resize(im.size, Image.LANCZOS))
    out.putalpha(im.getchannel("A"))
    return out


def chill(im):
    a = np.asarray(im).astype(np.float32)
    a[..., :3] = a[..., :3] * 0.55 + a[..., :3].mean(2, keepdims=True) * np.array([0.3, 0.5, 0.62]) + np.array([4, 16, 34])
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


class Stage:
    def __init__(self, el, name):
        self.name, self.el = name, el
        sheet, moods, ref = (SRC / f"{el}-{name}-{k}" for k in ("fly.jpeg", "moods.jpeg", "ref.png"))
        fly = cells(sheet) if sheet.exists() else [lone(ref)] * 8
        self.still = not sheet.exists()
        self.fly = [Image.fromarray(c) for c in steady(fly[0], fly)]
        if moods.exists():
            c = cells(moods)
            for i in FLIP.get(name, ()):
                c[i] = c[i][:, ::-1]
            self.mood = [Image.fromarray(c) for c in steady(fly[0], c)]
            if name == "adult":
                self.mood[5] = dizzy(self.mood[5])
        else:  # until its reactions are painted, the design pose and the wing-beat stand in for them
            f, pose = self.fly, Image.fromarray(lone(ref, fly[0]))
            self.mood = [pose, f[0], f[2], pose, f[0], f[4], chill(f[4]), pose]
        p = SRC / f"{el}-{name}-breath.jpeg"
        self.breath = None
        if p.exists():
            self.breath = [Image.fromarray(c) for c in steady(fly[0], cells(p))]
        ys, xs = np.nonzero(fly[0][..., 3] > 200)
        self.top, self.foot, self.mid = ys.min(), ys.max(), int(np.median(xs))
        self.scale = BODY[name] / (self.foot - self.top)
        self.left = 160 - 8

    def draw(self, im, dx=0, dy=0, sx=1.0, sy=1.0, rot=0.0):
        """One pose on a frame, squashed and turned about the feet."""
        s = self.scale
        fx, fy = self.left + dx, GROUND + dy
        a = rot * pi / 180
        m = np.array([[cos(a) * s * sx, -sin(a) * s * sy], [sin(a) * s * sx, cos(a) * s * sy]])
        inv = np.linalg.inv(m)
        off = np.array([self.mid, self.foot]) - inv @ np.array([fx, fy])
        big = 2  # drawn double and shrunk, so the edges stay smooth
        t = (*(inv[0] / big), off[0], *(inv[1] / big), off[1])
        pre = Image.fromarray(premul(np.asarray(im)))
        r = pre.transform((SIZE * big, SIZE * big), Image.AFFINE, t, Image.BICUBIC).resize((SIZE, SIZE), Image.LANCZOS)
        return Image.fromarray(unmul(np.asarray(r)))

    def head(self):
        """Where the mouth is, in the frame."""
        return MOUTH[self.name]


def premul(a):
    a = a.astype(np.float32)
    a[..., :3] *= a[..., 3:] / 255
    return a.round().astype(np.uint8)


def unmul(a):
    a = a.astype(np.float32)
    a[..., :3] = np.clip(a[..., :3] * 255 / np.maximum(a[..., 3:], 1), 0, 255)
    return a.astype(np.uint8)


blank = lambda: Image.new("RGBA", (SIZE, SIZE))
clamp = lambda v: max(0.0, min(1.0, v))
ease = lambda v: clamp(v) ** 2 * (3 - 2 * clamp(v))
hump = lambda v: sin(clamp(v) * pi)
wave = lambda t, n=1: sin(t * n * 2 * pi)


def layer(draw, blur=0):
    """Vector bits, drawn at four times the size for smooth edges."""
    im = Image.new("RGBA", (SIZE * 4, SIZE * 4))
    draw(ImageDraw.Draw(im), 4)
    im = im.resize((SIZE, SIZE), Image.LANCZOS)
    return im.filter(ImageFilter.GaussianBlur(blur)) if blur else im


def shadow(w, o=70):
    return layer(lambda d, k: d.ellipse([(160 - w) * k, 285 * k, (160 + w) * k, 303 * k], fill=(40, 10, 0, o)), 3)


def glow(x, y, r, rgb, o):
    g = np.zeros((SIZE, SIZE, 4), np.float32)
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    d = np.hypot(xx - x, yy - y) / max(r, 1)
    g[..., :3] = rgb
    g[..., 3] = np.clip(1 - d, 0, 1) ** 1.6 * 255 * clamp(o)
    g[..., :3] += (255 - g[..., :3]) * (np.clip(1 - d * 1.6, 0, 1) ** 1.5)[..., None]
    return Image.fromarray(g.astype(np.uint8))


def star(d, k, x, y, r, fill, rot=0.0, n=4, inner=0.32, line=(110, 50, 0, 255)):
    pts = [((x + cos(rot + i * pi / n) * r * (1 if i % 2 == 0 else inner)) * k, (y + sin(rot + i * pi / n) * r * (1 if i % 2 == 0 else inner)) * k) for i in range(2 * n)]
    d.polygon(pts, fill=fill, outline=line, width=int(1.6 * k))


def heart(d, k, x, y, r):
    d.polygon([((x + r * 0.95 * sin(a) ** 3) * k, (y - r * 0.06 * (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a))) * k) for a in np.linspace(0, 2 * pi, 40)], fill=(255, 84, 120, 255), outline=(130, 16, 50, 255), width=int(1.6 * k))


def stack(*ims):
    out = blank()
    for i in ims:
        if i is not None:
            out.alpha_composite(i)
    return out


def moves(s, tile):
    """The seven moves of one stage, twelve frames each."""
    w = {"baby": 62, "teen": 66, "adult": 78}[s.name]
    air = s.name != "baby"
    hover = (lambda t: -9 - 5 * wave(t)) if air else (lambda t: 0)
    sh = shadow(w, 48 if air else 80)
    mx, my = s.head()
    rows = []
    order = [0, 1, 2, 3, 4, 4, 5, 6, 7, 7, 0, 0] if air else [0, 0, 1, 6, 2, 3, 4, 3, 2, 6, 1, 7]  # 5 crouches, which reads as a jerk
    puff = (lambda i: 0.018 * wave(i / 12)) if not air or s.still else (lambda i: 0)
    rows.append([stack(sh, s.draw(s.fly[n], dy=hover(i / 12), sy=1 + puff(i), sx=1 - puff(i) / 2)) for i, n in enumerate(order)])

    eat = []
    for i in range(12):
        t = i / 11
        if i < 5:
            v = ease(i / 4.4)
            size = int(66 - 34 * v)
            food = blank()
            r = tile.resize((size, size), Image.LANCZOS).rotate(-300 * v, Image.BICUBIC, expand=True)
            food.alpha_composite(r, (int(272 + (mx - 272) * v - r.width / 2), max(0, int(44 + (my - 44) * v - 46 * hump(v) - r.height / 2))))
            eat.append(stack(sh, s.draw(s.mood[0], dy=hover(0), sy=1 + 0.03 * v), food))
        elif i < 9:
            c = i % 2
            bits = layer(lambda d, k: [d.ellipse([(mx - 12 + j * 13 - 3) * k, (my + 12 + 9 * ((i + j) % 4) - 3) * k, (mx - 12 + j * 13 + 3) * k, (my + 12 + 9 * ((i + j) % 4) + 3) * k], fill=(*LIGHT[s.el], 230)) for j in range(4)])
            eat.append(stack(sh, s.draw(s.mood[1], dy=hover(0), sy=0.97 if c else 1.02, sx=1.025 if c else 0.99), bits))
        else:
            v = (i - 8) / 3
            love = layer(lambda d, k: [heart(d, k, mx + 26, my - 58 - 26 * v, 12 + 4 * v), heart(d, k, mx - 78, my - 50 - 18 * v, 9 + 2 * v)])
            eat.append(stack(sh, s.draw(s.mood[2], dy=hover(0) - 10 * hump(v), sy=1.02), love))
    rows.append(eat)

    joy = []
    for i in range(12):
        h = abs(sin(i / 12 * 2 * pi))
        joy.append(stack(shadow(w * (1 - 0.25 * h), 60), s.draw(s.mood[3], dy=hover(0) - 20 * h, sy=1 + 0.04 * h - 0.06 * (h < 0.2), sx=1 - 0.02 * h + 0.05 * (h < 0.2), rot=3 * wave(i / 12))))
    rows.append(joy)

    bomb = []
    cy = GROUND - BODY[s.name] * 0.5
    for i in range(12):
        t = i / 11
        if i < 5:
            v = i / 4
            body = s.draw(s.mood[4], dx=-16 * hump(v), dy=hover(0) - 12 * hump(v), rot=-9 * hump(v))
            burst = layer(lambda d, k: [star(d, k, 160, cy, 52 + 88 * ease(v), (255, 122, 26, int(255 * (1 - v * v))), v, 11, 0.62, (255, 243, 176, int(255 * (1 - v)))), d.ellipse([(160 - 30 - 36 * v) * k, (cy - 30 - 36 * v) * k, (160 + 30 + 36 * v) * k, (cy + 30 + 36 * v) * k], fill=(255, 244, 184, int(255 * (1 - v))))]) if v < 1 else None
        else:
            v = (i - 5) / 6
            body, burst = s.draw(s.mood[5], dy=hover(0) + 3, rot=6 * wave(v, 1.5) * (1 - 0.5 * v)), None
        smoke = layer(lambda d, k: [d.ellipse([(160 + cos(j * 1.05) * (44 + 60 * t) - 12 - 12 * t) * k, (cy + sin(j * 1.05) * 44 - 64 * t - 12 - 12 * t) * k, (160 + cos(j * 1.05) * (44 + 60 * t) + 12 + 12 * t) * k, (cy + sin(j * 1.05) * 44 - 64 * t + 12 + 12 * t) * k], fill=(70, 62, 78, int(150 * (1 - t)))) for j in range(6)], 6) if i > 1 else None
        top = GROUND - BODY[s.name] * (0.86 if s.name != "baby" else 0.92)
        daze = layer(lambda d, k: [star(d, k, mx - 24 + cos(a) * 44, max(14, top) + sin(a) * 10, 11, (255, 216, 74, 255), a, 5, 0.45) for a in [(v * 1.4 + j / 3) * 2 * pi for j in range(3)]]) if i >= 5 else None
        bomb.append(stack(sh, body, smoke, burst, daze))
    rows.append(bomb)

    ice = []
    h, hw = BODY[s.name] * 0.98, {"baby": 92, "teen": 108, "adult": 124}[s.name]
    for i in range(12):
        g = ease(i / 3.5)

        def block(d, k):
            P = lambda *q: [((160 + x * hw) * k, (300 - y * h) * k) for x, y in q]
            d.polygon(P((-0.92, 0), (-1, 0.5), (-0.72, 0.9), (0, 1), (0.74, 0.88), (1, 0.48), (0.88, 0)), fill=(168, 230, 255, 105), outline=(255, 255, 255, 235), width=4 * k)
            d.line(P((-0.72, 0.9), (-0.52, 0.55), (-0.62, 0)), fill=(255, 255, 255, 170), width=3 * k)
            d.line(P((0.74, 0.88), (0.56, 0.5), (0.66, 0)), fill=(255, 255, 255, 170), width=3 * k)
            d.line(P((-0.34, 0.84), (-0.5, 0.64)), fill=(255, 255, 255, 230), width=7 * k)
            d.line(P((-0.2, 0.86), (-0.44, 0.55)), fill=(255, 255, 255, 190), width=5 * k)

        def snow(d, k):
            for j in range(6):
                a = (i / 12 + j / 6) % 1
                x, y, r = 54 + j * 42 + 8 * wave(a), 40 + 230 * a, 7 * hump(a)
                for q in range(3):
                    d.line([(x + cos(q * pi / 3 + a) * r) * k, (y + sin(q * pi / 3 + a) * r) * k, (x - cos(q * pi / 3 + a) * r) * k, (y - sin(q * pi / 3 + a) * r) * k], fill=(255, 255, 255, 235), width=2 * k)

        b = layer(block)
        b.putalpha(b.getchannel("A").point(lambda v: int(v * g)))
        ice.append(stack(sh, s.draw(s.mood[6], dx=(2 if i % 2 else -2) if i > 2 else 0, dy=hover(0) + 4), b, layer(snow)))
    rows.append(ice)

    win = []
    tint = [(255, 93, 134), (255, 210, 63), (95, 208, 255), (139, 227, 106), (201, 139, 255)]
    for i in range(12):
        t = i / 12
        bits = layer(lambda d, k: [d.polygon([((18 + j * 67 % 288 + x) * k, (12 + 268 * ((t + j * 0.37) % 1) + y) * k) for x, y in [(-5, -2 - 2 * wave(t, 2)), (4, -4), (5, 2 + 2 * wave(t, 2)), (-4, 4)]], fill=(*tint[j % 5], int(255 * min(1, 1.6 * hump((t + j * 0.37) % 1))))) for j in range(12)])
        win.append(stack(glow(160, cy, 158, LIGHT[s.el], 0.6 + 0.15 * wave(t)), sh, s.draw(s.mood[7] if i < 6 else s.mood[3], dy=hover(0) - 8 * abs(wave(t)), sy=1 + 0.02 * wave(t, 2)), bits))
    rows.append(win)

    # Winding up, the blast (the game lays the flame over it) and a smug finish.
    if s.breath:
        pose = [s.breath[n] for n in (0, 1, 1, 2, 3, 3, 3, 3, 3, 3, 7, 7)]  # 4-6 have painted fire cut off by their cells
    else:
        pose = [s.fly[0], s.mood[1], s.mood[1], *[s.mood[0]] * 7, s.mood[7], s.mood[7]]
    rows.append([stack(sh, s.draw(p, dx=(-7, -5)[i % 2] if 4 <= i <= 8 else (-10 if i in (2, 3) else 0), dy=hover(0), rot=-4 if i in (1, 2, 3) and not s.breath else 0)) for i, p in enumerate(pose)])
    return rows


def white(im, v):
    a = np.asarray(im).astype(np.float32)
    a[..., :3] += (np.array([255, 250, 225]) - a[..., :3]) * clamp(v)
    return Image.fromarray(a.astype(np.uint8))


def rays(y, v, rgb):
    if not 0 < v < 1:
        return None
    return layer(lambda d, k: [d.polygon([(160 * k, y * k), *[((160 + cos(j * pi / 6 + v + e) * (90 + 90 * v)) * k, (y + sin(j * pi / 6 + v + e) * (90 + 90 * v)) * k) for e in (-0.09, 0.09)]], fill=(*rgb, int(170 * (1 - v)))) for j in range(12)], 1)


def evolve(old, new, t):
    c, flash, pop, end = clamp(t / 0.3), clamp((t - 0.25) / 0.37), clamp((t - 0.52) / 0.26), clamp((t - 0.72) / 0.28)
    first = t < 0.52
    y = GROUND - BODY[(old if first else new).name] * 0.5
    lift = lambda s: 0 if s.name == "baby" else -9
    if first:
        body = white(old.draw(old.fly[0], dx=4 * wave(t, 9) * c, dy=lift(old), sy=1 - 0.05 * c + 0.12 * clamp((t - 0.36) / 0.16), sx=1 + 0.04 * c), (t - 0.22) / 0.18)
    else:
        z = 0.72 + 0.28 * ease(pop) + 0.05 * hump(pop)
        body = white(new.draw(new.mood[3] if end > 0 else new.fly[0], dy=lift(new) - 14 * hump(pop), sx=z, sy=z), 1 - (t - 0.56) / 0.18)
    stars = layer(lambda d, k: [star(d, k, 160 + cos(j * 0.7) * (50 + 100 * pop), y + sin(j * 0.7) * (50 + 85 * pop), 15 * hump(pop), (255, 226, 122, 255), j) for j in range(9)]) if 0 < pop < 1 else None
    return stack(glow(160, y, 90 + 80 * hump(flash), LIGHT[new.el], max(c * 0.7, hump(flash)) * (1 - end)), rays(y, clamp((t - 0.4) / 0.45), LIGHT[new.el]), shadow(66, 50), body, stars)


def hatch(eggs, new, t):
    """The first frames keep the cracking egg every colour shares, then the painted baby jumps out."""
    egg = eggs.crop((0, 0, 256, 256)).resize((SIZE, SIZE), Image.LANCZOS)
    a, pop, end = clamp(t / 0.42), clamp((t - 0.42) / 0.26), clamp((t - 0.68) / 0.32)
    zig = [(0, 232), (112, 226), (130, 210), (143, 232), (158, 208), (174, 232), (190, 210), (206, 228), (320, 226)]
    g = glow(160, 215, 70 + 100 * a, LIGHT[new.el], a if t < 0.42 else 1 - 0.8 * pop)
    if t < 0.42:
        r = egg.rotate(9 * wave(a, 4) * a, Image.BICUBIC, center=(160, 288))
        n = int(a * 8)
        inside = egg.getchannel("A").point(lambda v: 255 if v > 230 else 0)
        crack = layer(lambda d, k: d.line([(x * k, y * k) for x, y in zig[1 : 1 + n]], fill=(93, 58, 40, 255), width=4 * k, joint="curve")) if n > 1 else blank()
        crack.putalpha(Image.fromarray(np.minimum(np.asarray(crack.getchannel("A")), np.asarray(inside))))
        return stack(g, r, crack.rotate(9 * wave(a, 4) * a, Image.BICUBIC, center=(160, 288)))

    def half(top):
        m = Image.new("L", (SIZE, SIZE))
        ImageDraw.Draw(m).polygon([*zig, (320, 0), (0, 0)] if top else [*zig, (320, 280), (0, 280)], fill=255)
        h = egg.copy()
        h.putalpha(Image.fromarray(np.minimum(np.asarray(m), np.asarray(egg.getchannel("A")))))
        return h

    fade = lambda im, o: (im.putalpha(im.getchannel("A").point(lambda v: int(v * clamp(o)))), im)[1]
    z = 0.45 + 0.55 * ease(pop / 0.6)
    baby = new.draw(new.mood[3] if end > 0 else new.mood[0], dy=-34 * hump(pop), sx=z, sy=z + 0.05 * hump(end))
    cap = half(True).rotate(-130 * pop, Image.BICUBIC, center=(160, 180), translate=(96 * pop, -90 * hump(pop * 0.8) + 40 * pop))
    return stack(g, rays(215, pop, LIGHT[new.el]), shadow(62), baby, fade(half(False), 1 - (end - 0.3) / 0.6), fade(cap, 1 - end / 0.5))


def sheet(rows, path):
    im = Image.new("RGBA", (SIZE * len(rows[0]), SIZE * len(rows)))
    for y, r in enumerate(rows):
        for x, f in enumerate(r):
            im.paste(f, (x * SIZE, y * SIZE))
    im.save(path, quality=84, alpha_quality=88, method=4)
    print(path.name, im.size, path.stat().st_size // 1024, "KB")


def flame(el, path):
    """Eight flames on black, two across; brightness becomes the see-through part."""
    fx = np.asarray(load(SRC / f"{el}-breath-fx.jpeg")).astype(np.float32)
    h, w = fx.shape[0] // 4, fx.shape[1] // 2
    out = []
    for i in range(8):
        c = fx[i // 2 * h : i // 2 * h + h, i % 2 * w : i % 2 * w + w]
        top = c.max(2, keepdims=True)
        a = np.clip((top - 14) / (95 if el in ("earth", "wind", "light", "dark") else 200), 0, 1)  # leaves, feathers and ribbons are solid, fire is light
        rgb = np.clip(c * 1.08 / np.maximum(a, 0.3), 0, 255)
        out.append(Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8)))
    im = Image.new("RGBA", (w * 12, h))
    # In step with the breath row: nothing while it winds up and while it grins.
    for x, n in enumerate((None, None, 0, 2, 3, 4, 5, 4, 5, 6, 7, None)):
        if n is not None:
            im.paste(out[n], (x * w, 0))
    im.save(path, quality=84, alpha_quality=88, method=4)
    print(path.name, im.size, path.stat().st_size // 1024, "KB")


def one(job, el, out):
    """One sheet; each runs in its own process."""
    if job == "breath":
        return flame(el, out / f"{el}-breath.webp")
    if job != "evolve":
        tile = Image.open(HERE.parent / f"frontend/public/tiles/{el}.webp").convert("RGBA")
        return sheet(moves(Stage(el, job), tile), out / f"{el}-{job}.webp")
    baby, teen, adult = (Stage(el, n) for n in BODY)
    eggs = Image.open(HERE.parent / "frontend/public/sprites/egg.webp").convert("RGBA")
    T = [i / 15 for i in range(16)]
    sheet([[hatch(eggs, baby, t) for t in T], [evolve(baby, teen, t) for t in T], [evolve(teen, adult, t) for t in T]], out / f"{el}-evolve.webp")


if __name__ == "__main__":
    el, out = sys.argv[1], Path(sys.argv[2])
    with ProcessPoolExecutor(4) as pool:
        for r in [pool.submit(one, j, el, out) for j in sys.argv[3:] or [*BODY, "breath", "evolve"]]:
            r.result()
