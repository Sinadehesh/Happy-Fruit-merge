# The Google Play promo video (landscape 1920 x 1080, for YouTube): a title, the liveliest 3 s of every set's capture
# (from run_all.py) in a phone-shaped window with the set's name and what is special about it, and an end card.
# Game sounds only (no music, no voice).   python3 promo.py
import os, sys, glob, json, subprocess, wave
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
D = os.environ.get('ADS_WORK') or os.path.join(HERE, 'work')
FONT = os.path.join(HERE, 'TitanOne-Regular.ttf')   # Titan One, SIL Open Font License (TitanOne-OFL.txt)
SETS = [('rocks', 'Rocks & Gems', 'Merge two alike gems into a bigger one'),
        ('crystal', 'Crystal Cave', 'Every merge goes off with a blast'),
        ('ocean', 'Ocean Jewels', 'Small gems float, big ones sink'),
        ('royal', 'Royal Treasury', 'Jewels drop in pairs'),
        ('cosmic', 'Cosmic Gems', 'Zero gravity: gems float up'),
        ('volcano', 'Volcano Gems', 'Keep your gems away from the lava'),
        ('pixel', 'Pixel Treasure', 'Gems glitch and pop up somewhere else'),
        ('odd', 'Odd Shapes', 'Everything bounces'),
        ('cyber', 'Cyber Circuit', 'Sparks run down the wires and merge'),
        ('neon', 'Neon Nights', 'Drop on the beat for double points'),
        ('pets', 'Gem Pets', 'Pets hop over to your finger'),
        ('atoms', 'Spiral Atoms', 'Gems swirl round the biggest one')]
SEG, XF, INTRO, END = 3.0, 0.3, 2.5, 3.5
W, H = 1920, 1080
GW, GH = 562, 1000                       # the game window (1080 x 1920 capture, scaled)
out = sys.argv[1] if len(sys.argv) > 1 else f'{D}/promo_play_store.mp4'
work = f'{D}/promo'; os.makedirs(work, exist_ok=True)
font = lambda s: ImageFont.truetype(FONT, s)

def liveliest(cap):
    w = wave.open(f'{cap}/sfx.wav'); sr = w.getframerate()
    a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).reshape(-1, 2).astype(np.float32) / 32768
    e = (a ** 2).mean(axis=1); n = int(SEG * sr); c = np.concatenate([[0], np.cumsum(e)])
    best, bt = -1, 0.5
    for t in np.arange(0.5, len(a) / sr - SEG - 0.3, 0.1):
        i = int(t * sr); v = c[i + n] - c[i]
        if v > best: best, bt = v, t
    try:
        erupt = json.load(open(f'{cap}/events.json')).get('erupt') or []
        if erupt: bt = max(0.5, min(len(a) / sr - SEG - 0.3, erupt[0] - 0.9))
    except (OSError, ValueError): pass
    return round(float(bt), 2)

def gradient(top, bot):
    im = Image.new('RGB', (W, H)); d = ImageDraw.Draw(im)
    for y in range(H):
        k = y / (H - 1); d.line([(0, y), (W, y)], fill=tuple(int(top[i] + (bot[i] - top[i]) * k) for i in range(3)))
    return im

def centered(d, cx, y, s, size, fill=(255, 255, 255), stroke=(60, 30, 120), sw=6):
    f = font(size); d.text((cx - d.textlength(s, font=f) / 2, y), s, font=f, fill=fill, stroke_width=sw, stroke_fill=stroke)

def wrap(d, s, size, width):
    words, lines, cur = s.split(), [], ''
    for w_ in words:
        t = (cur + ' ' + w_).strip()
        if d.textlength(t, font=font(size)) > width and cur: lines.append(cur); cur = w_
        else: cur = t
    return lines + [cur]

