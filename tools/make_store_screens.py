# The Google Play phone screenshots for Gem Jar (1080 x 1920): a headline, a real screen of the game in the world of
# its set, and real gems around it. The screens are taken by tools/store_capture.js, from games that were really played.
#   node tools/store_capture.js android/store/captures
#   python3 tools/make_store_screens.py tools/ads/TitanOne-Regular.ttf     ->  android/store/screenshots/gemjar-screenshot-1..8.png
# The captions keep to what the game really has (12 sets with a world each, 144 gems, 20 stages) and avoid words that
# Google Play doesn't allow on store graphics ("free", "#1", "best", "download now").
import sys, pathlib
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
CAP, OUT, A = ROOT / 'android/store/captures', ROOT / 'android/store/screenshots', ROOT / 'assets'
FONT = sys.argv[1]
W, H = 1080, 1920
DARK = (24, 8, 58)

def g(set_, n):
    return next((A / set_).glob(f'{n:02d}_*.png')).relative_to(A).as_posix()

def layer(): return Image.new('RGBA', (W, H), (0, 0, 0, 0))

def background(world):
    """the set's world, a little out of focus, darker at the top for the headline and with a glow behind the phone"""
    bg = Image.open(CAP / f'bg_{world}.jpg').convert('RGB').resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(5))
    bg = ImageEnhance.Brightness(ImageEnhance.Color(bg).enhance(1.2)).enhance(1.12)
    glow = Image.new('L', (W // 4, H // 4), 0); ImageDraw.Draw(glow).ellipse((-20, 60, W // 4 + 20, 440), fill=120)
    bg = ImageChops.screen(bg, Image.merge('RGB', [glow.filter(ImageFilter.GaussianBlur(45)).resize((W, H)).point(lambda v, k=k: round(v * k)) for k in (0.42, 0.34, 0.6)]))
    dark = Image.new('L', (1, H)); dark.putdata([round(190 * max(0, 1 - y / 620) ** 1.1 + 110 * max(0, (y - 1500) / 420)) for y in range(H)])
    return Image.composite(Image.new('RGB', (W, H), DARK), bg, dark.resize((W, H))).convert('RGBA')

def headline(img, line1, line2):
    for text, y, fill in ((line1, 52, (255, 255, 255)), (line2, 196, (255, 214, 92))):
        d = ImageDraw.Draw(img); size = 138; f = ImageFont.truetype(FONT, size)
        while d.textlength(text, font=f) > W - 80: size -= 2; f = ImageFont.truetype(FONT, size)
        at = (W / 2, y + 74)
        sh = layer(); ImageDraw.Draw(sh).text((at[0], at[1] + 11), text, font=f, fill=(*DARK, 190), stroke_width=12, stroke_fill=(*DARK, 190), anchor='mm')
        img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(7)))
        d.text(at, text, font=f, fill=fill, stroke_width=11, stroke_fill=(58, 24, 120), anchor='mm')

def phone(name, width, height=None, frame=12):
    """a screen with round corners in a white frame"""
    s = Image.open(CAP / f'{name}.jpg').convert('RGB'); h = round(s.height * width / s.width)
    s = s.resize((width, h), Image.LANCZOS)
    if height and height < h: s = s.crop((0, 0, width, height)); h = height
    r = round(width * 0.066); k = 3
    out = Image.new('RGBA', (width + 2 * frame, h + 2 * frame), (255, 255, 255, 0))
    def rounded(w, h, r): m = Image.new('L', (w * k, h * k), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, w * k - 1, h * k - 1), r * k, fill=255); return m.resize((w, h), Image.LANCZOS)
    out.paste((255, 255, 255, 255), (0, 0), rounded(*out.size, r + frame)); out.paste(s, (frame, frame), rounded(width, h, r))
    return out

