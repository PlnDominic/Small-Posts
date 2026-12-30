"""The app icon and the link picture, drawn from scratch: a small white pipe goal and a ball on red
earth at evening. Run from the repo: python scripts/build-icons.py <game-render.png>"""
import math, sys
from PIL import Image, ImageDraw, ImageFont

S = 2048  # drawn large, then scaled down for clean edges

def icon():
    im = Image.new('RGB', (S, S))
    d = ImageDraw.Draw(im)
    horizon = int(S * 0.56)
    for y in range(S):
        if y < horizon:
            t = y / horizon
            c = (int(246 - 6 * t), int(150 + 60 * t), int(52 + 48 * t))
        else:
            t = (y - horizon) / (S - horizon)
            c = (int(186 - 62 * t), int(82 - 36 * t), int(42 - 18 * t))
        d.line([(0, y), (S, y)], fill=c)
    d.ellipse([S * 0.62, S * 0.14, S * 0.82, S * 0.34], fill=(255, 232, 168))
    P = lambda x, y: (x * S, y * S)
    white = (255, 252, 244)
    # the net, behind the posts
    for i in range(1, 9):
        x = 0.18 + 0.64 * i / 9
        d.line([P(x, 0.34), P(0.24 + 0.52 * i / 9, 0.60)], fill=(250, 236, 214), width=9)
    for i in range(1, 5):
        t = i / 5
        d.line([P(0.18 + 0.06 * t, 0.34 + 0.26 * t), P(0.82 - 0.06 * t, 0.34 + 0.26 * t)], fill=(250, 236, 214), width=9)
    def pipe(a, b, w):
        d.line([P(*a), P(*b)], fill=(120, 52, 30), width=w + 22)
        d.line([P(*a), P(*b)], fill=white, width=w)
        for p in (a, b):
            x, y = P(*p)
            d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=white)
    pipe((0.24, 0.60), (0.76, 0.60), 30)
    pipe((0.18, 0.34), (0.24, 0.60), 30)
    pipe((0.82, 0.34), (0.76, 0.60), 30)
    pipe((0.18, 0.34), (0.18, 0.68), 62)
    pipe((0.82, 0.34), (0.82, 0.68), 62)
    pipe((0.18, 0.34), (0.82, 0.34), 62)
    # the ball, in front
    cx, cy, r = S * 0.5, S * 0.735, S * 0.105
    d.ellipse([cx - r * 1.15, cy + r * 0.72, cx + r * 1.15, cy + r * 1.18], fill=(96, 38, 22))
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=white, outline=(28, 20, 16), width=16)
    def pentagon(x, y, k, turn):
        d.polygon([(x + k * math.cos(turn + i * 2 * math.pi / 5), y + k * math.sin(turn + i * 2 * math.pi / 5)) for i in range(5)], fill=(28, 20, 16))
    pentagon(cx, cy, r * 0.34, -math.pi / 2)
    for i in range(5):
        a = -math.pi / 2 + i * 2 * math.pi / 5
        pentagon(cx + r * 0.76 * math.cos(a), cy + r * 0.76 * math.sin(a), r * 0.17, a)
        d.line([(cx + r * 0.34 * math.cos(a), cy + r * 0.34 * math.sin(a)), (cx + r * 0.62 * math.cos(a), cy + r * 0.62 * math.sin(a))], fill=(28, 20, 16), width=12)
    return im

def share(render):
    im = Image.open(render).convert('RGB')
    w = round(im.height * 1200 / 630)
    left = (im.width - w) // 2
    im = im.crop((left, 0, left + w, im.height)).resize((1200, 630), Image.LANCZOS)
    veil = Image.new('L', (1, 630), 0)
    for y in range(630):
        veil.putpixel((0, y), int(225 * max(0, 1 - y / 300) ** 0.8))
    im.paste((24, 12, 6), (0, 0), veil.resize((1200, 630)))
    d = ImageDraw.Draw(im)
    bold = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
    d.text((48, 28), 'SMALL POLES', font=bold(92), fill=(255, 250, 240))
    d.text((52, 136), 'Ghana street football', font=bold(34), fill=(255, 196, 66))
    d.text((52, 180), 'by Ecstasy Technologies', font=bold(28), fill=(255, 240, 222))
    badge = icon().resize((132, 132), Image.LANCZOS)
    mask = Image.new('L', (132, 132), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, 131, 131], 30, fill=255)
    im.paste(badge, (1020, 40), mask)
    return im

big = icon()
for name, size in (('icon-512.png', 512), ('icon-192.png', 192), ('apple-touch-icon.png', 180), ('favicon.png', 48)):
    big.resize((size, size), Image.LANCZOS).save('public/' + name, optimize=True)
share(sys.argv[1]).save('public/share.jpg', quality=86)