segs = [(sid, name, tag, liveliest(f'{D}/cap_{sid}')) for sid, name, tag in SETS if os.path.exists(f'{D}/cap_{sid}/sfx.wav')]
print('segments', [(s[0], s[3]) for s in segs])
logo = Image.open(f'{REPO}/assets/fx/logo_gemjar.png').convert('RGBA')
first = Image.open(sorted(glob.glob(f'{D}/cap_{segs[0][0]}/f*.jpg'))[0]).convert('RGB')
TOP, BOT = first.getpixel((540, 8)), first.getpixel((540, 1912))

# the window's rounded corners, and its frame and shadow (drawn under it)
mask = Image.new('L', (GW, GH), 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, GW - 1, GH - 1], radius=44, fill=255); mask.save(f'{work}/mask.png')
# each set: the text side and the window's frame, on a transparent layer
for i, (sid, name, tag, _) in enumerate(segs):
    left = i % 2 == 0                                  # the window on the left, then the right, by turns
    gx = 300 if left else W - 300 - GW; gy = (H - GH) // 2
    lay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    sh = Image.new('RGBA', (W, H), (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle([gx - 6, gy + 10, gx + GW + 6, gy + GH + 22], radius=52, fill=(20, 5, 50, 150))
    lay = Image.alpha_composite(lay, sh.filter(ImageFilter.GaussianBlur(18)))
    d = ImageDraw.Draw(lay)
    d.rounded_rectangle([gx - 9, gy - 9, gx + GW + 8, gy + GH + 8], radius=52, fill=(255, 255, 255, 235))
    cx = (gx + GW + W) // 2 if left else gx // 2
    # its last gem, its name, what it does
    g = Image.open(sorted(glob.glob(f'{REPO}/assets/{sid}/[01]*.png'))[11]).convert('RGBA').resize((230, 230), Image.LANCZOS)
    lay.paste(g, (cx - 115, 170), g); d = ImageDraw.Draw(lay)
    centered(d, cx, 430, name.upper(), 92, fill=(255, 228, 120), sw=8)
    for k, line in enumerate(wrap(d, tag, 58, 760)): centered(d, cx, 570 + k * 74, line, 58)
    centered(d, cx, 860, f'{i + 1} / {len(segs)}', 40, fill=(235, 225, 255), sw=4)
    lay.save(f'{work}/layer_{sid}.png')
    segs[i] = (sid, name, tag, segs[i][3], gx, gy)

# title and end cards
def card(path, lines, gems):
    im = gradient(TOP, BOT)
    glow = Image.new('L', (W, H), 0); ImageDraw.Draw(glow).ellipse([360, 160, W - 360, H - 60], fill=110)
    im.paste(Image.new('RGB', (W, H), (255, 236, 255)), (0, 0), glow.filter(ImageFilter.GaussianBlur(140)))
    lw = 900; lg = logo.resize((lw, int(logo.height * lw / logo.width)), Image.LANCZOS); im.paste(lg, ((W - lw) // 2, 60), lg)
    d = ImageDraw.Draw(im)
    y = 60 + lg.height + 30
    for s, size, fill in lines: centered(d, W // 2, y, s, size, fill=fill); y += size + 28
    if gems:
        n = len(segs); sz = 120; gap = 138; x0 = W // 2 - (n - 1) * gap / 2
        for k, s in enumerate(segs):
            g = Image.open(sorted(glob.glob(f'{REPO}/assets/{s[0]}/[01]*.png'))[11]).convert('RGBA').resize((sz, sz), Image.LANCZOS)
            im.paste(g, (int(x0 + k * gap - sz / 2), y + 10), g)
    im.save(path)
card(f'{work}/intro.png', [('Drop. Merge. Grow!', 84, (255, 255, 255)), (f'{len(segs)} gem jars, each with its own twist', 52, (255, 228, 120))], True)
card(f'{work}/end.png', [('PLAY FREE ON GOOGLE PLAY', 80, (255, 228, 120)), ('Free to play. Relax at your own pace.', 50, (255, 255, 255))], True)

# ---------- the video ----------
inputs, fc, k = [], [], 0
inputs += ['-loop', '1', '-t', str(INTRO), '-i', f'{work}/intro.png']; fc.append(f'[0:v]fps=30,format=yuv420p,trim=duration={INTRO}[s0]'); k = 1
inputs += ['-loop', '1', '-i', f'{work}/mask.png']; mi = k; k += 1
fc.append(f'[{mi}:v]format=gray,scale={GW}:{GH},split={len(segs)}' + ''.join(f'[m{j}]' for j in range(len(segs))))
for j, (sid, name, tag, t, gx, gy) in enumerate(segs):
    f0 = int(t * 30) + 1
    inputs += ['-framerate', '30', '-start_number', str(f0), '-i', f'{D}/cap_{sid}/f%05d.jpg', '-loop', '1', '-i', f'{work}/layer_{sid}.png']
    gi, li = k, k + 1; k += 2
    fc.append(f'[{gi}:v]trim=duration={SEG},setpts=PTS-STARTPTS,split[a{j}][b{j}];'
              f'[a{j}]scale={W}:-2,crop={W}:{H},boxblur=28:2,eq=brightness=-0.08:saturation=1.15[bg{j}];'
              f'[b{j}]scale={GW}:{GH},format=rgba[g{j}];[m{j}]trim=duration={SEG}[mm{j}];[g{j}][mm{j}]alphamerge[gr{j}];'
              f'[{li}:v]trim=duration={SEG},format=rgba[l{j}];'
              f'[bg{j}][l{j}]overlay=0:0[bl{j}];[bl{j}][gr{j}]overlay={gx}:{gy},format=yuv420p,fps=30,setsar=1[s{j + 1}]')
inputs += ['-loop', '1', '-t', str(END), '-i', f'{work}/end.png']; ei = k; k += 1
fc.append(f'[{ei}:v]fps=30,format=yuv420p,trim=duration={END}[end]')
prev, off = 's0', INTRO - XF
for j in range(1, len(segs) + 1):
    fc.append(f'[{prev}][s{j}]xfade=transition=slideleft:duration={XF}:offset={off:.3f}[x{j}]'); prev = f'x{j}'; off += SEG - XF
fc.append(f'[{prev}][end]xfade=transition=fade:duration=0.5:offset={off:.3f}[v]')
total = off + END
# sound: each set's game sounds where its picture is (a little overlap, like the picture), nothing under the cards but a soft tail
sr = 44100; mix = np.zeros(int((total + 1) * sr), dtype=np.float32); pos = INTRO - XF
for sid, name, tag, t, gx, gy in segs:
    w = wave.open(f'{D}/cap_{sid}/sfx.wav'); a = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).reshape(-1, 2).astype(np.float32).mean(axis=1) / 32768
    seg = a[int(t * sr): int((t + SEG) * sr)].copy(); r = int(0.08 * sr); seg[:r] *= np.linspace(0, 1, r); seg[-r:] *= np.linspace(1, 0, r)
    i = int(pos * sr); mix[i:i + len(seg)] += seg[:len(mix) - i]; pos += SEG - XF
mix = np.clip(mix, -1, 1)
ww = wave.open(f'{work}/sfx.wav', 'wb'); ww.setnchannels(1); ww.setsampwidth(2); ww.setframerate(sr); ww.writeframes((mix * 32767).astype(np.int16).tobytes()); ww.close()
inputs += ['-i', f'{work}/sfx.wav']
fc.append(f'[{k}:a]aresample=44100,atrim=duration={total:.3f},alimiter=limit=0.89:level=false,loudnorm=I=-15:TP=-1.5:LRA=11[a]')
cmd = ['ffmpeg', '-y', '-loglevel', 'error', *inputs, '-filter_complex', ';'.join(fc), '-map', '[v]', '-map', '[a]',
       '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '160k', '-t', f'{total:.3f}', out]
subprocess.run(cmd, check=True)
print(out, f'{total:.1f} s', f'{os.path.getsize(out) / 1e6:.1f} MB')