def put(img, pic, cx, top, angle=0, blur=22, dark=175):
    if angle: h = pic.height; pic = pic.rotate(angle, resample=Image.BICUBIC, expand=True); top -= (pic.height - h) // 2
    x = round(cx - pic.width / 2); sh = layer()
    sh.paste((*DARK, dark), (x, top + 24), pic.getchannel('A').point(lambda v: v * dark // 255))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(blur)))
    over = layer(); over.paste(pic, (x, top)); img.alpha_composite(over)

def float_gem(img, path, cx, cy, size, angle=0):
    gm = Image.open(A / path).convert('RGBA'); k = size / max(gm.size)
    put(img, gm.resize((round(gm.width * k), round(gm.height * k)), Image.LANCZOS), cx, round(cy - gm.height * k / 2), angle, blur=12, dark=150)

def sticker(img, text, cx=W // 2, cy=1826):
    f = ImageFont.truetype(FONT, 58); w = ImageDraw.Draw(img).textlength(text, font=f)
    box = (cx - w / 2 - 40, cy - 54, cx + w / 2 + 40, cy + 54)
    sh = layer(); ImageDraw.Draw(sh).rounded_rectangle(box, 54, fill=(*DARK, 170)); img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(10)), (0, 14))
    d = ImageDraw.Draw(img); d.rounded_rectangle(box, 54, fill=(255, 92, 140), outline=(255, 255, 255), width=7)
    d.text((cx, cy), text, font=f, fill=(255, 255, 255), stroke_width=4, stroke_fill=(150, 30, 80), anchor='mm')

TOP = 366
def one(name): return lambda img: put(img, phone(name, 700, 1484), W / 2, TOP)
def two(back, front):
    def draw(img): put(img, phone(back, 560), 330, 404, 5); put(img, phone(front, 610), 720, 452, -4)
    return draw
def worlds(img):   # all twelve, three rows of four
    names = ['rocks', 'ocean', 'volcano', 'pets', 'crystal', 'cosmic', 'odd', 'neon', 'royal', 'pixel', 'cyber', 'atoms']
    for i, n in enumerate(names): put(img, phone(f'play_{n}', 236, 478, frame=6), 142 + 265.5 * (i % 4), TOP - 4 + 510 * (i // 4), blur=10)
def panel(img, name, w, top):
    b = Image.open(CAP / f'{name}.png').convert('RGBA'); b.putalpha(b.getchannel('A').filter(ImageFilter.MinFilter(5)).point(lambda v: min(255, round(v * 1.2))))   # (without the thin pink line around it, and nothing seen through its paper)
    put(img, b.resize((w, round(b.height * w / b.width)), Image.LANCZOS), W / 2, top)
def book(img): panel(img, 'book', 960, 420)
def gift(img): put(img, phone('menu', 640), W / 2, TOP); panel(img, 'gift', 850, 912)

SHOTS = [
    ('Can you make', 'the Diamond?', 'rocks', one('play_rocks'), [(g('rocks', 12), 150, 1640, 300, -12), (g('rocks', 11), 960, 1690, 200, 12), (g('rocks', 10), 985, 640, 160, 14), (g('rocks', 9), 90, 800, 150, -8)], None),
    ('Big combo?', 'FEVER TIME!', 'royal', one('fever'), [(g('royal', 10), 130, 1660, 240, -10), (g('royal', 9), 965, 1650, 230, 14), (g('royal', 8), 985, 640, 160, 12), (g('royal', 5), 92, 760, 150, -12)], 'Double points'),
    ('12 worlds,', 'new rules', 'cosmic', worlds, [], None),
    ('Cute pets', 'made of gems', 'pets', one('play_pets'), [(g('pets', 10), 140, 1640, 270, -8), (g('pets', 11), 955, 1650, 250, 8), (g('pets', 9), 978, 640, 180, 10), (g('pets', 3), 98, 760, 160, -10)], None),
    ('Drop it', 'on the beat', 'neon', one('play_neon'), [(g('neon', 7), 130, 1650, 240, -10), (g('neon', 12), 960, 1650, 230, 10), (g('neon', 2), 980, 640, 160, 12), (g('neon', 6), 96, 760, 150, -10)], None),
    ('Dig into the', 'Gem Mine', 'mine', two('map', 'mine'), [('mine/icon_pickaxe.png', 140, 1700, 260, -8), ('mine/crate.png', 985, 1770, 180, 10)], '20 stages'),
    ('Collect all', '144 gems', 'crystal', book, [(g('cosmic', 10), 135, 1745, 200, -8), (g('ocean', 9), 340, 1790, 170, 0), (g('volcano', 9), 540, 1755, 200, 6), (g('pixel', 8), 740, 1790, 170, 0), (g('neon', 7), 945, 1745, 200, 10)], None),
    ('New rewards', 'every day', 'rocks', gift, [(g('ocean', 7), 965, 640, 190, 12), (g('volcano', 6), 112, 740, 180, -10)], None),
]

def make(i):
    l1, l2, world, draw, floats, badge = SHOTS[i]
    img = background(world)
    headline(img, l1, l2)
    draw(img)
    for path, cx, cy, size, ang in floats: float_gem(img, path, cx, cy, size, ang)
    if badge: sticker(img, badge)
    img.convert('RGB').save(OUT / f'gemjar-screenshot-{i + 1}.png', optimize=True)
    return f'wrote gemjar-screenshot-{i + 1}.png'

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(4) as ex:
        for line in ex.map(make, range(len(SHOTS))): print(line)
