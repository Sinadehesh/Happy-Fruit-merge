# The pictures the two games show, made small: every PNG in these folders gets a .webp beside it, three to six times
# smaller and the same to the eye, so a new player on a slow line sees the first gem in seconds and the app stays light.
# The PNG is the original: draw and cut there (the other tools read it), then run this again. The games name the .webp.
#   python3 tools/make_webp.py          only what is new or changed
#   python3 tools/make_webp.py all      everything again
#   python3 tools/make_webp.py check    changes nothing: says which .webp is missing or older than its picture
import hashlib, io, json, pathlib, sys
from multiprocessing import Pool
from PIL import Image, ImageChops
ROOT = pathlib.Path(__file__).resolve().parent.parent / 'assets'
FOLDERS = ['rocks', 'crystal', 'ocean', 'royal', 'cosmic', 'volcano', 'pixel', 'odd', 'cyber', 'neon', 'pets', 'atoms',
           'farm', 'barn', 'cars', 'cars_flat', 'cars_candy', 'sweets', 'fx', 'ui', 'mine']
SUMS = ROOT / 'webp.json'   # the sum of the PNG each .webp was made from (git does not keep the times of files)

def sum_of(png):
    return hashlib.sha1(png.read_bytes()).hexdigest()[:12]

def pictures():
    return [p for f in FOLDERS for p in sorted((ROOT / f).glob('*.png')) if 'sheet' not in p.name]

def make(png):
    im = Image.open(png).convert('RGBA')
    out = io.BytesIO()
    im.save(out, 'WEBP', quality=92, alpha_quality=100, use_sharp_yuv=True, method=6)
    back = Image.open(io.BytesIO(out.getvalue())).convert('RGBA')
    assert back.size == im.size and not ImageChops.difference(back.getchannel('A'), im.getchannel('A')).getbbox(), f'{png}: its edge has changed'
    png.with_suffix('.webp').write_bytes(out.getvalue())
    return png

if __name__ == '__main__':
    what = sys.argv[1] if len(sys.argv) > 1 else ''
    known = json.loads(SUMS.read_text()) if SUMS.exists() else {}
    name = lambda p: str(p.relative_to(ROOT))
    todo = [p for p in pictures() if what == 'all' or not p.with_suffix('.webp').exists() or known.get(name(p)) != sum_of(p)]
    if what == 'check':
        print('\n'.join(f'{name(p)}: run tools/make_webp.py' for p in todo) or 'every .webp is up to date')
        sys.exit(1 if todo else 0)
    with Pool() as pool:
        for p in pool.imap_unordered(make, todo):
            known[name(p)] = sum_of(p)
    now = {name(p): known[name(p)] for p in pictures()}
    SUMS.write_text(json.dumps(now, indent=0, sort_keys=True) + '\n')
    size = lambda end: sum(p.with_suffix(end).stat().st_size for p in pictures()) / 1e6
    print(f'{len(todo)} made; all {len(now)}: {size(".png"):.1f} MB as PNG, {size(".webp"):.1f} MB as WebP')
