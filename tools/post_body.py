"""Turn the Blender renders into web assets for the muscle figure.
base:  the whole figure, darkened, as WebP at two sizes.
layer: one muscle group, shaded in the accent colour, cropped to its own box.
Writes public/body/... and src/data/bodyLayout.json."""
import json, os, sys
import numpy as np
from PIL import Image, ImageFilter

SRC, PUB, LAYOUT = sys.argv[1], sys.argv[2], sys.argv[3]
GROUPS = ["chest", "frontDelts", "sideDelts", "rearDelts", "biceps", "triceps", "forearms", "abs", "obliques",
          "serratus", "traps", "lats", "upperBack", "lowerBack", "glutes", "abductors", "hipFlexors", "quads",
          "hamstrings", "adductors", "calves", "shins", "neck"]
VIEWS = ["front", "back"]
SIZES = {"md": 480, "lg": 900}
SUBTRACT = {"obliques": "abs", "lats": "lowerBack"}
DARK = np.array([0.40, 0.06, 0.025]); LIGHT = np.array([1.0, 0.58, 0.42])
# Rows (as a share of height) a group may not reach: tendons into hands and feet, the skull end of the traps.
CLIP = {"lowerBack": (0.33, 1), "forearms": (0, 0.488), "shins": (0, 0.935), "calves": (0, 0.94), "traps": (0.13, 1)}
def smooth(m, r=5):
    im = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))
    return (np.asarray(im).astype(np.float32) / 255 > 0.5).astype(np.float32)

def load(n): return np.asarray(Image.open(os.path.join(SRC, n)).convert("RGBA")).astype(np.float32) / 255.0
bases = {v: load(f"{v}_base.png") for v in VIEWS}
au = np.maximum(bases["front"][..., 3], bases["back"][..., 3])
ys, xs = np.where(au > 0.01); pad = 16
y0, y1 = max(0, ys.min() - pad), min(au.shape[0], ys.max() + pad + 1)
cx = (xs.min() + xs.max()) / 2; half = max(cx - xs.min(), xs.max() - cx) + pad
x0, x1 = int(max(0, cx - half)), int(min(au.shape[1], cx + half + 1))
H, W = y1 - y0, x1 - x0
aspect = W / H
print("crop", x0, y0, x1, y1, "aspect", round(aspect, 5))

def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), "RGBA")
layout = {"aspect": aspect, "layers": {v: {} for v in VIEWS}, "coverage": {}}
for size, w in SIZES.items():
    os.makedirs(os.path.join(PUB, size), exist_ok=True)
for v in VIEWS:
    b = bases[v][y0:y1, x0:x1]
    lum = b[..., :3].mean(-1)
    tt = np.clip((lum - 0.45) / 0.47, 0, 1) ** 1.35
    dark = b.copy(); dark[..., :3] = ((0.13 + 0.42 * tt)[..., None]) * np.array([0.95, 0.97, 1.04])  # cool dark grey
    for size, w in SIZES.items():
        h = round(w / aspect)
        img(dark).resize((w, h), Image.LANCZOS).save(os.path.join(PUB, size, f"{v}.webp"), quality=86, method=6)
    for g in GROUPS:
        m = load(f"{v}_mask_{g}.png")[..., 3][y0:y1, x0:x1].copy()
        def clip(mm, gg):
            if gg in CLIP:
                a, z = CLIP[gg]; mm[: int(a * H)] = 0; mm[int(z * H):] = 0
            return mm
        m = clip(m, g)
        if g in SUBTRACT:
            sub = clip(load(f"{v}_mask_{SUBTRACT[g]}.png")[..., 3][y0:y1, x0:x1].copy(), SUBTRACT[g])
            m = np.clip(m - smooth(sub, 6), 0, 1)
        m = np.where(m > 0.02, m, 0)
        cnt = int((m > 0.5).sum())
        layout["coverage"].setdefault(g, [0, 0])[VIEWS.index(v)] = cnt
        if cnt < 40: continue
        t = (np.clip((lum - 0.45) / 0.47, 0, 1) ** 1.5)[..., None]
        col = DARK * (1 - t) + LIGHT * t
        rgba = np.concatenate([col, (m * b[..., 3])[..., None]], -1)
        yy, xx = np.where(m > 0.02)
        by0, by1, bx0, bx1 = yy.min(), yy.max() + 1, xx.min(), xx.max() + 1
        crop = rgba[by0:by1, bx0:bx1]
        layout["layers"][v][g] = [bx0 / W, by0 / H, (bx1 - bx0) / W, (by1 - by0) / H]
        for size, w in SIZES.items():
            s = w / W
            cw, ch = max(1, round((bx1 - bx0) * s)), max(1, round((by1 - by0) * s))
            img(crop).resize((cw, ch), Image.LANCZOS).save(os.path.join(PUB, size, f"{v}-{g}.webp"), quality=88, method=6)
json.dump(layout, open(LAYOUT, "w"), indent=1)
print("ok", {v: len(layout["layers"][v]) for v in VIEWS})
