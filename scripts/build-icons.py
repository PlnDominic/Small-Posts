"""The app icon and the link picture, drawn from scratch: a small white pipe goal and a ball on red
earth at evening. Run from the repo: python scripts/build-icons.py <street-render.png> <player-with-alpha.png>"""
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

def share(render, player):
    """A street scene from the game, one whole player on the ball, and the name in the home screen's lettering."""
    im = Image.open(render).convert('RGB')
    w = round(im.height * 1200 / 630)
    im = im.crop((40, 0, 40 + w, im.height)).resize((1200, 630), Image.LANCZOS)
    veil = Image.new('L', (1, 630), 0)
    for y in range(630):
        veil.putpixel((0, y), int(215 * max(0, (y - 340) / 290) ** 0.7))
    left = Image.new('L', (1200, 1), 0)
    for x in range(1200):
        left.putpixel((x, 0), int(255 * min(1, max(0, (900 - x) / 260))))
    from PIL import ImageChops, ImageFilter
    im.paste((22, 11, 5), (0, 0), ImageChops.multiply(veil.resize((1200, 630)), left.resize((1200, 630))))

    man = Image.open(player).convert('RGBA')
    man = man.crop(man.getbbox())
    tall = 590
    man = man.resize((round(man.width * tall / man.height), tall), Image.LANCZOS)
    x, y = 1010 - man.width // 2, 618 - tall
    shade = Image.new('L', (1200, 630), 0)
    ImageDraw.Draw(shade).ellipse([x + 10, 588, x + man.width + 30, 628], fill=150)
    ImageDraw.Draw(shade).ellipse([856, 596, 960, 624], fill=170)
    im.paste((40, 20, 8), (0, 0), shade.filter(ImageFilter.GaussianBlur(9)))
    im.paste(man, (x, y), man)
    ball = icon().crop([int(S * 0.393), int(S * 0.628), int(S * 0.607), int(S * 0.842)]).resize((96, 96), Image.LANCZOS)
    round_ = Image.new('L', (384, 384), 0)
    ImageDraw.Draw(round_).ellipse([2, 2, 381, 381], fill=255)
    shine = Image.new('L', (96, 96), 120)
    ImageDraw.Draw(shine).ellipse([-10, -14, 74, 66], fill=0)
    ball.paste((40, 20, 8), (0, 0), shine.filter(ImageFilter.GaussianBlur(14)))
    im.paste(ball, (858, 522), round_.resize((96, 96), Image.LANCZOS))

    d = ImageDraw.Draw(im)
    face = lambda style, n: ImageFont.truetype(f'/usr/share/fonts/truetype/roboto/unhinted/RobotoCondensed-{style}.ttf', n)
    big_ = face('BoldItalic', 128)
    d.text((52, 392), 'SMALL ', font=big_, fill=(246, 243, 234), stroke_width=2, stroke_fill=(246, 243, 234))
    d.text((52 + d.textlength('SMALL ', font=big_), 392), 'POLES', font=big_, fill=(245, 184, 28), stroke_width=2, stroke_fill=(245, 184, 28))
    d.text((56, 532), 'GHANA STREET FOOTBALL', font=face('BoldItalic', 42), fill=(246, 243, 234))
    d.text((56, 582), 'by Ecstasy Technologies', font=face('Regular', 28), fill=(232, 220, 204))
    return im

big = icon()
for name, size in (('icon-512.png', 512), ('icon-192.png', 192), ('apple-touch-icon.png', 180), ('favicon.png', 48)):
    big.resize((size, size), Image.LANCZOS).save('public/' + name, optimize=True)
share(sys.argv[1], sys.argv[2]).save('public/share.jpg', quality=86)
