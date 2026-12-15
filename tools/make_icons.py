"""Makes the app icons and iPhone splash screens from the muscle renders.
Run: python3 tools/make_icons.py"""
import json, numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

L = json.load(open('src/data/bodyLayout.json'))
BG = (15, 15, 18)

def figure(view, groups, size='lg', glow=True):
    b = Image.open(f'public/body/{size}/{view}.webp').convert('RGBA')
    W, H = b.size
    # match the in-app look (CSS brightness .62 on the base)
    arr = np.asarray(b).astype(np.float32); arr[..., :3] *= 0.62 * 1.25
    b = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    top = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for g in groups:
        x, y, w, h = L['layers'][view][g]
        im = Image.open(f'public/body/{size}/{view}-{g}.webp').convert('RGBA')
        top.alpha_composite(im, (round(x * W), round(y * H)))
    if glow:
        a = top.split()[3].filter(ImageFilter.GaussianBlur(10))
        halo = Image.new('RGBA', (W, H), (255, 90, 54, 0)); halo.putalpha(a.point(lambda v: int(v * 0.55)))
        b.alpha_composite(halo)
    b.alpha_composite(top)
    return b

def backdrop(w, h, cy=0.42, strength=1.0):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((xx - w / 2) / w) ** 2 + ((yy - h * cy) / h) ** 2 * 1.3)
    glow = np.clip(1 - d / 0.62, 0, 1) ** 1.8 * strength
    base = np.array([16, 15, 18], np.float32)
    warm = np.array([84, 34, 22], np.float32)
    img = base + (warm - base) * glow[..., None]
    return Image.fromarray(img.astype(np.uint8)).convert('RGBA')

fig = figure('front', ['chest', 'abs', 'obliques', 'frontDelts', 'sideDelts', 'biceps'])
W, H = fig.size
alpha = np.asarray(fig.split()[3])

def icon(size, pad_frac):
    # Chest, shoulders and abs, running off the bottom edge; the neck fades into the dark.
    top, bot = int(0.095 * H), int(0.62 * H)
    crop = fig.crop((0, top, W, bot))
    cw, ch = crop.size
    fade = np.ones(ch, np.float32); n = int(0.035 * H)
    fade[:n] = np.linspace(0, 1, n) ** 1.5
    a = (np.asarray(crop.split()[3]).astype(np.float32) * fade[:, None]).astype(np.uint8)
    crop.putalpha(Image.fromarray(a))
    canvas = backdrop(size, size, cy=0.5, strength=1.0)
    s = size * (1 - 2 * pad_frac) * 1.02 / cw
    c = crop.resize((round(cw * s), round(ch * s)), Image.LANCZOS)
    canvas.alpha_composite(c, ((size - c.width) // 2, round(size * (0.10 + pad_frac * 0.9))))
    return canvas.convert('RGB')

icon(1024, 0.02).save('/tmp/icon-1024.png')
for name, sz, pad in [('icon-512.png', 512, 0.02), ('icon-192.png', 192, 0.02), ('apple-touch-icon.png', 180, 0.02), ('icon-maskable-512.png', 512, 0.14)]:
    icon(sz * 2, pad).resize((sz, sz), Image.LANCZOS).save(f'public/icons/{name}', optimize=True)

# Splash screens: the figure pair with the app name.
DEVICES = [  # css w, h, ratio
    (440, 956, 3), (402, 874, 3), (393, 852, 3), (430, 932, 3), (390, 844, 3), (428, 926, 3),
    (375, 812, 3), (414, 896, 2), (414, 896, 3), (375, 667, 2), (320, 568, 2), (360, 780, 3),
]
back = figure('back', ['lats', 'upperBack', 'traps', 'rearDelts', 'triceps'])
fonts = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf']
import os
font_path = next((f for f in ['/usr/share/fonts/truetype/inter/Inter-Bold.ttf', '/usr/share/fonts/opentype/inter/Inter-Bold.otf'] + fonts if os.path.exists(f)), None)
links = []
for w, h, r in DEVICES:
    pw, ph = w * r, h * r
    c = backdrop(pw, ph, cy=0.42, strength=0.85)
    fh = int(ph * 0.5); s = fh / H
    a = fig.resize((round(W * s), fh), Image.LANCZOS); b = back.resize((round(W * s), fh), Image.LANCZOS)
    gap = int(pw * 0.02)
    x0 = (pw - a.width * 2 - gap) // 2; y0 = int(ph * 0.17)
    c.alpha_composite(a, (x0, y0)); c.alpha_composite(b, (x0 + a.width + gap, y0))
    d = ImageDraw.Draw(c)
    f = ImageFont.truetype(font_path, int(30 * r))
    t = 'IRON LOG'
    tw = d.textlength(t, font=f)
    # letter spaced title
    sp = int(6 * r); total = sum(d.textlength(ch, font=f) for ch in t) + sp * (len(t) - 1)
    x = (pw - total) / 2; y = y0 + fh + int(ph * 0.05)
    for ch in t:
        d.text((x, y), ch, font=f, fill=(255, 255, 255)); x += d.textlength(ch, font=f) + sp
    name = f'splash-{pw}x{ph}.png'
    c.convert('RGB').save(f'public/splash/{name}', optimize=True)
    links.append(f'<link rel="apple-touch-startup-image" media="(device-width: {w}px) and (device-height: {h}px) and (-webkit-device-pixel-ratio: {r}) and (orientation: portrait)" href="/iron-log-web/splash/{name}" />')
html = open('index.html').read()
import re
html = re.sub(r'  <!--SPLASH-->.*?<!--/SPLASH-->\n|  <!--SPLASH-->\n', '  <!--SPLASH-->\n  ' + '\n  '.join(links) + '\n  <!--/SPLASH-->\n', html, flags=re.S)
open('index.html', 'w').write(html)
print('font', font_path, 'splashes', len(links))
