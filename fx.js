// --- HOW SHARP ---
// How many pixels are drawn for every px of the page: as many as the screen has, but 2 at the most (more is not seen
// on a phone, and costs a lot). When the frames keep coming too slowly it goes down a step, 2, 1.5, 1, and stays there
// for the visit: it never goes back up, so the picture never flickers between two of them.
const Sharp = (() => {
    const KEY = `${GAME.id}.sharp`, told = [];
    let most = 2, sum = 0, all = 0, n = 0, late = 0, before = 0;   // before: how long a frame took on average when it last went down
    try { const v = +sessionStorage.getItem(KEY); if (v === 1.5 || v === 1) most = v; } catch (e) {}
    const ratio = () => Math.max(1, Math.min(most, window.devicePixelRatio || 1));
    function watch(ms) {   // every frame, with the time since the one before
        if (!(ms > 0) || ms > 400 || ratio() <= 1) return;   // (back from another app)
        sum += Math.min(ms, 100); all += ms;   // (a single hitch, while something loads, does not count for much)
        if (++n < 80 && (all < 2500 || n < 10)) return;   // (or two and a half seconds: the slowest phones are not to wait the longest)
        const mean = sum / n, took = all / n;
        sum = all = n = 0;
        late = mean > 22 ? late + 1 : 0;   // (under about 45 frames a second, twice in a row)
        if (late < 2 || (before && took > before * 0.92)) return;   // (the last step down made no difference: it is not the picture that is slow)
        late = 0; before = took;
        most = ratio() > 1.5 ? 1.5 : 1;
        try { sessionStorage.setItem(KEY, most); } catch (e) {}
        told.forEach(fn => fn());
    }
    return { ratio, watch, onChange: fn => told.push(fn) };
})();

// --- THE GEMS ---
// Draws all that lies, falls and merges in the jar, at the screen's own resolution. (Matter can draw too, but always at
// 450 x 640: stretched to the screen every gem was a little blurred.) Each picture is made once, at the very size it
// has on this screen, and from then on only put in its place. On top of its physics every gem has a life of its own: it
// gives when it lands and springs back, stretches a little when it falls fast, shivers when a neighbour is knocked, and a
// gem that has just been made jumps out of a flash, past its size and back. The physics never sees any of this: a gem
// plays the same whether it is drawn like this or not at all.
const Gems = (() => {
    const W = 450, H = 640, SIZE = 1.08;   // (a picture is drawn a little bigger than its gem: game.js SPRITE_FIT)
    // (chance of its own: what is drawn takes nothing from the game's)
    let dice = 987654321;
    const chance = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296; };
    const less = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const calm = () => !!less && less.matches;   // (less motion, please: nothing swells, shakes or flashes then)
    let canvas = null, ctx = null, game = null, k = 1;   // k: pixels of the canvas for each px of the game
    const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h || w)); return c; };

    // The jar's canvas gets the size it has on the screen. (Read when the page changes size, never while drawing.)
    function fit() {
        const css = canvas.clientWidth || W, w = Math.round(css * Sharp.ratio()), h = Math.round(w * H / W);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        k = w / W;
        stale = true;
        prepare();
    }

    // ---------- the pictures ----------
    // A kit is one picture at the size it is used at: the picture itself, all white (its flash and its glints), and
    // blurred: dark (its shadow) and in its own colour (its glow). They are made ahead, one a frame, so no gem ever
    // makes the game wait when it turns up for the first time; until a new one is ready the one of another size will do.
    const kits = new Map();       // the picture's name -> { size in px: kit }
    const waiting = [];           // kits still to make: [name, width in the jar]
    let blocky = false;           // big pixels (Pixel Treasure) stay square: no smoothing when they are made bigger
    function picture(name) {      // an image or a canvas, or null while it loads
        let p = game.textures[name];
        if (!p) { p = game.textures[name] = new Image(); p.onload = () => { stale = true; }; p.src = name; }
        return p.complete === false || !(p.naturalWidth || p.width) ? null : p;
    }
    const PAD = 2;                // px left free round each picture, so its edge stays smooth when it is turned
    function blurred(pic, colour, w, h) {
        // (small on purpose: it is blurred anyway. The blur is a shadow thrown into the canvas from outside it)
        const s = 72 / Math.max(w, h), a = w * s, b = h * s, room = 18, c = sheet(a + room * 2, b + room * 2), x = c.getContext('2d');
        x.shadowColor = colour; x.shadowBlur = 13; x.shadowOffsetX = 400;
        x.drawImage(pic, room - 400, room, a, b);
        return { art: c, room: room / a };   // (room: how far it reaches past the picture, as a share of its width)
    }
    function makeKit(name, width) {
        const pic = picture(name);
        if (!pic) return null;
        const nw = pic.naturalWidth || pic.width, nh = pic.naturalHeight || pic.height, px = Math.max(4, Math.round(width * k)), py = Math.max(4, Math.round(px * nh / nw));
        const art = sheet(px + PAD * 2, py + PAD * 2), x = art.getContext('2d');
        x.imageSmoothingQuality = 'high';
        x.imageSmoothingEnabled = !(blocky && px > nw);
        x.drawImage(pic, PAD, PAD, px, py);
        const kit = { name, px, art, tall: nh / nw, edge: PAD / px, white: null, shade: null, glow: null, pic };
        if (!kits.has(name)) kits.set(name, {});
        kits.get(name)[px] = kit;
        return kit;
    }
    function whiteOf(kit) {
        if (!kit.white) {
            const s = Math.min(1, 160 / kit.px), c = kit.white = sheet(kit.art.width * s, kit.art.height * s), x = c.getContext('2d');
            x.drawImage(kit.art, 0, 0, c.width, c.height);
            x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        }
        return kit.white;
    }
    const shadeOf = kit => kit.shade || (kit.shade = blurred(kit.pic, '#05020f', kit.px, kit.px * kit.tall));
    const glowOf = kit => kit.glow || (kit.glow = blurred(kit.pic, coloursOf(kit.name)[0], kit.px, kit.px * kit.tall));
    function kitOf(name, width) {   // the kit of a picture as wide as this in the jar, or the nearest there is
        const px = Math.max(4, Math.round(width * k)), all = kits.get(name);
        if (all && all[px]) return all[px];
        let near = null;
        if (all) for (const p in all) if (!near || Math.abs(p - px) < Math.abs(near.px - px)) near = all[p];
        if (!near) return makeKit(name, width);
        if (!waiting.some(q => q[0] === name && Math.round(q[1] * k) === px)) waiting.unshift([name, width]);
        return near;
    }
    // every gem of the set, the ones that are dropped first; the sizes of another resolution are thrown away
    function prepare() {
        waiting.length = 0;
        if (game) game.sprites.forEach((name, tier) => waiting.push([name, game.width(tier), true]));
    }
    function makeNext() {
        while (waiting.length) {
            const [name, width, all] = waiting[0], px = Math.max(4, Math.round(width * k)), have = kits.get(name);
            let kit = have && have[px];
            if (!kit) { if (!picture(name)) { if (waiting.length > 1) waiting.push(waiting.shift()); return; } kit = makeKit(name, width); stale = true; }
            else if (!all || kit.glow) { waiting.shift(); if (all) for (const p in have) if (+p !== px) delete have[p]; continue; }
            if (all) { coloursOf(name); whiteOf(kit); shadeOf(kit); glowOf(kit); }
            return;   // (one a frame)
        }
    }

    // A few colours out of each picture, taken once: every pixel votes for its own hue, the vivid ones and the light ones
    // count more, and the colours most voted for win. They are made light enough to be seen on a dark jar. The first is
    // the gem's own colour; the sparks of its merges have them all.
    const palettes = new Map();
    function coloursOf(name) {
        if (palettes.has(name)) return palettes.get(name);
        const pic = picture(name);
        if (!pic) return ['#ffe9b0', '#ffffff', '#ffc65c', '#ffd98a'];
        const n = 24, c = sheet(n), x = c.getContext('2d', { willReadFrequently: true }), bins = Array.from({ length: 13 }, () => [0, 0, 0, 0]);
        let list = [];
        try {
            x.drawImage(pic, 0, 0, n, n);
            const d = x.getImageData(0, 0, n, n).data;
            for (let i = 0; i < d.length; i += 4) {
                if (d[i + 3] < 160) continue;
                const [h, s, l] = hsl(d[i], d[i + 1], d[i + 2]);
                if (l < 0.13) continue;   // (the dark outline is not a colour of it)
                const grey = s < 0.2, bin = bins[grey ? 12 : Math.floor(h * 12 + 0.5) % 12], vote = grey ? 0.3 : (0.15 + s * s) * (0.35 + Math.min(l, 0.75));
                bin[0] += vote; bin[1] += d[i] * vote; bin[2] += d[i + 1] * vote; bin[3] += d[i + 2] * vote;
            }
            const most = Math.max(...bins.map(b => b[0]));
            list = bins.filter(b => b[0] > most * 0.14).sort((p, q) => q[0] - p[0]).slice(0, 3).map(b => {
                const [h, s, l] = hsl(b[1] / b[0], b[2] / b[0], b[3] / b[0]);
                return [h, s < 0.12 ? s : Math.min(1, Math.max(0.62, s * 1.25)), Math.max(0.56, Math.min(0.74, l * 1.2))];
            });
        } catch (e) {}   // (a picture whose pixels may not be read)
        if (!list.length) list = [[0.12, 0.9, 0.7]];
        const css = ([h, s, l]) => `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`, first = list[0];
        const out = [css(first), css([first[0], first[1], 0.86]), css(list[1] || [first[0] + 0.04, first[1], 0.66]), css(list[2] || [first[0] - 0.05, first[1], 0.6])];
        palettes.set(name, out);
        return out;
    }
    function hsl(r, g, b) {
        r /= 255; g /= 255; b /= 255;
        const hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2;
        if (!d) return [0, 0, l];
        const h = hi === r ? (g - b) / d + (g < b ? 6 : 0) : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
        return [h / 6, d / (1 - Math.abs(2 * l - 1)), l];
    }

    // ---------- the life of a gem ----------
    // What a gem looks like on top of where it is: sa and sb say how it is pressed or pulled out of shape (sa: wide and
    // low, or, below 0, tall and thin; sb: the same along the diagonals), u how much bigger than its size it is, lean how
    // it is tilted. Each is a spring that swings back to rest (va, vb, vu, vl: how fast it moves). dx, dy: how far it
    // still is from its place (let go from the hand). wait: seconds until a gem that is being made can be seen.
    const lookOf = b => b.look || (b.look = { sa: 0, sb: 0, va: 0, vb: 0, u: 0, vu: 0, lean: 0, vl: 0, dx: 0, dy: 0, wait: 0, white: 0, bloom: 0, lit: 0, shine: 0, at: 0.6, popped: false, rays: null, x: 1e9, y: 0, a: 0, f: 1, scale: 0, name: '', nx: 0, ny: 0, na: 0, nf: 1, w: 0, kit: null });
    // a small gem swings fast and far, a big one slowly, not so far and not for long (r: its size in the jar)
    const lifeOf = r => { const s = Math.max(0, Math.min(1, (r - 18) / 150)); return { w: 38 - 19 * s, z: (0.2 + 0.17 * s) * (soft > 1.3 ? 0.7 : 1), far: (0.25 - 0.14 * s) * soft }; };
    let soft = 1;   // how much the gems of this set give (rubber: a lot, rock: little)
    function swing(o, dt, r, toA, toB) {
        const L = lifeOf(r), n = Math.ceil(dt / 0.007), h = dt / n, w2 = L.w * L.w, c = 2 * L.z * L.w;
        for (let i = 0; i < n; i++) {
            o.va += (w2 * (toA - o.sa) - c * o.va) * h; o.sa += o.va * h;
            o.vb += (w2 * (toB - o.sb) - c * o.vb) * h; o.sb += o.vb * h;
            o.vu += (-w2 * o.u - c * 1.5 * o.vu) * h; o.u += o.vu * h;
            o.vl += (-w2 * 0.35 * o.lean - c * 0.7 * o.vl) * h; o.lean += o.vl * h;
        }
        const back = Math.exp(-dt / 0.045);
        o.dx *= back; o.dy *= back;
        if (Math.abs(o.sa - toA) + Math.abs(o.sb - toB) + Math.abs(o.u) + Math.abs(o.lean) < 0.0015 && Math.abs(o.va) + Math.abs(o.vb) + Math.abs(o.vu) + Math.abs(o.vl) < 0.05 && Math.abs(o.dx) + Math.abs(o.dy) < 0.1) {
            o.sa = toA; o.sb = toB; o.u = o.lean = o.va = o.vb = o.vu = o.vl = o.dx = o.dy = 0;
            return false;   // (at rest)
        }
        return true;
    }
    // something hit a gem along (nx, ny), `hard` (0 to 1) of the hardest there is: it gives that way, and springs back
    function hit(b, hard, nx, ny) {
        if (calm() || !(hard > 0)) return;
        const o = lookOf(b), L = lifeOf(b.currentRadius || 30), p = L.far * Math.min(1.15, hard) * L.w * 1.35, d = nx * nx + ny * ny || 1;
        o.va -= p * (nx * nx - ny * ny) / d;
        o.vb -= p * 2 * nx * ny / d;
        const v = Math.hypot(o.va, o.vb), top = 0.34 * soft * L.w;   // (hit from all sides at once: not out of all shape)
        if (v > top) { o.va *= top / v; o.vb *= top / v; }
    }
    // a gem of size r came down at (x, y): the pile feels it, the near gems and the light ones the most
    function ripple(x, y, r, hard, but) {
        if (calm()) return;
        const reach = r * 2.2 + 46;
        for (const b of game.bodies()) {
            if (b.tier === undefined || b === but || b.isMerging || b.isDropping) continue;
            const dx = b.position.x - x, dy = b.position.y - y, d = Math.hypot(dx, dy) || 1, near = 1 - (d - r - b.currentRadius) / reach;
            if (near <= 0) continue;
            hit(b, hard * Math.min(1, near) * Math.min(1, 0.35 + 0.65 * r / b.currentRadius) * 0.5, dx / d, dy / d);
        }
    }

    // a gem that is made (or comes back) jumps out of a flash
    function pop(b) {
        const o = lookOf(b), L = lifeOf(b.targetRadius || b.currentRadius);
        o.popped = true;
        if (calm()) return;
        o.u = -0.46; o.vu = 0.46 * L.w * 0.55; o.white = 1; o.bloom = 1;
    }

    // A merge: pictures of the two gems rush into each other, and when they meet the new gem jumps out of the flash.
    // `met` is called at that moment with the place (the sparks and the points start there).
    const pairs = [];
    let last = null;   // the gem made last
    function merge(a, b, made, met) {
        const r = made.targetRadius || made.currentRadius, o = lookOf(made), far = Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);
        const rush = calm() ? 0 : Math.min(0.12, 0.062 + 0.02 * Math.max(0, far / (a.currentRadius + b.currentRadius) - 1.1) + 0.0008 * r / 10);
        const ghost = g => { const q = lookOf(g), seen = q.x < 1e8 && q.wait <= 0; return { name: g.render.sprite.texture, w: game.width(g.tier), ox: g.render.sprite.xOffset, oy: g.render.sprite.yOffset,
            x: seen ? q.x : g.position.x, y: seen ? q.y : g.position.y, a: g.angle, f: seen ? q.f : 0.55 }; };
        o.wait = rush; o.popped = true;
        last = made;
        pairs.push({ two: [ghost(a), ghost(b)], made, x: made.position.x, y: made.position.y, r, t: 0, dur: rush, met });
        if (!rush) step(0);
    }
    function step(dt) {   // the pairs on their way
        for (let i = pairs.length - 1; i >= 0; i--) {
            const p = pairs[i], q = p.made.look;
            if (!p.made.isMerging && !p.made.gone) { p.x = p.made.position.x; p.y = p.made.position.y; }
            p.t += dt;
            if (p.t < p.dur) continue;
            pairs.splice(i, 1);
            if (q) { q.wait = 0; pop(p.made); }
            if (!calm()) ripple(p.x, p.y, p.r, Math.min(1, 0.3 + p.made.tier * 0.09), p.made);
            if (p.met) p.met(p.x, p.y, p.made);
        }
    }

    // ---------- drawing ----------
    let stale = true, count = 0, ids = 0, clock = 0, aimed = [];   // stale: something changed that the gems' places do not show; aimed: the gems the hand is over, alike (aim)
    const set = (x, y, a, f, sa, sb) => {   // the canvas as the gem lies: at (x, y), turned by a, f times its size, pressed out of shape
        const c = Math.cos(a), s = Math.sin(a), q = k * f, xx = 1 + sa, yy = 1 - sa;
        ctx.setTransform(q * (xx * c + sb * s), q * (sb * c + yy * s), q * (sb * c - xx * s), q * (yy * c - sb * s), k * x, k * y);
    };
    const put = (art, kit, w, ox, oy) => { const e = w * kit.edge, h = w * kit.tall; ctx.drawImage(art, -w * ox - e, -h * oy - e, w + e * 2, h + e * 2); };
    const putSoft = (soft, w, ox, oy, tall) => { const e = w * soft.room, h = w * tall; ctx.drawImage(soft.art, -w * ox - e, -h * oy - e, w + e * 2, h + e * 2); };

    // One frame: `between` is how far it is from the step before the last (0) to the last (1), dt the seconds since the
    // last one. When nothing in the jar has moved or changed, nothing is drawn: a jar at rest costs next to nothing.
    function draw(between, dt) {
        clock += dt;
        makeNext();
        if (canvas.width / W !== k) { k = canvas.width / W; stale = true; prepare(); }   // (someone gave it another size)
        const list = game.bodies();
        let busy = stale || pairs.length > 0, n = 0, sum = 0;
        step(dt);
        glint(list, dt);
        for (const b of list) {
            const sp = b.render.sprite;
            if (!sp || !sp.texture || b.render.visible === false) continue;
            n++; sum += b.id;
            const o = lookOf(b);
            let x = b.position.x, y = b.position.y, a = b.angle, f = 1;
            if (between < 1 && !b.isStatic && b.wasX !== undefined && Math.abs(x - b.wasX) + Math.abs(y - b.wasY) <= 60) {   // (further: put somewhere else by hand, no in-between)
                x = b.wasX + (x - b.wasX) * between; y = b.wasY + (y - b.wasY) * between; a = b.wasA + (a - b.wasA) * between;
            }
            if (b.tier !== undefined) {
                let toA = 0, toB = 0;
                if (b.isDropping && !calm()) {   // falling fast: a little longer the way it falls
                    const v = b.velocity, q = v.x * v.x + v.y * v.y, e = Math.min(0.13, Math.max(0, Math.sqrt(q) - 4) * 0.012) * Math.min(1.4, soft);
                    if (e > 0) { toA = e * (v.x * v.x - v.y * v.y) / q; toB = e * 2 * v.x * v.y / q; }
                }
                if (toA || toB || o.sa || o.sb || o.va || o.vb || o.u || o.vu || o.lean || o.vl || o.dx || o.dy) { if (swing(o, dt, b.currentRadius, toA, toB)) busy = true; }
                if (b.rainbow) busy = true;   // (its colours never stand still)
                if (o.wait > 0) { o.wait = Math.max(0, o.wait - dt); busy = true; }
                if (o.white > 0) { o.white = Math.max(0, o.white - dt / 0.13); busy = true; }
                if (o.bloom > 0) { o.bloom = Math.max(0, o.bloom - dt / 0.36); busy = true; }
                const like = aimed.length > 0 && aimed.includes(b);
                if (like || o.lit > 0) { o.lit = Math.max(0, Math.min(1, o.lit + (like ? dt : -dt) / 0.12)); busy = true; }
                if (o.shine > 0) { o.shine = Math.max(0, o.shine - dt / 0.8); busy = true; }
                if (o.rays) { o.rays.t += dt; if (o.rays.t >= o.rays.dur) o.rays = null; busy = true; }
                x += o.dx; y += o.dy; a += o.lean;
                // (a gem that was just made is at its full size at once, while its physics still grows and makes room for it)
                f = (o.popped && b.isGrowing ? 1 : sp.xScale / game.scale(b.tier)) * Math.max(0.05, 1 + o.u);
                // pressed flat it stays on what it stands on: its middle comes down as its foot stays
                if (!b.isDropping && !game.afloat) y += game.down * b.currentRadius * Math.max(-0.12, Math.min(0.3, o.sa));
            }
            // (a pile at rest trembles by less than anyone can see: it is drawn again when that adds up to a fifth of a pixel)
            if (!busy && (Math.abs(x - o.x) + Math.abs(y - o.y) > 0.12 || Math.abs(a - o.a) * (b.currentRadius || 60) > 0.12 || Math.abs(f - o.f) > 0.0008 || o.scale !== sp.xScale || o.name !== sp.texture)) busy = true;
            o.nx = x; o.ny = y; o.na = a; o.nf = f;
        }
        if (n !== count || sum !== ids) busy = true;
        if (!busy) return;
        stale = false; count = n; ids = sum;

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        // what they stand on: the soft dark of each on what is behind it (a set of light: its glow)
        for (const b of list) {
            const o = b.look, sp = b.render.sprite;
            if (b.tier === undefined || !o || o.wait > 0 || b.render.visible === false) continue;
            o.w = game.width(b.tier); o.kit = kitOf(sp.texture, o.w);
            if (!o.kit) { stale = true; continue; }
            set(o.nx, o.ny + (game.lit ? 0 : 3 + b.currentRadius * 0.05), o.na, o.nf, o.sa, o.sb);
            ctx.globalAlpha = game.lit ? 0.55 : b.isDropping ? 0.22 : 0.5;
            putSoft(game.lit ? glowOf(o.kit) : shadeOf(o.kit), o.w, sp.xOffset, sp.yOffset, o.kit.tall);
        }
        for (const b of list) {
            const sp = b.render.sprite, o = b.look;
            if (!sp || !sp.texture || !o || b.render.visible === false) continue;
            o.x = o.nx; o.y = o.ny; o.a = o.na; o.f = o.nf; o.scale = sp.xScale; o.name = sp.texture;
            if (o.wait > 0) continue;
            if (b.tier === undefined) {   // a crate, a beam, a peg, a bomb, a cinder: as it is
                const pic = picture(sp.texture), w = pic ? (pic.naturalWidth || pic.width) * sp.xScale : 0, kit = pic && kitOf(sp.texture, w);
                if (!kit) { stale = true; continue; }
                set(o.x, o.y, o.a, 1, 0, 0);
                ctx.globalAlpha = b.render.opacity === undefined ? 1 : b.render.opacity;
                put(kit.art, kit, w, sp.xOffset, sp.yOffset);
                continue;
            }
            if (!o.kit) continue;
            if (b.isDropping) streakOf(b, o);
            if (o.rays) raysOf(b, o);
            if (o.bloom > 0) bloomOf(o, sp);
            if (o.lit > 0) {   // (its like is in the hand and would fall on it: a soft light round it, breathing)
                ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = o.lit * (0.72 + 0.28 * Math.sin(clock * 6.5));
                set(o.x, o.y, o.a, o.f * 1.06, o.sa, o.sb);
                putSoft(glowOf(o.kit), o.w, sp.xOffset, sp.yOffset, o.kit.tall);
                ctx.globalCompositeOperation = 'source-over';
            }
            set(o.x, o.y, o.a, o.f, o.sa, o.sb);
            ctx.globalAlpha = 1;
            if (b.rainbow) rainbowOf(o, sp); else put(o.kit.art, o.kit, o.w, sp.xOffset, sp.yOffset);
            if (o.white > 0) { ctx.globalAlpha = o.white * o.white * (3 - 2 * o.white); put(whiteOf(o.kit), o.kit, o.w, sp.xOffset, sp.yOffset); }
            if (o.shine > 0) shineOf(b, o, sp);
        }
        // the two that are coming together, faster and faster, and whiter
        for (const p of pairs) for (const g of p.two) {
            const kit = kitOf(g.name, g.w);
            if (!kit) continue;
            const q = p.dur ? p.t / p.dur : 1, e = q * q;
            set(g.x + (p.x - g.x) * e, g.y + (p.y - g.y) * e, g.a, g.f * (1 - 0.2 * e), 0, 0);
            ctx.globalAlpha = 1;
            put(kit.art, kit, g.w, g.ox, g.oy);
            ctx.globalAlpha = 0.8 * e;
            put(whiteOf(kit), kit, g.w, g.ox, g.oy);
        }
        ctx.globalAlpha = 1;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    // Now and then the light catches one of the great gems (level 8 and up): a band of light runs over it, and a small
    // star flashes where it leaves.
    let glintIn = 3, star = null;
    function glint(list, dt) {
        if (calm() || (glintIn -= dt) > 0) return;
        const great = list.filter(b => b.tier >= 7 && !b.isDropping && !b.isGrowing && b.look && !b.look.shine);
        glintIn = great.length ? 2.2 + chance() * 3.4 / Math.sqrt(great.length) : 1;
        if (!great.length) return;
        const o = great[Math.floor(chance() * great.length)].look;
        o.shine = 1; o.at = 0.5 + chance() * 0.35;
    }
    function shineOf(b, o, sp) {
        const p = 1 - o.shine, r = b.currentRadius * SIZE, run = Math.min(1, p / 0.6), at = r * (-1.5 + 3 * run * run * (3 - 2 * run)), wide = r * 0.17;
        if (run < 1) {   // the band, leaning, across the gem alone
            ctx.save();
            ctx.setTransform(k, 0, 0, k, k * o.x, k * o.y);
            ctx.beginPath();
            for (const [from, to] of [[-wide, wide], [wide * 1.7, wide * 2.3]]) { ctx.moveTo(at + from + r * 0.4, -r); ctx.lineTo(at + to + r * 0.4, -r); ctx.lineTo(at + to - r * 0.4, r); ctx.lineTo(at + from - r * 0.4, r); ctx.closePath(); }
            ctx.clip();
            set(o.x, o.y, o.a, o.f, o.sa, o.sb);
            ctx.globalAlpha = 0.42 * Math.sin(Math.PI * run);
            put(whiteOf(o.kit), o.kit, o.w, sp.xOffset, sp.yOffset);
            ctx.restore();
        }
        const q = (p - 0.38) / 0.62;
        if (q > 0) {
            if (!star) star = starArt();
            const s = Math.sin(Math.PI * q) * r * 0.62;
            ctx.setTransform(k, 0, 0, k, k * (o.x + r * o.at * 0.72), k * (o.y - r * o.at * 0.72));
            ctx.rotate(q * 0.7);
            ctx.globalAlpha = 1;
            ctx.drawImage(star, -s / 2, -s / 2, s, s);
        }
    }
    function starArt() {   // a four-pointed star of light
        const c = sheet(96), x = c.getContext('2d'), g = x.createRadialGradient(48, 48, 0, 48, 48, 26);
        g.addColorStop(0, 'rgba(255, 255, 255, 0.95)'); g.addColorStop(0.35, 'rgba(255, 255, 255, 0.35)'); g.addColorStop(1, 'rgba(255, 255, 255, 0)');
        x.fillStyle = g; x.fillRect(0, 0, 96, 96);
        x.fillStyle = '#fff'; x.beginPath();
        for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; x.lineTo(48 + Math.cos(a) * 47, 48 + Math.sin(a) * 47); x.quadraticCurveTo(48, 48, 48 + Math.cos(a + Math.PI / 2) * 47, 48 + Math.sin(a + Math.PI / 2) * 47); }
        x.fill();
        return c;
    }
    // The Rainbow gem (game.js): its colours flow round without a step (one of its pictures melts into the next), and a
    // soft ring of all colours turns behind it. all: a wheel of every colour, cut to a ring by `stops` (how strong it is
    // from its middle to its edge); it is the light of its merge as well (fx.js FX rainbow)
    const TURN = 12, wheels = new Map();
    function wheel(key, stops) {
        let c = wheels.get(key);
        if (!c) {
            c = sheet(256); wheels.set(key, c);
            const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
            for (let i = 0; i < 72; i++) { const a = i * Math.PI / 36; x.fillStyle = `hsl(${i * 5}, 100%, 64%)`; x.beginPath(); x.moveTo(128, 128); x.arc(128, 128, 128, a, a + 0.12); x.fill(); }
            stops.forEach(([at, q]) => g.addColorStop(at, `rgba(0, 0, 0, ${q})`));
            x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, 256, 256);
        }
        return c;
    }
    function rainbowOf(o, sp) {
        const at = clock * 11, i = Math.floor(at), to = kitOf(`rainbow${(i + 1) % TURN}`, o.w), from = kitOf(`rainbow${i % TURN}`, o.w), r = o.w * 0.5, s = r * (1.62 + 0.1 * Math.sin(clock * 5)), c = Math.cos(clock * 1.6) * k, n = Math.sin(clock * 1.6) * k;
        ctx.setTransform(c, n, -n, c, k * o.x, k * o.y);
        ctx.globalAlpha = 0.75;
        ctx.drawImage(wheel('halo', [[0, 0.9], [0.55, 0.85], [0.75, 0.32], [1, 0]]), -s, -s, s * 2, s * 2);
        set(o.x, o.y, o.a, o.f, o.sa, o.sb);
        ctx.globalAlpha = 1;
        if (from) put(from.art, from, o.w, sp.xOffset, sp.yOffset);
        if (to) { ctx.globalAlpha = at - i; put(to.art, to, o.w, sp.xOffset, sp.yOffset); ctx.globalAlpha = 1; }
    }
    // all the pictures of it in a row, for the tray and the hand, where the page itself turns them (index.html .turns)
    function strip(name, n, size = 128) {
        const c = sheet(size * n, size), x = c.getContext('2d');
        x.imageSmoothingQuality = 'high';
        for (let i = 0; i < n; i++) x.drawImage(picture(`${name}${i}`), i * size, 0, size, size);
        return c.toDataURL();
    }
    // (its pictures are made while it is still in the tray)
    const expect = (name, n, tier) => { for (let i = 0; i < n; i++) waiting.push([`${name}${i}`, game.width(tier)]); };

    // Rays of light behind a gem that is a great one: they open as it is made, turn slowly and fade
    const rayArts = new Map();
    function rayArt(c) {
        let a = rayArts.get(c);
        if (!a) {
            if (rayArts.size > 5) rayArts.clear();
            a = sheet(400); rayArts.set(c, a);
            const x = a.getContext('2d'), g = x.createRadialGradient(0, 0, 20, 0, 0, 200), n = 16, hue = q => c[0] !== 'h' ? '#ffffff' : c.replace('hsl(', 'hsla(').replace(')', `, ${q})`);
            g.addColorStop(0, 'rgba(255, 255, 255, 0.95)'); g.addColorStop(0.3, hue(0.8)); g.addColorStop(0.72, hue(0.28)); g.addColorStop(1, 'rgba(0, 0, 0, 0)');
            x.fillStyle = g; x.translate(200, 200);
            for (let i = 0; i < n; i++) {
                if (c === 'rainbow') { const q = x.createRadialGradient(0, 0, 20, 0, 0, 200), h = i * 360 / n; q.addColorStop(0, '#ffffff'); q.addColorStop(0.35, `hsla(${h}, 100%, 66%, 0.95)`); q.addColorStop(1, `hsla(${h}, 100%, 60%, 0)`); x.fillStyle = q; }   // (each ray its own colour)
                const w = [0.085, 0.04, 0.062, 0.03][i % 4], l = [200, 150, 182, 128][i % 4]; x.rotate(Math.PI * 2 / n); x.save(); x.scale(l / 200, l / 200); x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(-w) * 200, Math.sin(-w) * 200); x.lineTo(Math.cos(w) * 200, Math.sin(w) * 200); x.closePath(); x.fill(); x.restore(); }   // (each fades out at its own end)
        }
        return a;
    }
    const smooth = q => { q = Math.max(0, Math.min(1, q)); return q * q * (3 - 2 * q); };
    function raysOf(b, o) {
        const q = o.rays, p = q.t / q.dur, open = 1 - Math.pow(1 - Math.min(1, q.t / 0.3), 3), s = (b.targetRadius || b.currentRadius) * q.size * (0.5 + 0.5 * open);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.8 * Math.min(1, q.t / 0.08) * (1 - smooth((p - 0.35) / 0.65));
        for (const [turn, f] of [[q.t * 0.42, 1], [2 - q.t * 0.3, 0.76]]) {
            const c = Math.cos(turn) * k, i = Math.sin(turn) * k;
            ctx.setTransform(c, i, -i, c, k * o.x, k * o.y);
            ctx.drawImage(rayArt(q.colour), -s * f, -s * f, s * f * 2, s * f * 2);
        }
        ctx.globalCompositeOperation = 'source-over';
    }
    const shineOut = (b, dur, size, colour) => { lookOf(b).rays = { t: 0, dur, size, colour: colour || coloursOf(b.render.sprite.texture)[0] }; };
    // the light of a merge: the gem's own shape, blurred and in its own colour, that swells behind it and is gone
    function bloomOf(o, sp) {
        const q = 1 - o.bloom;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.95 * o.bloom * o.bloom;
        set(o.x, o.y, o.a, o.f * (1.02 + 0.5 * (1 - (1 - q) * (1 - q))), o.sa, o.sb);
        putSoft(glowOf(o.kit), o.w, sp.xOffset, sp.yOffset, o.kit.tall);
        ctx.globalCompositeOperation = 'source-over';
    }
    // the faint streak a falling gem draws behind it, the longer the faster it falls
    const streaks = new Map();
    function streakOf(b, o) {
        const v = Math.hypot(b.velocity.x, b.velocity.y), r = b.currentRadius, long = Math.min(150, (v - 5) * 7);
        if (long < 8 || calm()) return;
        const c = coloursOf(b.render.sprite.texture)[1];
        let a = streaks.get(c);
        if (!a) {
            a = sheet(32, 96); streaks.set(c, a);
            const x = a.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 96), h = x.createLinearGradient(0, 0, 32, 0);
            g.addColorStop(0, 'rgba(255, 255, 255, 0)'); g.addColorStop(1, 'rgba(255, 255, 255, 0.9)'); x.fillStyle = g; x.fillRect(0, 0, 32, 96);
            h.addColorStop(0, 'rgba(0, 0, 0, 0)'); h.addColorStop(0.5, 'rgba(0, 0, 0, 1)'); h.addColorStop(1, 'rgba(0, 0, 0, 0)');
            x.globalCompositeOperation = 'destination-in'; x.fillStyle = h; x.fillRect(0, 0, 32, 96);
            x.globalCompositeOperation = 'source-in'; x.fillStyle = c; x.fillRect(0, 0, 32, 96);
        }
        const ux = b.velocity.x / v, uy = b.velocity.y / v;   // (its lower end lies on the gem, the way it flies)
        ctx.setTransform(k * uy, -k * ux, k * ux, k * uy, k * o.x, k * o.y);
        ctx.globalAlpha = 0.34 * Math.min(1, long / 50);
        ctx.drawImage(a, -r * 0.92, -long - r * 0.5, r * 1.84, long + r * 0.5);
    }

    // the game's side: its canvas, its pictures, and what is in the jar (game.js THE PICTURE)
    function init(g) {
        game = g; canvas = g.canvas; ctx = canvas.getContext('2d');
        soft = g.soft || 1; blocky = !!g.blocky;
        fit();
        Sharp.onChange(fit);
        window.addEventListener('resize', fit);
        if (window.ResizeObserver) new ResizeObserver(fit).observe(canvas);
        if (typeof onGame === 'function') onGame('restart', () => { pairs.length = 0; aimed = []; stale = true; });
    }
    return { init, draw, hit, ripple, merge, pop, lookOf, coloursOf, kitOf, shineOut, wheel, expect, strip, last: () => last, aim: list => { aimed = list; }, redraw: () => { stale = true; }, calm, clear: () => { pairs.length = 0; aimed = []; stale = true; } };
})();

// --- COMBO EFFECTS ---
// Draws merge bursts, flying candy pieces, "COMBO xN" labels and praise words on a transparent
// canvas layered over the board. All art is from assets/fx (cut from the combo sheets).

// --- THE LETTERS ---
// The words and numbers that jump about over the jar. Every letter is drawn once at the size it is needed, its outline
// and its fill apart, and from then on only put in its place: so a word can come in letter by letter, costs next to
// nothing, and no letter's outline ever lies over its neighbour.
const Letters = (() => {
    // the looks: the colours of the letters from top to bottom, and of the outline
    const LOOKS = {
        white: [['#ffffff', '#ffffff', '#d9e2ff'], '#22133f'],
        cool: [['#ffffff', '#c9f1ff', '#7fd0ff'], '#10305e'],
        warm: [['#fffbd2', '#ffd75a', '#ff9d2b'], '#5a2408'],
        hot: [['#fff6b8', '#ff9a2e', '#ee2f33'], '#470a1c'],
        gold: [['#fffdea', '#ffe072', '#ffae24'], '#5b3207'],
        dull: [['#ffd9b8', '#ffb27a', '#e0854a'], '#3d1a12']
    };
    const SIZES = [20, 30, 44, 64, 92], kept = new Map(), gauge = document.createElement('canvas').getContext('2d');
    const font = px => `800 ${px}px Poppins, 'Arial Black', sans-serif`;
    // (the letters may be asked for before the font is there: drawn again when it has come)
    if (document.fonts && document.fonts.load) document.fonts.load(font(40), '0+x').then(() => kept.clear(), () => {});
    function look(name, colours, line) { LOOKS[name] = [colours, line]; }
    function letter(ch, name, want) {
        const px = SIZES.find(s => s >= want) || SIZES[SIZES.length - 1], key = `${name}|${px}|${ch}`;
        let l = kept.get(key);
        if (l) return l;
        if (kept.size > 260) kept.clear();
        const [colours, line] = LOOKS[name] || LOOKS.white, pad = Math.ceil(px * 0.2);
        gauge.font = font(px);
        const w = gauge.measureText(ch).width, make = draw => {
            const c = document.createElement('canvas'); c.width = Math.ceil(w) + pad * 2; c.height = Math.ceil(px * 1.1) + pad * 2;
            const x = c.getContext('2d'); x.font = font(px); x.textBaseline = 'middle'; x.lineJoin = 'round';
            draw(x, pad, c.height / 2 + px * 0.04);
            return c;
        };
        l = {
            line: make((x, a, b) => { x.lineWidth = px * 0.24; x.strokeStyle = line; x.strokeText(ch, a, b + px * 0.05); x.strokeText(ch, a, b); }),
            fill: make((x, a, b) => {
                const g = x.createLinearGradient(0, b - px * 0.42, 0, b + px * 0.4);
                colours.forEach((c, i) => g.addColorStop(i / (colours.length - 1), c));
                x.fillStyle = g; x.fillText(ch, a, b);
            }),
            w: w / px, pad: pad / px, px
        };
        kept.set(key, l);
        return l;
    }
    const width = (text, size, name = 'white') => { let w = 0; for (const ch of text) w += letter(ch, name, 44).w * size * 0.97; return w; };
    // A line of text with its middle at (x, y), `size` high; k: the canvas' pixels for each px. each(i, n) may give a
    // letter's own [scale, dx, dy, turn]; a letter at scale 0 is not there yet.
    function draw(ctx, k, text, x, y, size, name, each) {
        const list = [], n = text.length;
        let at = x - width(text, size, name) / 2, i = 0;
        for (const ch of text) {
            const l = letter(ch, name, size * k * 0.92), w = l.w * size * 0.97;
            if (ch !== ' ') list.push([l, at + w / 2, each ? each(i, n) : null]);
            at += w; i++;
        }
        for (const part of ['line', 'fill']) for (const [l, cx, own] of list) {
            const s = own ? own[0] : 1;
            if (s <= 0.01) continue;
            const c = l[part], h = c.height / l.px * size * s, w = c.width / l.px * size * s;
            if (own && own[3]) {
                ctx.save(); ctx.translate(cx + own[1], y + own[2]); ctx.rotate(own[3]);
                ctx.drawImage(c, -w / 2, -h / 2, w, h);
                ctx.restore();
            } else ctx.drawImage(c, cx - w / 2 + (own ? own[1] : 0), y - h / 2 + (own ? own[2] : 0), w, h);
        }
    }
    return { draw, width, look };
})();

// --- THE HAND ---
// The gem in the hand is alive as well: it swings the way the finger pulls it, and when it is let go the next one hops up
// to it from the tray (never in the way: a quicker finger takes it at once). The dashed line ends where the gem will
// touch something first, and when that is its like the two glow. It is only what can be seen anyway, and the same for all.
const Hand = (() => {
    const W = 450, H = 640;
    let g = null, on = false, lean = 0, speed = 0, lastX = null, drawn = 0, lines = [], hops = [], spots = null;
    // g: what it needs of the game (game.js THE HAND)
    function init(game) {
        g = game;
        onGame('pickup', () => { settle(); measure(); });
        onGame('gameOver', settle);
        onGame('restart', () => { settle(); lean = speed = 0; });
        window.addEventListener('resize', () => { spots = null; });
    }
    // The y at which a round gem (its middle over x, its size r) that comes down touches this body: against a corner of
    // its outline, or against a side of it pushed out by r. (down: -1 in a set whose gems float up)
    function touch(x, r, b, down) {
        const q = b.bounds, v = b.vertices, n = v.length;
        if (x + r <= q.min.x || x - r >= q.max.x) return Infinity;
        let best = Infinity;
        for (let i = 0; i < n; i++) {
            const p = v[i], o = v[i + 1 === n ? 0 : i + 1], dx = x - p.x, py = p.y * down, oy = o.y * down;
            if (dx < r && dx > -r) best = Math.min(best, py - Math.sqrt(r * r - dx * dx));
            const ex = o.x - p.x, ey = oy - py, len = Math.hypot(ex, ey) || 1, side = ex > 0 ? 1 : -1, nx = ey / len * side, ny = -ex / len * side;   // (the way out of it that points up)
            const ax = p.x + nx * r, bx = o.x + nx * r;
            if (ax !== bx && (x - ax) * (x - bx) <= 0) best = Math.min(best, py + ny * r + (oy - py) * (x - ax) / (bx - ax));
        }
        return best;
    }
    // where the line of each gem in the hand ends, and what it would touch there
    function aim() {
        const list = g.spots(), found = [], down = g.down, scale = g.board.clientWidth / W;
        list.forEach(([x, y, r, tier], i) => {
            const floor = g.floor(tier), from = y * down;
            let end = (down > 0 ? floor : 0) - r, hit = null;
            for (const b of g.bodies()) {
                if (b.isDropping || b.isMerging || b.isSensor || !b.render.sprite || !b.render.sprite.texture) continue;   // (the walls are not in the way of a gem that is let go)
                const at = touch(x, r, b, down);
                if (at < end && at > from - r) { end = Math.max(at, from); hit = b; }
            }
            if (hit && g.joins(i, hit)) found.push(hit);
            const top = (from + r) * scale, long = Math.max(0, end - from) * scale, line = g.lines[i], was = lines[i] || (lines[i] = [-1, -1]);
            if (Math.abs(top - was[0]) + Math.abs(long - was[1]) > 0.4) {
                lines[i] = [top, long];
                line.style.bottom = 'auto'; line.style.height = `${long.toFixed(1)}px`;
                line.style.top = down > 0 ? `${top.toFixed(1)}px` : `${(-top - long).toFixed(1)}px`;
            }
            g.guides[i].classList.toggle('match', !!hit && g.joins(i, hit));
        });
        Gems.aim(found);
    }
    function held(yes) {
        on = yes;
        if (!yes) { Gems.aim([]); g.guides.forEach(e => e && e.classList.remove('match')); lines = []; }
    }
    // Every frame: the gem in the hand hangs from the finger, and swings as it is pulled along
    function step(dt) {
        if (!g || !(dt > 0)) return;
        const x = g.spots()[0][0], v = lastX === null ? 0 : (x - lastX) / dt;
        lastX = x;
        if (!Gems.calm()) {
            const to = Math.max(-0.38, Math.min(0.38, v * 0.0009)), n = Math.ceil(dt / 0.012), h = dt / n;
            for (let i = 0; i < n; i++) { speed += ((to - lean) * 230 - speed * 13) * h; lean += speed * h; }
            if (Math.abs(lean) < 0.003 && Math.abs(speed) < 0.03) lean = speed = 0;
            if (Math.abs(lean - drawn) > 0.004 || (!lean && drawn)) {
                drawn = lean;
                g.guides.forEach((e, i) => { if (e) e.style.rotate = lean ? `${((i ? -lean : lean) * g.down).toFixed(3)}rad` : ''; });
            }
        }
        if (on && g.aims) aim();
    }
    // Let go: it falls from just where it was seen, as big and as tilted as it was, and swings back to itself
    function letGo(b, i = 0) {
        if (Gems.calm()) return;
        const o = Gems.lookOf(b);
        o.lean = (i ? -lean : lean) * g.down; o.vl = (i ? -speed : speed) * g.down;
        if (on || was) { o.u = 0.2; o.dy = b.currentRadius * 0.18 * g.down; }
    }
    let was = false;   // was it held just now? (the finger is up before the drop)
    // where the tray and the jar are, read as the finger comes down (the page is laid out then), not while anything moves
    function measure() {
        was = true;
        const b = g.board.getBoundingClientRect();
        spots = { x: b.left + g.board.clientLeft, y: b.top + g.board.clientTop, scale: g.board.clientWidth / W, tray: g.tray().map(e => { const r = e && e.getBoundingClientRect(); return r && r.width ? [r.left + r.width / 2, r.top + r.height / 2, r.width] : null; }) };
    }
    // The next gem hops from the tray into the hand, and the tray's new one pops up in its place
    function hop() {
        was = false;
        settle();
        const s = spots;
        if (!s || Gems.calm() || !g.board.animate) return;
        g.spots().forEach(([x, y, r], i) => {
            const from = s.tray[i], guide = g.guides[i];
            if (!from || !guide) return;
            const size = r * 2.16 * s.scale, x1 = s.x + x * s.scale, y1 = s.y + y * s.scale, e = document.createElement('img'), at = (px, py, k, tall = 1) => `translate(${(px - size / 2).toFixed(1)}px, ${(py - size / 2).toFixed(1)}px) scale(${k.toFixed(3)}, ${(k * tall).toFixed(3)})`;
            e.className = 'hop'; e.alt = ''; e.src = g.picture(i); e.style.width = e.style.height = `${size}px`;
            document.body.appendChild(e);
            guide.style.visibility = 'hidden';
            // (it is stretched and faint on its way, so it never hides what the player watches)
            const run = e.animate([{ transform: at(from[0], from[1], Math.min(1.4, from[2] / size)), opacity: 1 }, { transform: at(from[0] + (x1 - from[0]) * 0.6, from[1] + (y1 - from[1]) * 0.6, 0.9, 1.5), opacity: 0.4, offset: 0.55 }, { transform: at(x1, y1, 1), opacity: 0.85 }], { duration: 150, easing: 'cubic-bezier(0.4, 0, 0.3, 1)' });
            const h = { e, run, guide };
            hops.push(h);
            run.onfinish = () => { land(h); if (CSS.supports('scale', '1')) guide.animate([{ scale: 0.86 }, { scale: 1.14, offset: 0.45 }, { scale: 1 }], { duration: 170, easing: 'ease-out' }); };
        });
        for (const e of g.tray()) if (e) e.animate([{ transform: 'translateY(12px) scale(0.35)', opacity: 0 }, { transform: 'translateY(-3px) scale(1.12)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 250, easing: 'ease-out' });
    }
    function land(h) { h.run.onfinish = null; h.run.cancel(); h.e.remove(); h.guide.style.visibility = ''; hops = hops.filter(q => q !== h); }
    function settle() { hops.slice().forEach(land); }
    return { init, step, held, letGo, hop, touch, settle };
})();

const FX = (() => {
    const W = 450, H = 640;   // same logical size as the board
    // the way gems fall (1: down; -1: up, a floating set): the words pop in the empty part of the jar and the
    // dust puffs away from where a gem touched
    let down = 1;
    const wordY = () => down > 0 ? 270 : H - 270;
    function flip(on) { down = on ? -1 : 1; }
    // threads between gems that pull each other (game.js PULL): a function giving [x1, y1, r1, x2, y2, r2, strength]
    let threadsOf = null;
    function threads(fn) { threadsOf = fn; }
    function drawThreads(t) {
        let list;
        try { list = threadsOf(); } catch (e) { return; }
        ctx.save();
        ctx.lineCap = 'round';
        for (const [x1, y1, r1, x2, y2, r2, s] of list) {
            const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy);
            const gap = d - (r1 + r2) * 0.92;
            if (s < 0.05 || gap < 4) continue;
            const ux = dx / d, uy = dy / d;
            const ax = x1 + ux * r1 * 0.92, ay = y1 + uy * r1 * 0.92, bx = x2 - ux * r2 * 0.92, by = y2 - uy * r2 * 0.92;
            const mx = (ax + bx) / 2, my = (ay + by) / 2, a = Math.min(0.9, 0.4 + 0.6 * s);
            // a soft glow, then dashes flowing from both gems toward the middle
            ctx.setLineDash([]);
            ctx.strokeStyle = `rgba(196, 170, 255, ${a * 0.4})`;
            ctx.lineWidth = 7 + 5 * s;
            ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
            ctx.setLineDash([7, 6]);
            ctx.lineDashOffset = -t * 40;
            ctx.strokeStyle = `rgba(250, 244, 255, ${a})`;
            ctx.lineWidth = 2.5 + 2 * s;
            ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(mx, my); ctx.moveTo(bx, by); ctx.lineTo(mx, my); ctx.stroke();
        }
        ctx.restore();
    }

    // water (game.js WATER): the surface with its slow waves and the ripples of splashes, the drops a splash
    // throws up and the bubbles that rise from it
    let sea = null;   // { y: the surface, ripples: [{ x, t, amp }] }
    function water(y) { sea = { y, ripples: [] }; }
    function surfaceAt(x, t) {
        let y = sea.y + 2 * Math.sin(x * 0.045 + t * 1.7) + 1.3 * Math.sin(x * 0.021 - t * 1.1);
        for (const r of sea.ripples) {
            const age = t - r.t, d = Math.abs(x - r.x);
            y += r.amp * Math.exp(-age * 2.6) * Math.exp(-d / (26 + age * 170)) * Math.cos(d * 0.085 - age * 11);
        }
        return y;
    }
    function drawWater(t) {
        sea.ripples = sea.ripples.filter(r => t - r.t < 2.2);
        ctx.save();
        // the light just under the surface
        if (!sea.glow) { sea.glow = ctx.createLinearGradient(0, sea.y - 4, 0, sea.y + 30); sea.glow.addColorStop(0, 'rgba(170, 228, 255, 0.34)'); sea.glow.addColorStop(1, 'rgba(170, 228, 255, 0)'); }
        ctx.fillStyle = sea.glow;
        const top = [];
        for (let x = 0; x <= W + 6; x += 6) top.push(surfaceAt(x, t));
        ctx.beginPath();
        top.forEach((y, i) => ctx.lineTo(i * 6, y));
        ctx.lineTo(W, sea.y + 30); ctx.lineTo(0, sea.y + 30);
        ctx.closePath(); ctx.fill();
        // the surface itself
        ctx.beginPath();
        top.forEach((y, i) => ctx.lineTo(i * 6, y));
        ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(222, 246, 255, 0.85)';
        ctx.stroke();
        ctx.restore();
    }
    // A gem goes into the water at x (r its size): drops fly up, the surface ripples, bubbles rise from under it
    function splash(x, r, tier, impact) {
        if (!sea) return;
        const k = Math.max(0.2, Math.min(1.2, impact)), now = performance.now() / 1000;
        sea.ripples.push({ x, t: now, amp: (3 + tier * 0.9) * k });
        const n = Math.round((5 + tier * 1.6) * k);
        for (let i = 0; i < n; i++) {
            const side = chance() < 0.5 ? -1 : 1, a = rand(0.15, 1.1);   // (angle from straight up)
            const sp = rand(120, 250) * (0.55 + 0.5 * k) * (1 + tier * 0.03);
            effects.push({ kind: 'spray', x: x + side * rand(0.2, 0.9) * r, y: sea.y - 2, vx: side * Math.sin(a) * sp, vy: -Math.cos(a) * sp,
                size: rand(2.2, 4.6) + tier * 0.25, t: 0, dur: rand(0.45, 0.8) });
        }
        const m = Math.round((3 + tier * 0.8) * k);
        for (let i = 0; i < m; i++) bubble(x + rand(-0.8, 0.8) * r, sea.y + rand(10, 30 + r), rand(1.5, 4));
    }
    function bubble(x, y, size) {
        if (!sea || y < sea.y + 6 || effects.length > 260) return;
        effects.push({ kind: 'bubble', x, y, v: rand(45, 95), ph: rand(0, 6.3), size, t: 0, dur: 6 });
    }

    // The volcano (game.js LAVA BOMB). rumble: the jar trembles when the lava bomb is ready. blast: the bomb goes
    // off at (x, y): a flash and a ring as wide as the blast (r), lava flying out, smoke, the word, and the jar
    // shakes. burn: one gem burning away.
    function rumble() { quake(3.5, 0.5); }
    function blast(x, y, r) {
        effects.push({ kind: 'flash', x, y, r, t: 0, dur: 0.4 });
        for (let i = 0; i < 46; i++) {
            const a = rand(0, Math.PI * 2), sp = rand(160, 560);
            effects.push({ kind: 'lava', x: x + Math.cos(a) * r * 0.2, y: y + Math.sin(a) * r * 0.2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 180,
                size: rand(3.5, 9), t: 0, dur: rand(0.6, 1.1) });
        }
        effects.push({ kind: 'smoke', x, y, r: r * 0.8, t: 0, dur: 0.9 });
        effects = effects.filter(e => e.kind !== 'praise' && e.kind !== 'word');
        effects.push({ kind: 'word', text: 'BOOM!', y: wordY(), t: 0, dur: 1.1 });
        quake(10, 0.7);
    }
    function burn(x, y, r) {
        for (let i = 0; i < 8; i++) {
            effects.push({ kind: 'lava', x: x + rand(-0.6, 0.6) * r, y: y + rand(-0.4, 0.5) * r, vx: rand(-80, 80), vy: -rand(130, 340),
                size: rand(3, 6.5), t: 0, dur: rand(0.5, 0.95) });
        }
        effects.push({ kind: 'smoke', x, y, r, t: 0, dur: 0.75 });
    }

    // Trails (game.js THE SWIRL): a function giving the items that leave one, [id, x, y, level], and how long a trail is
    // (seconds). Each item draws a thin line where it has been, in its level's colour, fading toward its old end: the
    // figure its orbits make. They are drawn on a canvas of their own, under the items.
    const TRAIL_COLOURS = ['#ff5fd0', '#5fe0ff', '#ff6a5f', '#d6b8ff', '#ffa040', '#9be04a', '#6f9bff', '#ff8f7a', '#ffe14a', '#7ae8c8', '#c77bff', '#ffc24a'];
    let trailsOf = null, trailFor = 0, trailCanvas = null, trailCtx = null, trailTick = 0;
    const trailsBy = new Map();   // id -> { tier, pts: [x, y, x, y, ...] } (the newest last)
    function trails(fn, seconds) { trailsOf = fn; trailFor = seconds; }
    // The seats (game.js THE SWIRL): a function giving [how many items are in the jar, how many it holds, the middle
    // of the jar (x, y), its size, how wide its mouth is (degrees either side of straight up)]. The wall of the jar is
    // drawn as that many segments, lit one for each item from the bottom up both sides to the mouth: aqua, amber when
    // two or fewer are free, red when none is (throbbing when there are too many); a segment flashes as it lights.
    // On the trails' canvas, over the wall and under the items.
    let seatsOf = null, seatsWas = 0, seatFlash = 0;
    function seats(fn) { seatsOf = fn; }
    function drawSeats(now, dt) {
        let s;
        try { s = seatsOf(); } catch (e) { return; }
        const [count, n, x, y, ring, mouth] = s, c = trailCtx;
        const from = (mouth - 90) * Math.PI / 180, each = (360 - 2 * mouth) * Math.PI / 180 / n, pad = Math.min(0.03, each * 0.12);
        // (the order they light in: the nearest to the bottom first)
        const order = Array.from({ length: n }, (_, i) => i).sort((p, q) => Math.abs(p + 0.5 - n / 2) - Math.abs(q + 0.5 - n / 2) || p - q);
        if (count > seatsWas) seatFlash = 1;
        seatsWas = count;
        seatFlash = Math.max(0, seatFlash - dt * 2.5);
        const free = n - count, colour = free <= 0 ? '#ff5a5a' : free <= 2 ? '#ffd04a' : '#7de8ff';
        c.save();
        c.lineCap = 'round';
        order.forEach((i, k) => {
            const lit = k < count;
            c.beginPath(); c.arc(x, y, ring, from + i * each + pad, from + (i + 1) * each - pad);
            c.lineWidth = 6;
            c.globalAlpha = lit && free < 0 ? 0.7 + 0.3 * Math.sin(now / 80) : 1;
            c.strokeStyle = lit ? colour : 'rgba(255, 255, 255, 0.14)';
            c.stroke();
            if (lit) { const a = c.globalAlpha; c.globalAlpha = a * 0.22; c.lineWidth = 13; c.stroke(); c.lineWidth = 18; c.globalAlpha = a * 0.1; c.stroke(); }
            if (lit && k === Math.min(count, n) - 1 && seatFlash > 0) { c.globalAlpha = seatFlash; c.strokeStyle = '#fff'; c.lineWidth = 9; c.stroke(); }
        });
        c.restore();
    }
    function trailLayer() {   // (made when the first trail is drawn: the board is there by then)
        trailCanvas = document.createElement('canvas');
        trailCanvas.className = 'trail-layer';
        boardEl.insertBefore(trailCanvas, boardEl.firstChild);
        trailCtx = trailCanvas.getContext('2d');
        sizeTrails();
        window.addEventListener('resize', sizeTrails);
    }
    function sizeTrails() {
        const dpr = Math.min(2, window.devicePixelRatio || 1), r = trailCanvas.getBoundingClientRect();
        trailCanvas.width = Math.round(r.width * dpr); trailCanvas.height = Math.round(r.height * dpr);
        trailCtx.setTransform(trailCanvas.width / W, 0, 0, trailCanvas.height / H, 0, 0);
        trailCtx.lineCap = trailCtx.lineJoin = 'round';
    }
    function drawTrails() {
        let list = [];
        try { list = trailsOf(); } catch (e) {}
        const keep = Math.max(8, Math.round(trailFor * 30)), sample = ++trailTick % 2 === 0, seen = new Set();   // (a point every other frame: about 30 a second)
        for (const [id, x, y, tier] of list) {
            seen.add(id);
            let tr = trailsBy.get(id);
            if (!tr) { tr = { tier, pts: [] }; trailsBy.set(id, tr); }
            const n = tr.pts.length;
            if (n >= 2 && Math.hypot(x - tr.pts[n - 2], y - tr.pts[n - 1]) > 60) tr.pts.length = 0;   // (put somewhere else at one go: a new trail)
            if (sample) { tr.pts.push(x, y); if (tr.pts.length > keep * 2) tr.pts.splice(0, tr.pts.length - keep * 2); }
        }
        for (const id of trailsBy.keys()) if (!seen.has(id)) trailsBy.delete(id);
        trailCtx.lineWidth = 2;
        const BANDS = 5;
        for (const tr of trailsBy.values()) {
            const n = tr.pts.length / 2;
            if (n < 3) continue;
            trailCtx.strokeStyle = TRAIL_COLOURS[tr.tier % TRAIL_COLOURS.length];
            for (let band = 0; band < BANDS; band++) {   // from the old end (faint) to the new one
                const from = Math.floor(n * band / BANDS), to = Math.min(n - 1, Math.floor(n * (band + 1) / BANDS));
                if (to <= from) continue;
                trailCtx.globalAlpha = 0.06 + 0.4 * (band + 1) / BANDS * (n / keep > 1 ? 1 : 0.5 + 0.5 * n / keep);
                trailCtx.beginPath(); trailCtx.moveTo(tr.pts[from * 2], tr.pts[from * 2 + 1]);
                for (let k = from + 1; k <= to; k++) trailCtx.lineTo(tr.pts[k * 2], tr.pts[k * 2 + 1]);
                trailCtx.stroke();
            }
        }
        trailCtx.globalAlpha = 1;
    }

    // The volcano (game.js LAVA). lava: a function giving where the lava's surface is now (y), where it erupts (mark),
    // how near that is (hot: 0 to 1) and whether it is about to (soon); the lava is drawn every frame, glowing and
    // heaving, with the mark as a dashed line that throbs as the lava nears it. calm: steam rises from the lava
    // and the word says so. erupt: a fountain of lava from the whole surface, a flash, smoke, the word, a big shake.
    let lavaOf = null;
    function lava(fn) { lavaOf = fn; }
    const lavaTop = (x, y, t) => y + 2.2 * Math.sin(x / 31 + t * 1.7) + 1.6 * Math.sin(x / 13 - t * 2.3);
    function drawLava(t) {
        let s = null;
        try { s = lavaOf(); } catch (e) {}
        if (!s) return;
        ctx.save();
        if (s.mark !== undefined) {   // the mark: as far as the lava may come (game.js LAVA)
            ctx.setLineDash([9, 8]); ctx.lineDashOffset = -t * 14;
            ctx.lineWidth = 2.5 + (s.soon ? 1.5 * Math.abs(Math.sin(t * 9)) : 0);
            ctx.strokeStyle = `rgba(255, ${Math.round(170 - 90 * s.hot)}, 60, ${0.3 + 0.5 * s.hot})`;
            ctx.beginPath(); ctx.moveTo(0, s.mark); ctx.lineTo(W, s.mark); ctx.stroke();
            ctx.setLineDash([]);
        }
        if (s.haze) {   // the heat over the lava: strong at its surface, gone at this height (game.js HEAT)
            const haze = ctx.createLinearGradient(0, s.y - s.haze, 0, s.y);
            haze.addColorStop(0, 'rgba(255, 90, 30, 0)'); haze.addColorStop(0.55, 'rgba(255, 90, 30, 0.07)'); haze.addColorStop(1, 'rgba(255, 110, 30, 0.26)');
            ctx.fillStyle = haze; ctx.fillRect(0, s.y - s.haze, W, s.haze);
        }
        if (s.safe !== undefined && s.safe !== null && s.safe > 150) {   // from here up the gem in hand is safe from the heat: a cool line, brighter while it is held
            ctx.setLineDash([4, 7]); ctx.lineDashOffset = t * 10;
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = `rgba(150, 232, 255, ${s.held ? 0.95 : 0.55})`;
            ctx.beginPath(); ctx.moveTo(0, s.safe); ctx.lineTo(W, s.safe); ctx.stroke();
            ctx.setLineDash([]);
            ctx.font = "800 11px Poppins, 'Arial Black', sans-serif"; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
            ctx.fillStyle = `rgba(190, 240, 255, ${s.held ? 0.95 : 0.6})`;
            ctx.fillText('SAFE ABOVE \u25B2', W - 8, s.safe - 3);
        }
        if (s.y < H - 0.5) {
            // the glow over it
            const glow = ctx.createLinearGradient(0, s.y - 34, 0, s.y);
            glow.addColorStop(0, 'rgba(255, 120, 30, 0)'); glow.addColorStop(1, `rgba(255, 120, 30, ${0.22 + 0.2 * s.hot})`);
            ctx.fillStyle = glow; ctx.fillRect(0, s.y - 34, W, 36);
            // the lava itself
            const body = ctx.createLinearGradient(0, s.y, 0, H);
            body.addColorStop(0, 'rgba(255, 196, 70, 0.95)'); body.addColorStop(0.12, 'rgba(255, 122, 26, 0.93)'); body.addColorStop(1, 'rgba(190, 40, 12, 0.96)');
            ctx.fillStyle = body;
            ctx.beginPath(); ctx.moveTo(0, lavaTop(0, s.y, t));
            for (let x = 6; x <= W + 6; x += 6) ctx.lineTo(x, lavaTop(x, s.y, t));
            ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
            // dark crust drifting on it, and its bright skin
            ctx.fillStyle = 'rgba(90, 20, 10, 0.35)';
            for (let i = 0; i < 6; i++) {
                const cx = ((i * 83 + t * (9 + i * 2)) % (W + 60)) - 30, cy = s.y + 9 + (i * 37 % Math.max(6, H - s.y - 8));
                if (cy < H - 3) { ctx.beginPath(); ctx.ellipse(cx, cy, 16 + i * 2, 3.5, 0, 0, Math.PI * 2); ctx.fill(); }
            }
            ctx.beginPath(); ctx.moveTo(0, lavaTop(0, s.y, t));
            for (let x = 6; x <= W + 6; x += 6) ctx.lineTo(x, lavaTop(x, s.y, t));
            ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255, 122, 26, 0.3)'; ctx.lineWidth = 11; ctx.stroke();
            ctx.strokeStyle = 'rgba(255, 240, 170, 0.95)'; ctx.lineWidth = 3; ctx.stroke();
            // a bubble now and then, more the hotter it is
            if (chance() < 0.015 + 0.05 * s.hot) effects.push({ kind: 'lava', x: rand(10, W - 10), y: s.y + 2, vx: rand(-25, 25), vy: -rand(90, 190 + 140 * s.hot), size: rand(2.5, 5), t: 0, dur: rand(0.4, 0.7) });
        }
        ctx.restore();
    }
    // The heat (game.js HEAT). heatGlow: a function giving the stones that are hot, [x, y, r, how hot (0 to 1), whether
    // they lie in too much heat now]: they glow red, the hotter the more, and a stone still getting hotter has a ring
    // that throbs. melt: a stone of size r at (x, y) runs down into the lava (its surface at `top`): drops of it fall,
    // a glow, steam.
    let heatOf = null;
    function heatGlow(fn) { heatOf = fn; }
    function drawHeat(t) {
        let list = [];
        try { list = heatOf(); } catch (e) {}
        ctx.save();
        for (const [x, y, r, hot, rising] of list) {
            if (hot > 0) {
                soft(puffOf('#ff6018'), x, y, r * 1.3, 0.85 * hot);
                soft(puffOf('#ffec96'), x, y, r * 0.8, 0.5 * hot * hot);
            }
            if (rising) {
                ctx.lineWidth = 2 + 2.5 * hot;
                ctx.strokeStyle = `rgba(255, ${Math.round(150 - 100 * hot)}, 40, ${0.45 + 0.4 * Math.abs(Math.sin(t * (3 + 6 * hot)))})`;
                ctx.beginPath(); ctx.arc(x, y, r + 3, 0, Math.PI * 2); ctx.stroke();
            }
        }
        ctx.restore();
    }
    function melt(x, y, r, top) {
        const n = Math.round(Math.min(26, 8 + r / 4));
        for (let i = 0; i < n; i++) {
            effects.push({ kind: 'lava', x: x + rand(-0.8, 0.8) * r, y: y + rand(-0.6, 0.8) * r, vx: rand(-40, 40), vy: rand(-90, 60), size: rand(3.5, 4 + r / 9), t: -rand(0, 0.12), dur: rand(0.45, 0.8) });
        }
        effects.push({ kind: 'flash', x, y, r: r * 1.5, t: 0, dur: 0.35 });
        for (let i = 0; i < 3; i++) effects.push({ kind: 'steam', x: x + rand(-0.6, 0.6) * r, y: Math.min(top, y + r * 0.5), r: rand(10, 14 + r / 5), t: -rand(0, 0.2), dur: rand(0.7, 1.1) });
        quake(Math.min(5, 1 + r / 30), 0.2);
    }
    function calm(y) {
        for (let i = 0; i < 9; i++) effects.push({ kind: 'steam', x: W * (i + 0.5) / 9 + rand(-14, 14), y: Math.min(H - 6, y) - rand(0, 10), r: rand(16, 30), t: -rand(0, 0.25), dur: rand(0.9, 1.4) });
        effects = effects.filter(e => e.kind !== 'praise' && e.kind !== 'word');
        effects.push({ kind: 'word', text: 'CALM', y: wordY(), cool: true, t: 0, dur: 1.1 });
    }
    function erupt(y) {
        effects.push({ kind: 'flash', x: W / 2, y, r: W * 0.75, t: 0, dur: 0.5 });
        for (let i = 0; i < 70; i++) {
            const x = rand(8, W - 8), a = rand(-0.5, 0.5);
            effects.push({ kind: 'lava', x, y: y + rand(-4, 6), vx: Math.sin(a) * rand(120, 380), vy: -rand(380, 900), size: rand(3.5, 10), t: 0, dur: rand(0.8, 1.4) });
        }
        for (let i = 0; i < 4; i++) effects.push({ kind: 'smoke', x: W * (i + 0.5) / 4, y: y - 10, r: 70, t: -i * 0.05, dur: 1.1 });
        effects = effects.filter(e => e.kind !== 'praise' && e.kind !== 'word');
        effects.push({ kind: 'word', text: 'ERUPTION!', y: wordY(), t: 0, dur: 1.3 });
        quake(13, 0.9);
    }

    // Fire and stone (game.js CLASH). clash: a big gem at (x, y) and a small one at (x2, y2) burn each other up: fire
    // at both, a flash between them, the jar shakes. dangerGlow: a function giving the gems the one in hand would
    // burn, [x, y, r], which are ringed in red.
    function clash(x, y, r, x2, y2, r2) {
        burn(x, y, r); burn(x2, y2, r2);
        effects.push({ kind: 'flash', x: (x * r2 + x2 * r) / (r + r2), y: (y * r2 + y2 * r) / (r + r2), r: r * 1.3 + 20, t: 0, dur: 0.3 });
        for (let i = 0; i < 12; i++) {
            const a = rand(0, Math.PI * 2), sp = rand(120, 380);
            effects.push({ kind: 'lava', x: x + Math.cos(a) * r * 0.5, y: y + Math.sin(a) * r * 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 140, size: rand(3, 7), t: 0, dur: rand(0.5, 0.9) });
        }
        quake(Math.min(7, 2 + r / 22), 0.3);
    }
    let dangerOf = null;
    function dangerGlow(fn) { dangerOf = fn; }
    // a cinder of size r breaking up at (x, y): black and grey bits flying, a few last sparks, a puff of smoke
    function crumble(x, y, r) {
        const n = Math.round(Math.min(22, 8 + r / 5));
        for (let i = 0; i < n; i++) {
            const a = rand(0, Math.PI * 2), d = rand(0.1, 0.9) * r, sp = rand(70, 260);
            effects.push({ kind: 'pixel', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, size: Math.round(rand(3, 8)),
                col: i % 5 === 0 ? '#ff9a3c' : i % 2 ? '#3a3440' : '#6d6675', t: 0, dur: rand(0.35, 0.6) });
        }
        effects.push({ kind: 'smoke', x, y, r: r * 0.9, t: 0, dur: 0.7 });
        quake(Math.min(5, 1.5 + r / 30), 0.2);
    }

    // The glitch (game.js GLITCH): a gem of size r breaks up into pixels at (x, y) (together: false), or comes
    // together out of them there (true): little squares in the colours of an old screen, and a square frame.
    const PIXEL_COLOURS = ['#7dfbff', '#ff4fd8', '#fff36b', '#ffffff', '#6bff8f'];
    function pixels(x, y, r, together) {
        const n = Math.round(Math.min(26, 10 + r / 4));
        for (let i = 0; i < n; i++) {
            const a = rand(0, Math.PI * 2), d = rand(0.2, 1) * r, sp = rand(60, 220), s = Math.max(3, Math.round(rand(3, 7)));
            effects.push(together
                ? { kind: 'pixel', x: x + Math.cos(a) * (d + sp * 0.3), y: y + Math.sin(a) * (d + sp * 0.3), vx: -Math.cos(a) * sp, vy: -Math.sin(a) * sp, size: s, col: PIXEL_COLOURS[i % 5], t: 0, dur: 0.3 }
                : { kind: 'pixel', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, size: s, col: PIXEL_COLOURS[i % 5], t: 0, dur: rand(0.3, 0.5) });
        }
        effects.push({ kind: 'frame', x, y, r, t: 0, dur: 0.3, together });
    }

    // The blast of a merge (game.js WAVE) at (x, y), going out as far as `reach`: a cold white flash, a bright ring
    // that grows to that size with two fainter ones behind it, and splinters of crystal flying out; the jar shakes,
    // harder for a bigger gem.
    function wave(x, y, reach, tier) {
        effects.push({ kind: 'flash', x, y, r: reach * 0.5, t: -0.06, dur: 0.26, cold: true });
        effects.push({ kind: 'surge', x, y, r: reach * 0.25, to: reach, art: waveArt('#7fe0ff'), t: -0.06, dur: 0.46, a: 0.9 });
        effects.push({ kind: 'surge', x, y, r: reach * 0.1, to: reach * 0.8, art: waveArt('#c9f4ff'), t: -0.13, dur: 0.46, a: 0.5 });
        const n = Math.min(26, 10 + tier * 2);
        for (let i = 0; i < n; i++) {
            const a = rand(0, Math.PI * 2);
            bit(artOf('shard', '#9fe6ff', '#f4fdff'), x + Math.cos(a) * 12, y + Math.sin(a) * 12, a, rand(0.45, 1) * reach, rand(9, 15) + tier * 0.8, rand(0.35, 0.65), { along: true, g: 60 * down, t: -0.06 });
        }
        quake(Math.min(11, 2.5 + tier), 0.3);
    }

    // A spark along a chain of gems (game.js WIRES): a jagged bolt through their middles (pts), which takes `secs`
    // to run from the first to the last and then fades.
    function spark(pts, secs) {
        const line = [];
        for (let i = 0; i < pts.length - 1; i++) {
            const [x1, y1] = pts[i], [x2, y2] = pts[i + 1], n = 4;
            for (let k = i ? 1 : 0; k <= n; k++) {
                const f = k / n, j = k === 0 || k === n ? 0 : 1;
                line.push([x1 + (x2 - x1) * f + rand(-8, 8) * j, y1 + (y2 - y1) * f + rand(-8, 8) * j]);
            }
        }
        effects.push({ kind: 'sparkline', pts: line, t: 0, dur: secs + 0.28, run: Math.max(0.02, secs) });
    }
    // The beat (game.js BEAT). onBeat: a short word (ON BEAT!, x2) popping at (x, y). beatGlow: a function giving
    // the gems that were let go on the beat, [x, y, r], which glow until they merge.
    function onBeat(x, y, text, sour) { effects.push({ kind: 'tag', x: Math.max(60, Math.min(W - 60, x)), y: Math.max(30, y), text, sour, t: 0, dur: 0.8 }); }   // (sour: off the beat, in dull orange)
    let glowsOf = null;
    function beatGlow(fn) { glowsOf = fn; }

    // Calling the pets (game.js CALL). calling: a ring spreading from the held pet. hop: a little dust where a pet
    // jumped, and now and then a heart over it.
    function calling(x, y, r) { effects.push({ kind: 'callring', x, y, r, t: 0, dur: 0.75 }); }
    function hop(x, y, r) {
        for (const side of [-1, 1]) {
            effects.push({ kind: 'dust', x: x + side * r * 0.35, y, vx: side * rand(25, 60), vy: -down * rand(5, 25), g: 40 * down, size: rand(3, 5), t: 0, dur: rand(0.25, 0.4) });
        }
        if (chance() < 0.3) {
            effects.push({ kind: 'piece', name: 'heart', x, y: y - down * (2 * r + 6), vx: rand(-14, 14), vy: -230, rot: rand(-0.3, 0.3), vr: 0, size: rand(13, 17), t: 0, dur: 0.7 });
        }
    }

    const NAMES = ['burst_yellow', 'burst_pink', 'ring', 'sparkle', 'star', 'heart', 'drop_orange', 'drop_red',
        'sprinkle_blue', 'sprinkle_purple', 'jellybean', 'lollipop',
        'word_combo', 'word_congratulations', 'word_levelup', 'word_timesup', ...GAME.praise.map(w => `word_${w}`),
        ...(GAME.mine ? ['word_stageclear', 'word_outofdrops'] : [])];
    const img = {};
    const fetchLater = (im, src) => { GAME.later(() => { im.src = src; }); return im; };   // (config.js)
    NAMES.forEach(n => { img[n] = fetchLater(new Image(), `assets/fx/${n}.webp`); if (n.startsWith('word_')) img[n].fetchPriority = 'low'; });
    const digit = {};
    ['x', ...'0123456789'].forEach(d => { digit[d] = fetchLater(new Image(), `assets/fx/digit_${d}.webp`); });
    const ready = i => i && i.complete && i.naturalWidth > 0;

    // Pieces that fly out of a merge, with how often each shows up
    const PIECES = [['sparkle', 3], ['star', 3], ['heart', 2], ['drop_orange', 2], ['drop_red', 2],
        ['sprinkle_blue', 2], ['sprinkle_purple', 2], ['jellybean', 1], ['lollipop', 0.4]];
    const pieceTotal = PIECES.reduce((s, p) => s + p[1], 0);
    function randomPiece() {
        let r = chance() * pieceTotal;
        return (PIECES.find(p => (r -= p[1]) < 0) || PIECES[0])[0];
    }

    // the combo ladder (config.js), matching the narrator: SWEET! JUICY! DELICIOUS! AMAZING! INCREDIBLE!
    const PRAISE = GAME.praise.map(w => `word_${w}`);

    // ---------- the sparks of a merge ----------
    // Every set throws about its own: chips of stone, splinters, bubbles, gold dust, embers... in the colours of the very
    // gem that was made (Gems.coloursOf). A spark is a small picture, drawn once for each colour and from then on only put
    // in its place. There are never more than MOST: when many fly already a merge throws fewer, so a long chain stays
    // clear to the eye and a cheap phone keeps up.
    // bits: its sparks; g: how they fall, the way its gems do (below 0: they rise); far: how far they go; turn: they
    // tumble; along: they point the way they fly; ring: the corners of its ring (none: round)
    const MOST = 150;
    const KINDS = {
        rocks: { bits: ['chip', 'chip', 'chip', 'dust'], g: 420, turn: 9 },
        crystal: { bits: ['shard', 'shard', 'shard', 'dust'], g: 60, along: true, far: 1.2 },
        ocean: { bits: ['bubble', 'bubble', 'bubble', 'drop'], g: -230 },
        royal: { bits: ['dust', 'glint', 'dust'], g: 130, tint: ['#ffd75e', '#fff3b8'] },
        cosmic: { bits: ['glint', 'dust', 'dust'], g: 70 },
        volcano: { bits: ['ember', 'ember', 'ember', 'chip'], g: -240, turn: 5, tint: ['#ff8a2a', '#ffe08a'] },
        pixel: { bits: ['square'], g: 380, snap: 3, ring: 4 },
        odd: { bits: ['blob'], g: 480 },
        cyber: { bits: ['square', 'dust'], g: 0, traces: true, ring: 6 },
        neon: { bits: ['streak'], g: 0, along: true, far: 1.25 },
        pets: { bits: ['heart', 'puff', 'puff'], g: -45, turn: 1.2 },
        atoms: { bits: ['dot', 'dust'], g: 0, orbit: true }
    };
    const see = (c, a) => c[0] === '#' ? `rgba(${parseInt(c.slice(1, 3), 16)}, ${parseInt(c.slice(3, 5), 16)}, ${parseInt(c.slice(5, 7), 16)}, ${a})` : c.replace('hsl(', 'hsla(').replace(')', `, ${a})`);
    const shape = (x, pts) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); };
    const orb = (x, r, stops) => { const g = x.createRadialGradient(24, 24, 0, 24, 24, r); stops.forEach(([at, c]) => g.addColorStop(at, c)); x.fillStyle = g; x.fillRect(0, 0, 48, 48); };
    const star4 = (x, r, in_) => { x.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? in_ : r; x.lineTo(24 + Math.cos(a) * q, 24 + Math.sin(a) * q); } x.closePath(); };
    const ART = {   // (each on 48 x 48, in a colour c and a lighter one d)
        chip(x, c, d) { shape(x, [[7, 21], [21, 6], [41, 15], [37, 36], [15, 42]]); x.fillStyle = c; x.fill(); shape(x, [[7, 21], [21, 6], [41, 15], [23, 25]]); x.fillStyle = d; x.fill(); },
        shard(x, c, d) { shape(x, [[1, 24], [17, 15], [47, 24], [17, 33]]); x.fillStyle = c; x.fill(); shape(x, [[1, 24], [17, 15], [47, 24]]); x.fillStyle = d; x.fill(); x.fillStyle = 'rgba(255,255,255,.75)'; shape(x, [[12, 21], [18, 17], [36, 23]]); x.fill(); },
        bubble(x, c, d) {
            x.beginPath(); x.arc(24, 24, 19, 0, 7); x.fillStyle = see(d, 0.24); x.fill(); x.lineWidth = 3.4; x.strokeStyle = see(d, 0.95); x.stroke();
            x.beginPath(); x.arc(24, 24, 12.5, 3.5, 4.6); x.lineWidth = 4; x.lineCap = 'round'; x.strokeStyle = '#fff'; x.stroke();
        },
        drop(x, c, d) { x.beginPath(); x.moveTo(24, 5); x.quadraticCurveTo(41, 26, 34, 36); x.quadraticCurveTo(24, 47, 14, 36); x.quadraticCurveTo(7, 26, 24, 5); x.fillStyle = d; x.fill(); x.beginPath(); x.arc(19, 32, 4, 0, 7); x.fillStyle = '#fff'; x.fill(); },
        dust(x, c, d) { orb(x, 24, [[0, '#fff'], [0.16, see(d, 0.95)], [0.4, see(c, 0.45)], [1, see(c, 0)]]); },
        glint(x, c, d) { orb(x, 20, [[0, see(d, 0.9)], [0.5, see(c, 0.28)], [1, see(c, 0)]]); star4(x, 24, 4.2); x.fillStyle = d; x.fill(); star4(x, 15, 3); x.fillStyle = '#fff'; x.fill(); },
        ember(x, c, d) { orb(x, 22, [[0, '#fffbe0'], [0.22, see(d, 1)], [0.5, see(c, 0.75)], [1, see(c, 0)]]); },
        square(x, c, d) { x.fillStyle = c; x.fillRect(6, 6, 36, 36); x.fillStyle = d; x.fillRect(6, 6, 36, 9); x.fillRect(6, 6, 9, 36); x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(15, 33, 27, 9); x.fillRect(33, 15, 9, 27); },
        blob(x, c, d) { x.beginPath(); x.arc(24, 24, 20, 0, 7); x.fillStyle = c; x.fill(); x.beginPath(); x.ellipse(17, 15, 8, 5, -0.6, 0, 7); x.fillStyle = 'rgba(255,255,255,.8)'; x.fill(); },
        streak(x, c, d) {
            const g = x.createLinearGradient(0, 0, 48, 0); g.addColorStop(0, see(c, 0)); g.addColorStop(0.7, see(c, 0.6)); g.addColorStop(1, see(d, 0.9));
            x.fillStyle = g; x.beginPath(); x.moveTo(0, 24); x.quadraticCurveTo(38, 9, 47, 24); x.quadraticCurveTo(38, 39, 0, 24); x.fill();
            x.fillStyle = '#fff'; x.beginPath(); x.moveTo(16, 24); x.quadraticCurveTo(40, 19, 45, 24); x.quadraticCurveTo(40, 29, 16, 24); x.fill();
        },
        heart(x, c, d) { x.beginPath(); x.moveTo(24, 43); x.bezierCurveTo(-4, 22, 8, 4, 24, 15); x.bezierCurveTo(40, 4, 52, 22, 24, 43); x.fillStyle = c; x.fill(); x.beginPath(); x.ellipse(15, 17, 5, 3.4, -0.7, 0, 7); x.fillStyle = 'rgba(255,255,255,.85)'; x.fill(); },
        puff(x, c, d) { orb(x, 23, [[0, see(d, 0.9)], [0.55, see(d, 0.55)], [1, see(d, 0)]]); },
        dot(x, c, d) { orb(x, 24, [[0, see(c, 0.55)], [1, see(c, 0)]]); x.beginPath(); x.arc(24, 24, 11, 0, 7); x.fillStyle = c; x.fill(); x.beginPath(); x.arc(20.5, 20, 4.2, 0, 7); x.fillStyle = '#fff'; x.fill(); }
    };
    const arts = new Map();
    function artOf(kind, c, d) {
        const key = `${kind}|${c}|${d}`;
        let a = arts.get(key);
        if (!a) {
            if (arts.size > 220) arts.clear();
            a = document.createElement('canvas'); a.width = a.height = 48;
            ART[kind](a.getContext('2d'), c, d);
            arts.set(key, a);
        }
        return a;
    }
    // bit: one spark at (x, y) flying off at angle a, `far` px in all: it shoots out and slows down, and shrinks at the end
    let bits = [];
    function bit(art, x, y, a, far, size, dur, o) {
        if (bits.length >= MOST) return null;
        const drag = 5.2, b = { art, x, y, vx: Math.cos(a) * far * drag, vy: Math.sin(a) * far * drag, drag, g: 0, rot: 0, vr: 0, size, t: 0, dur, along: false, snap: 0, twinkle: false };
        if (o) Object.assign(b, o);
        bits.push(b);
        return b;
    }
    function drawBits(dt) {
        let n = 0;
        for (const b of bits) {
            b.t += dt;
            if (b.t >= b.dur) continue;
            bits[n++] = b;
            if (b.t < 0) continue;
            const slow = Math.exp(-b.drag * dt);
            b.vx *= slow; b.vy = b.vy * slow + b.g * dt;
            b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt;
            const k = b.t / b.dur;
            let s = b.size * (k < 0.12 ? 0.4 + 5 * k : k > 0.55 ? Math.sqrt((1 - k) / 0.45) : 1);
            if (b.twinkle) s *= 0.55 + 0.45 * Math.sin(b.t * 17 + b.rot * 9);
            ctx.globalAlpha = k > 0.75 ? (1 - k) * 4 : 1;
            if (b.snap) {   // (big pixels sit on a grid and never turn)
                const q = b.snap;
                ctx.drawImage(b.art, Math.round((b.x - s / 2) / q) * q, Math.round((b.y - s / 2) / q) * q, Math.max(q, Math.round(s / q) * q), Math.max(q, Math.round(s / q) * q));
                continue;
            }
            if (b.along || b.rot) {
                const a = b.along ? Math.atan2(b.vy, b.vx) : b.rot, long = b.along ? s * (0.7 + Math.min(1.5, Math.hypot(b.vx, b.vy) / 260)) : s, c = Math.cos(a), i = Math.sin(a);
                ctx.setTransform(K * c, K * i, -K * i, K * c, X + K * b.x, Y + K * b.y);
                ctx.drawImage(b.art, -long / 2, -s / 2, long, s);
                ctx.setTransform(K, 0, 0, K, X, Y);
            } else ctx.drawImage(b.art, b.x - s / 2, b.y - s / 2, s, s);
        }
        bits.length = n;
        ctx.globalAlpha = 1;
    }

    // a wave of light: a soft ring, drawn once for each colour
    const waves = new Map();
    function waveArt(c) {
        let a = waves.get(c);
        if (!a) {
            if (waves.size > 24) waves.clear();
            a = document.createElement('canvas'); a.width = a.height = 256;
            const x = a.getContext('2d'), g = x.createRadialGradient(128, 128, 70, 128, 128, 127);
            g.addColorStop(0, see(c, 0)); g.addColorStop(0.55, see(c, 0.16)); g.addColorStop(0.84, see(c, 0.75)); g.addColorStop(0.9, 'rgba(255,255,255,.95)'); g.addColorStop(0.95, see(c, 0.5)); g.addColorStop(1, see(c, 0));
            x.fillStyle = g; x.fillRect(0, 0, 256, 256);
            waves.set(c, a);
        }
        return a;
    }

    // Two gems became one at (x, y): r its size, combo the merges in a row so far (0: made some other way: a star, a
    // zap...). What is shown grows with its level: 2 to 4 quick and light, 5 to 7 richer, 8 and 9 a small event with rays
    // of light and a kick of the jar, 10 and up the greatest thing there is, with the gem's name.
    // opt.tier: its level (counted from 0; found from its size when it is not given); opt.made: the new gem itself
    // Fever (game.js): every merge is worth double and bursts in gold. It lasts, so it is gold, not louder: no more
    // sparks and no bigger ones than at any other time.
    const inFever = () => typeof feverLeft === 'function' && feverLeft() > 0;
    const GOLD = ['hsl(43, 100%, 60%)', 'hsl(48, 100%, 86%)', 'hsl(34, 100%, 58%)', 'hsl(51, 100%, 68%)'];
    const own = () => typeof SKIN !== 'undefined' && !!SKIN;   // (the fruit game keeps its juicy splash: juice, below)
    function tierOf(r) { let t = 0; TIERS.forEach((q, i) => { if (Math.abs(q - r) < Math.abs(TIERS[t] - r)) t = i; }); return t; }
    function merge(x, y, r, combo, opt = {}) {
        if (!own()) { juice(x, y, r, combo); if (combo >= 2) comboLabel(x, y, r, combo); return; }
        const tier = opt.tier === undefined ? tierOf(r) : opt.tier, big = tier >= 9 ? 3 : tier >= 7 ? 2 : tier >= 4 ? 1 : 0;
        const gold = inFever(), set = KINDS[SKIN.id] || KINDS.rocks, calm = Gems.calm(), now = gold ? GOLD : Gems.coloursOf(SPRITES[tier]), was = Gems.coloursOf(SPRITES[gold ? tier : Math.max(0, tier - 1)]);
        const free = Math.max(0.3, 1 - bits.length / MOST) * (calm ? 0.5 : 1), n = Math.round(([7, 12, 20, 32][big] + Math.min(4, combo / 2)) * free);
        const reach = [[24, 58], [34, 92], [50, 145], [70, 220]][big], life = [[0.36, 0.56], [0.45, 0.75], [0.6, 1.05], [0.8, 1.5]][big], size = [[13, 19], [14, 23], [15, 27], [16, 31]][big];
        const g = set.g * down, turned = rand(0, 6.3);
        for (let i = 0; i < n; i++) {
            const a = turned + (i + rand(-0.35, 0.35)) * Math.PI * 2 / n, kind = gold && i % 2 && !set.snap ? (i % 4 === 1 ? 'glint' : 'dust') : set.bits[Math.floor(rand(0, set.bits.length))], from = i % 4 === 3 ? was : now;
            const c = set.tint && i % 3 && !gold ? set.tint : i % 2 ? [from[0], from[1]] : [from[2], from[1]], d = r * rand(0.72, 0.98);
            const soft = kind === 'dust' || kind === 'puff' || kind === 'ember' || kind === 'dot';
            bit(artOf(kind, c[0], c[1]), x + Math.cos(a) * d, y + Math.sin(a) * d, a, rand(reach[0], reach[1]) * (set.far || 1), rand(size[0], size[1]) * (soft ? 1.35 : 1), rand(life[0], life[1]),
                { g: g * rand(0.7, 1.2), rot: set.along || set.snap ? 0 : rand(0, 6.3), vr: set.turn ? rand(-set.turn, set.turn) : 0, along: !!set.along && !soft, snap: set.snap || 0, twinkle: kind === 'glint' });
        }
        if (!set.snap && !calm) for (let i = 0, m = Math.round([6, 8, 12, 16][big] * free); i < m; i++) {   // (short dashes of light, gone at once: they make it crisp)
            const a = turned + (i + rand(0.2, 0.8)) * Math.PI * 2 / m;
            bit(artOf('streak', now[0], '#ffffff'), x + Math.cos(a) * r * 1.02, y + Math.sin(a) * r * 1.02, a, 22 + r * 0.3 + big * 14, 6 + big * 1.6, 0.2 + big * 0.05, { along: true, drag: 9 });
        }
        // stars of light that wink round it for a moment
        for (let i = 0, m = Math.round([0, 3, 8, 16][big] * free); i < m; i++) {
            const a = rand(0, 6.3), d = r * rand(0.5, 1.15) + rand(0, 14);
            bit(artOf('glint', now[0], '#ffffff'), x + Math.cos(a) * d, y + Math.sin(a) * d, a, rand(2, 10), rand(14, 22) + big * 3, rand(0.28, 0.5), { t: -rand(0.04, 0.18 + big * 0.2), rot: rand(0, 1.5) });
        }
        effects.push({ kind: 'round', x, y, r: r * 0.94, to: r * 1.28 + 14 + big * 10, w: 3.6 + big, col: now[1], corners: set.ring, t: 0, dur: 0.26 + big * 0.06 });
        if (big && !calm) effects.push({ kind: 'surge', x, y, r: r * 0.8, to: r * 1.5 + 30 + big * 34, art: waveArt(now[0]), t: -0.03, dur: 0.34 + big * 0.1, a: 0.5 + big * 0.14 });
        if (big === 3 && !calm) effects.push({ kind: 'surge', x, y, r: r * 0.8, to: r * 2 + 170, art: waveArt(now[1]), t: -0.16, dur: 0.75, a: 0.6 });
        if (set.traces) traces(x, y, r, now, 3 + big * 2);
        if (set.orbit) effects.push({ kind: 'orbit', x, y, r: r * 1.12 + 6, art: artOf('dot', now[2], '#ffffff'), n: 3 + big, turn: rand(0, 3), t: 0, dur: 0.6 + big * 0.12, made: opt.made });
        if (big >= 2) great(x, y, r, tier, big, opt.made);
        if (combo >= 2) comboLabel(x, y, r, combo);
    }
    // the great ones: light behind it, a kick of the jar, and from level 10 on its name
    function great(x, y, r, tier, big, made) {
        const cols = Gems.coloursOf(SPRITES[tier]);
        if (made) Gems.shineOut(made, big === 3 ? 1.9 : 1.15, big === 3 ? 2.5 : 2.1);
        punch(big === 3 ? 0.95 : 0.5);
        if (big < 3) return;
        for (let i = 0; i < 18; i++) bit(artOf(i % 3 ? 'dust' : 'glint', i % 2 ? '#ffd75e' : cols[0], '#fff6d0'), x + rand(-1.5, 1.5) * r, y - rand(0.4, 1.6) * r, rand(0, 6.3), rand(4, 16), rand(9, 16), rand(1, 1.8),
            { t: -rand(0.1, 0.6), g: 26 * down, drag: 0.8, twinkle: true, rot: rand(0.1, 3) });
        title(gemName(tier), tier, y, r);
    }
    // The Rainbow gem has lifted a gem: rings of light in every colour, and rays of them behind the new gem
    function rainbow(what, tier, x, y) {
        if (what === 'next') { if (typeof RAINBOW !== 'undefined' && RAINBOW) Gems.expect('rainbow', RAINBOW.frames, RAINBOW.size); return; }
        if (what !== 'merge') return;
        const r = TIERS[tier], calm = Gems.calm(), made = Gems.last(), n = calm ? 8 : 24, ring = Gems.wheel('ring', [[0, 0], [0.6, 0], [0.8, 0.35], [0.9, 1], [0.95, 0.8], [1, 0]]), turned = rand(0, 6.3);
        effects.push({ kind: 'surge', x, y, r: r * 0.7, to: r * 1.5 + 90, art: ring, t: -0.07, dur: 0.75, a: 1, spin: 1.8 });
        if (!calm) effects.push({ kind: 'surge', x, y, r: r * 0.7, to: r * 1.9 + 190, art: ring, t: -0.2, dur: 0.95, a: 0.75, spin: -1.4 });
        for (let i = 0; i < n; i++) {
            const a = turned + (i + rand(-0.3, 0.3)) * Math.PI * 2 / n, h = Math.round(i * 24 / n) * 15;
            bit(artOf(i % 2 ? 'glint' : 'streak', `hsl(${h}, 100%, 62%)`, `hsl(${h}, 100%, 88%)`), x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9, a, rand(60, 165), rand(14, 24), rand(0.6, 1.1), { t: -0.07, along: i % 2 === 0, twinkle: i % 2 === 1, rot: i % 2 ? rand(0.1, 3) : 0, g: 40 * down });
        }
        if (made && !calm) Gems.shineOut(made, 1.5, 2.6, 'rainbow');
        punch(0.4);
        if (typeof slowMo === 'function') slowMo(0.4, 260);
    }
    // the circuit board: lines that run out from the gem, turn a corner and end in a dot (Tech and Cyber)
    function traces(x, y, r, cols, n) {
        const turned = Math.floor(rand(0, 8));
        for (let i = 0; i < n; i++) {
            const a = (turned + Math.round(i * 8 / n)) * Math.PI / 4, out = rand(14, 26) + r * 0.2, side = i % 2 ? 1 : -1, q = a + side * Math.PI / 4, more = rand(12, 30) + r * 0.15;
            const x1 = x + Math.cos(a) * r * 0.95, y1 = y + Math.sin(a) * r * 0.95, x2 = x1 + Math.cos(a) * out, y2 = y1 + Math.sin(a) * out;
            effects.push({ kind: 'trace', pts: [x1, y1, x2, y2, x2 + Math.cos(q) * more, y2 + Math.sin(q) * more], len: [out, more], col: cols[i % 3 === 2 ? 2 : 0], t: -i * 0.012, dur: 0.45 });
        }
    }
    // a gem's name: the set's own (game.js names), else from its picture (assets/royal/10_black_opal.webp)
    function gemName(tier) {
        const names = typeof KIND !== 'undefined' && KIND.names;
        if (names && names[tier]) return String(names[tier]).toUpperCase();
        return SPRITES[tier].replace(/^.*\/\d*_?|\.\w+$/g, '').replace(/_/g, ' ').replace(/\b(cat|dragon)s /g, "$1's ").toUpperCase();
    }
    function title(text, tier, y, r) {
        const cols = Gems.coloursOf(SPRITES[tier]), name = `gem${tier}`, m = /hsl\((-?\d+)/.exec(cols[0]);
        Letters.look(name, ['#ffffff', cols[1], cols[0]], m ? `hsl(${m[1]}, 70%, 13%)` : '#22133f');
        effects = effects.filter(e => e.kind !== 'title');
        const wide = t => Letters.width(t, 50, name), room = W - 40;
        let lines = [text];
        if (wide(text) > room && text.includes(' ')) {   // (cut at the space nearest the middle)
            const cut = [...text].map((c, i) => c === ' ' ? i : -1).filter(i => i > 0).sort((p, q) => Math.abs(p - text.length / 2) - Math.abs(q - text.length / 2))[0];
            lines = [text.slice(0, cut), text.slice(cut + 1)];
        }
        const size = Math.min(50, ...lines.map(l => 50 * room / wide(l))), tall = (lines.length - 1) * size * 0.46, up = y - r - 24 - tall - size * 0.4;
        // (over the gem when there is room for it, else under it, else on its lower half)
        const at = up - tall > 46 ? up : y + r + 30 + tall < H - 24 ? y + r + 30 + tall : Math.min(H - 34 - tall, y + r * 0.55);
        effects.push({ kind: 'title', lines, look: name, size, tall, y: at, half: Math.max(...lines.map(wide)) * size / 100, t: -0.1, dur: 2, off: 0 });
    }

    let canvas, ctx, effects = [], last = performance.now(), pace = 1, drawn = false;
    // (chance of its own: what is drawn takes nothing from the game's)
    let dice = 123456789;
    const chance = () => { dice ^= dice << 13; dice ^= dice >>> 17; dice ^= dice << 5; return (dice >>> 0) / 4294967296; };
    const rand = (a, b) => a + chance() * (b - a);
    const easeOutBack = t => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
    const easeOut = t => 1 - (1 - t) * (1 - t) * (1 - t);
    // springy pop: overshoots, wobbles and settles at 1
    const elastic = t => t >= 1 ? 1 : 1 - Math.pow(2, -9 * t) * Math.cos(t * 16);

    // One canvas lies over the jar and over the score above it, so the points can fly from a merge to the score; what
    // happens in the jar stays inside its walls. K: its pixels for each px of the game; (X, Y): the jar's corner on it;
    // (goalX, goalY): the score, in the jar's own px. All this is read when the page changes, never while drawing.
    let boardEl = null, scoreEl = null, K = 1, X = 0, Y = 0, goalX = W / 2, goalY = -40;
    function init(board) {
        boardEl = board;
        scoreEl = document.getElementById('score-val');
        canvas = document.createElement('canvas');
        canvas.className = 'fx-over';
        document.body.appendChild(canvas);
        ctx = canvas.getContext('2d');
        place();
        window.addEventListener('resize', place);
        Sharp.onChange(place);
        if (window.ResizeObserver) { const seen = new ResizeObserver(place); [board, scoreEl, board.parentElement].forEach(el => el && seen.observe(el)); }
        if (typeof onGame === 'function') { onGame('pickup', () => { if (performance.now() - placedAt > 4000) place(); }); onGame('restart', clear); onGame('rainbow', rainbow); onGame('fever', on => { if (on) fevered(); }); }
        requestAnimationFrame(loop);
        // a new game in the same page (game.js newGame): nothing of the one before is left in the air
        onGame('restart', () => { effects = []; if (shake) { shake = null; boardEl.style.transform = ''; } if (sea) sea.ripples = []; trailsBy.clear(); trailTick = seatsWas = seatFlash = 0; });
    }
    let placedAt = 0, placeLater = false;
    function place() {
        if (!boardEl || !boardEl.clientWidth) return;   // (not when it is not on the page)
        placeLater = !!shake;                           // (nor while it shakes: when that is over. The phone may have been turned just then)
        if (shake) return;
        placedAt = performance.now();
        const b = boardEl.getBoundingClientRect(), s = scoreEl && scoreEl.offsetWidth ? scoreEl.getBoundingClientRect() : null, dpr = Sharp.ratio();
        const x0 = b.left + boardEl.clientLeft, y0 = b.top + boardEl.clientTop, one = boardEl.clientWidth / W;   // (one: css px for each px of the game)
        // (the score swells while it counts, its middle stays: were its swollen edge taken, this canvas would get another size
        // with nearly every merge, and a canvas that gets another size is empty for a frame)
        const left = Math.max(0, Math.floor(b.left - 14)), top = Math.max(0, Math.floor((s ? Math.min((s.top + s.bottom - scoreEl.offsetHeight) / 2 + 0.01, b.top) : b.top) - 14));
        const w = Math.ceil(Math.min(window.innerWidth, b.right + 14) - left), h = Math.ceil(b.bottom - top);
        canvas.style.left = `${left}px`; canvas.style.top = `${top}px`; canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
        const pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(h * dpr));
        if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
        K = one * dpr; X = (x0 - left) * dpr; Y = (y0 - top) * dpr;
        if (s) { goalX = ((s.left + s.right) / 2 - x0) / one; goalY = ((s.top + s.bottom) / 2 - y0) / one; }
    }
    // a new game in the same page: nothing of the old one is left in the air
    function clear() {
        effects = []; bits.length = 0; flights.length = 0; owed = 0; papers.length = 0; shake = null; pace = 1;
        if (boardEl) boardEl.style.transform = '';
        if (placeLater) place();
    }

    // draw an image centred at (x, y) with its larger side `size` px
    function draw(im, x, y, size, rot = 0, alpha = 1) {
        if (!ready(im) || alpha <= 0) return;
        const k = size / Math.max(im.naturalWidth, im.naturalHeight);
        const w = im.naturalWidth * k, h = im.naturalHeight * k;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(x, y); ctx.rotate(rot);
        ctx.drawImage(im, -w / 2, -h / 2, w, h);
        ctx.restore();
    }
    // a soft round picture (a glow, a puff, smoke), its middle at (x, y) and r its size
    function soft(art, x, y, r, alpha) {
        if (alpha <= 0 || r <= 0) return;
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.drawImage(art, x - r, y - r, r * 2, r * 2);
        ctx.globalAlpha = 1;
    }
    const flashArt = {};
    function flashOf(kind) {   // the flash of a blast: fire, or the cold white of a crystal's
        if (!flashArt[kind]) {
            const c = flashArt[kind] = document.createElement('canvas'); c.width = c.height = 128;
            const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
            const [a, b, d] = kind === 'cold' ? ['255, 255, 255', '150, 228, 255', '90, 170, 255'] : ['255, 252, 220', '255, 176, 60', '255, 90, 20'];
            g.addColorStop(0, `rgba(${a}, 0.98)`); g.addColorStop(0.32, `rgba(${b}, 0.72)`); g.addColorStop(0.7, `rgba(${d}, 0.22)`); g.addColorStop(1, `rgba(${d}, 0)`);
            x.fillStyle = g; x.fillRect(0, 0, 128, 128);
        }
        return flashArt[kind];
    }
    const puffOf = c => artOf('puff', c, c);

    // ---------- the points ----------
    // The number pops up over the gem that was made, bigger for more, and flies to the score, which counts it when it
    // gets there and not before (flying: how many points are still on their way; scored: what the game does then).
    let flights = [], onScored = null;
    const scored = fn => { onScored = fn; };
    let owed = 0;   // (points of gems that are still rushing together)
    const owe = n => { owed += n; };
    const flying = () => { let n = owed; for (const f of flights) n += f.n; return n; };
    // In a chain a lot is said at once, so every text gets a place of its own: the big word is in the middle, one at a
    // time, and a number stands where nothing is written yet, over its gem or beside it. written: what is there now,
    // as [middle x, middle y, half its width, half its height] (a great gem's name also: half the width of its letters)
    function written(but) {   // (but: this one is not asked for)
        const list = [];
        for (const e of effects) {
            if (e.t > e.dur - 0.15 || e === but) continue;
            if (e.kind === 'word') list.push([W / 2, e.y, Letters.width(e.text, e.size) / 2, e.size * 0.5]);
            else if (e.kind === 'praise') { const i = img[e.name], w = Math.min(e.size, W - 30); list.push([e.x, e.y + (e.low || 0), w / 2, i && i.width ? w * i.height / i.width / 2 : 40]); }
            else if (e.kind === 'title') list.push([W / 2, e.y, W / 2 - 40, e.tall + e.size * 0.5, e.half]);
            else if (e.kind === 'combo') list.push([e.tx, e.ty + clearOfWord(e, e.ty, 66), Letters.width(e.text, e.size, 'cool') / 2 + 6, e.size * 0.62]);
            else if (e.kind === 'guest') list.push(...e.boxes);
        }
        for (const f of flights) if (f.t < f.hold) list.push([f.x, f.y, f.half, f.size * 0.5]);
        list.push(...notes());
        return list;
    }
    // The game's own messages (game.js showToast, the first game's lesson, the card with the missions) are words over the jar
    // as well, and points and combo keep clear of them: the places of those that are up, looked at now and then
    let notesAt = -1e9, notesUp = [];
    function notes() {
        const now = performance.now();
        if (now - notesAt < 200) return notesUp;
        notesAt = now;
        const up = [now < toastUntil && toastEl, ...document.querySelectorAll('#lesson.on, #mission-card.mi-on')].filter(Boolean);
        if (!up.length || !boardEl.offsetWidth) return notesUp = [];   // (no width: the jar is not on the screen)
        const b = boardEl.getBoundingClientRect(), k = W / b.width, kk = W / boardEl.offsetWidth / 2;   // (their full size, also while they are popping up)
        return notesUp = up.map(e => { const r = e.getBoundingClientRect(); return Object.assign([(r.left + r.width / 2 - b.left) * k, (r.top + r.height / 2 - b.top) * k, e.offsetWidth * kk, e.offsetHeight * kk], { card: e.id === 'mission-card' }); });
    }
    // where a big word pops up: in the middle of the jar, or beside the card with the missions as long as that lies there
    const wordAt = () => wordY() - (notes().some(b => b.card && Math.abs(b[1] - wordY()) < b[3] + 40) ? down * 84 : 0);
    // how far a label at y has to move so that it is `need` px from the big word in the middle of the jar
    // (and the combo from a message as well: it goes to the other side of the big word then)
    function clearOfWord(e, y, need) {
        const big = effects.find(p => p.kind === 'word' && p !== e) || effects.find(p => p.kind === 'praise' && p !== e), at = big ? big.y : 0;
        let to = big && Math.abs(y - at) < need ? (y < at ? at - need : at + need) : y;
        if (e.kind === 'combo') for (const [bx, by, bw, bh] of notes())
            if (Math.abs(to - by) < bh + e.size * 0.6 && Math.abs(e.tx - bx) < bw + Letters.width(e.text, e.size, 'cool') / 2) {
                to = by + down * (bh + e.size * 0.8);
                if (big && Math.abs(to - at) < need) to = at + down * need;
            }
        return to - y;
    }
    function placeFor(x, y, r, half, tall) {
        const list = written(), side = r + half + 2, up = y - r - tall * 0.85;
        let best = null, least = Infinity;
        [[x, up], [x + side, y - r * 0.35], [x - side, y - r * 0.35], [x, up - tall * 2 - 4], [x + side * 0.8, up], [x - side * 0.8, up], [x, y + r + tall]].forEach(([px, py], i) => {
            px = Math.max(half, Math.min(W - half, px)); py = Math.max(tall + 4, Math.min(H - tall - 4, py));
            let over = i * 60;   // (the first places are the better ones)
            for (const [bx, by, bw, bh] of list) over += Math.max(0, half + bw - Math.abs(px - bx)) * Math.max(0, tall + bh - Math.abs(py - by));
            over += 2 * Math.max(0, half + r * 0.7 - Math.abs(px - x)) * Math.max(0, tall + r * 0.7 - Math.abs(py - y));   // (never on the new gem itself)
            if (over < least) { least = over; best = [px, py]; }
        });
        return best;
    }
    // times: they are worth this many times as much: "+60" and a small x2; in gold in Fever (gold), else in ice blue (on the beat)
    function points(x, y, n, r = 0, times = 1, gold = times > 1) {
        owed = Math.max(0, owed - n);
        if (n <= 0) return;
        const big = Math.max(0, Math.min(1, (Math.log10(Math.max(1, n)) - 1.5) / 2.3)), size = 21 + 25 * big, text = times > 1 ? `+${n / times}x${times}` : `+${n}`;   // (30 points: 0, 6000: 1)
        const half = Letters.width(text, size) / 2 + 4, hang = flights.filter(f => f.t < f.hold);
        while (hang.length > 2) { const f = hang.shift(); f.t = f.hold; }   // (three at a time: the ones before are off to the score)
        const [px, py] = placeFor(x, y, r, half, size * 0.5);
        flights.push({ text, n, half, x: px, y: py, size, big, look: gold || n >= 1000 ? 'gold' : times > 1 ? 'cool' : n >= 300 ? 'warm' : 'white', x2: times > 1 ? text.indexOf('x') : -1,
            t: -0.03, hold: Gems.calm() ? 0.5 : (hang.length ? 0.28 : 0.36) + 0.28 * big, fly: 0.34, side: (px < W / 2 ? 1 : -1) * rand(14, 46) });
        if (flights.length > 14) arrive(flights.shift());   // (never a crowd of them)
    }
    function arrive(f) {
        if (!Gems.calm()) effects.push({ kind: 'ping', x: goalX, y: goalY, r: 26 + 40 * f.big, col: f.look === 'white' ? '#ffffff' : '#ffd75e', t: 0, dur: 0.3 });
        if (onScored) onScored(f.n, f.big);
    }
    // hang: those that hang by their gem, drawn over everything; the others are on their way, behind the words
    function drawPoints(dt, hang) {
        for (let i = 0; i < flights.length; i++) {
            const f = flights[i];
            f.t += dt;
            if (f.t < 0 || f.t < f.hold !== hang) continue;
            const q = (f.t - f.hold) / f.fly;
            if (q >= 1) { flights.splice(i--, 1); arrive(f); continue; }
            let x = f.x, y = f.y - 9 * easeOut(Math.min(1, f.t / f.hold)), s = f.size * (f.t < 0.2 ? easeOutBack(Math.min(1, f.t / 0.2)) * (0.35 + 0.65 * Math.min(1, f.t / 0.1)) : 1), a = 1;
            if (q > 0) {
                if (Gems.calm()) a = 1 - q;   // (less motion: it fades where it is)
                else {
                    const e = q * q * (1.6 - 0.6 * q), u = 1 - e, mx = (x + goalX) / 2 + f.side, my = Math.max(goalY, y) - 30 * u;
                    x = u * u * x + 2 * u * e * mx + e * e * goalX; y = u * u * y + 2 * u * e * my + e * e * goalY;
                    s *= 1 - 0.42 * e; a = q > 0.8 ? 1 - (q - 0.8) * 3 : 1;
                }
            }
            ctx.globalAlpha = a;
            // (the x2 is stamped on it a moment later)
            if (f.x2 < 0) Letters.draw(ctx, K, f.text, x, y, s, f.look);
            else Letters.draw(ctx, K, f.text, x + s * 0.15, y, s, f.look, i => i < f.x2 ? [1, 0, 0] : [f.t < 0.1 ? 0 : 0.7 + Math.max(0, 1 - (f.t - 0.1) * 7), s * (i === f.x2 ? -0.06 : -0.22), -s * 0.17]);
        }
        ctx.globalAlpha = 1;
    }

    // The combo: one label that goes along with a chain, gliding from each merge to the next and counting up, so a fast
    // chain never leaves a heap of them. Small and cool at first, warm from 5 on, burning from 10.
    function comboLabel(x, y, r, count) {
        const heat = count >= 10 ? 2 : count >= 5 ? 1 : 0, size = [17, 21, 26][heat] + Math.min(4, count * 0.3), text = `COMBO x${count}`;
        const half = Letters.width(text, size, 'cool') / 2 + 16, up = y - r - 64, tx = Math.max(half, Math.min(W - half, x)), ty = up > 26 ? up : Math.min(H - 30, y + r + 26);
        const e = effects.find(q => q.kind === 'combo');
        for (const f of flights) if (f.t < f.hold && Math.abs(f.x - tx) < f.half + half && Math.abs(f.y - ty) < size) f.t = f.hold;   // (a number that is there is off to the score)
        if (e && e.dur - e.t > 0.12) Object.assign(e, { text, heat, size, tx, ty, hit: 0, t: Math.min(e.t, 0.4), dur: 0.95 + heat * 0.15 });
        else effects.push({ kind: 'combo', text, heat, size, x: tx, y: ty, tx, ty, hit: 0, t: -0.05, dur: 0.95 + heat * 0.15, off: 0, next: 0 });
    }

    // ---------- what the game calls ----------

    // The fruit game's splash: juice, sprinkles and sweets
    function juice(x, y, r, combo) {
        const big = Math.min(1, r / 120);
        effects.push({ kind: 'burst', x, y, size: r * 2.6, t: 0, dur: 0.45, name: chance() < 0.5 ? 'burst_yellow' : 'burst_pink', rot: rand(0, 6.3) });
        effects.push({ kind: 'ring', x, y, size: r * 2.2, t: 0, dur: 0.55 });
        const n = Math.min(26, 7 + Math.round(big * 6) + combo * 2);
        for (let i = 0; i < n; i++) {
            const a = rand(0, Math.PI * 2), sp = rand(140, 320) * (0.7 + big * 0.6);
            effects.push({
                kind: 'piece', name: randomPiece(), x: x + Math.cos(a) * r * 0.4, y: y + Math.sin(a) * r * 0.4,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, rot: rand(0, 6.3), vr: rand(-8, 8),
                size: rand(16, 28) * (0.8 + big * 0.5), t: 0, dur: rand(0.7, 1.1)
            });
        }
    }

    // light and gold dust thrown out from behind a word in the middle of the jar
    function cheer(y, n) {
        if (!own()) {
            for (let i = 0; i < n; i++) {
                const a = rand(0, Math.PI * 2), sp = rand(160, 310);
                effects.push({ kind: 'piece', name: ['sparkle', 'star', 'heart'][i % 3], x: W / 2, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, rot: rand(0, 6.3), vr: rand(-6, 6), size: rand(18, 30), t: 0, dur: rand(0.8, 1.25) });
            }
            return;
        }
        effects.push({ kind: 'surge', x: W / 2, y, r: 60, to: 230, art: waveArt('#ffd75e'), t: 0, dur: 0.5, a: 0.5 });
        for (let i = 0; i < n; i++) {
            const a = rand(0, 6.3), c = i % 3 ? '#ffd75e' : '#8fe6ff';
            bit(artOf(i % 2 ? 'glint' : 'dust', c, '#fffbe6'), W / 2 + Math.cos(a) * 100, y + Math.sin(a) * 26, a, rand(40, 150), rand(12, 24), rand(0.6, 1.15), { g: 60 * down, twinkle: i % 2 === 1, rot: rand(0.1, 3) });
        }
    }
    // Praise word for a long combo: 0 = the first word of the ladder (SWEET!) and up; bigger words for
    // higher steps. big = CONGRATULATIONS! for the biggest item
    function praise(level, big = false) {
        if (!big && effects.some(e => e.kind === 'word' && e.look === 'gold' && e.dur - e.t > 0.25)) return;   // (FEVER! says it already)
        const name = big ? 'word_congratulations' : PRAISE[Math.min(level, PRAISE.length - 1)];
        effects = effects.filter(e => e.kind !== 'praise');   // one at a time
        const y = big ? wordY() : wordAt();
        effects.push({ kind: 'praise', name, x: W / 2, y, size: big ? W - 40 : 200 + GAME.strength(level) * 45, big, t: 0, dur: big ? 2.2 : 1.35 });
        cheer(y, big ? 40 : 14 + level * 3);
        if (big) confetti(60);
    }

    // Any word art from assets/fx (LEVEL UP!, TIME'S UP!), popped in the middle like the biggest praise
    function banner(name) {
        if (!img[name]) { img[name] = new Image(); img[name].src = `assets/fx/${name}.webp`; }
        effects = effects.filter(e => e.kind !== 'praise');
        const y = wordY();
        effects.push({ kind: 'praise', name, x: W / 2, y, size: W - 60, big: true, t: 0, dur: 2.0 });
        cheer(y, 30);
    }

    // Zap booster: a lightning bolt from the top of the board down to the gem, then a burst where it was
    function zap(x, y, r) {
        const pts = [];
        const startX = Math.max(30, Math.min(W - 30, x + rand(-60, 60)));
        const steps = 10;
        for (let i = 0; i <= steps; i++) {
            const k = i / steps;
            const along = startX + (x - startX) * k;
            pts.push([i === steps ? x : along + rand(-22, 22) * (1 - k * 0.6), k * y]);
        }
        effects.push({ kind: 'bolt', pts, t: 0, dur: 0.42 });
        if (own()) effects.push({ kind: 'surge', x, y, r: r * 0.6, to: r * 2.2 + 30, art: waveArt('#ffe27a'), t: 0, dur: 0.4, a: 0.8 });
        else effects.push({ kind: 'ring', x, y, size: r * 3, t: 0, dur: 0.5 });
        merge(x, y, r, 0);
    }

    // Gem Mine: wood splinters flying off a crate at (x, y) (assets/mine/splinter_*.webp, or plain chips until they
    // load); broke = it broke apart, otherwise it only cracked
    const WOOD = ['#f3b65f', '#d9893a', '#a85a22', '#ecaa52'];
    const SPLINTERS = GAME.mine ? [1, 2, 3, 4, 5, 6].map(k => fetchLater(new Image(), `assets/mine/splinter_${k}.webp`)) : [];
    function splinters(x, y, size, broke) {
        const n = broke ? 14 : 6;
        for (let i = 0; i < n; i++) {
            const a = rand(0, Math.PI * 2), sp = rand(120, broke ? 360 : 210);
            effects.push({ kind: 'chip', x: x + rand(-size / 3, size / 3), y: y + rand(-size / 3, size / 3),
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 170, rot: rand(0, 6.3), vr: rand(-12, 12),
                w: rand(6, broke ? 16 : 10), h: rand(3, 6), color: WOOD[i % WOOD.length], t: 0, dur: rand(0.6, 1.05),
                im: SPLINTERS[i % (SPLINTERS.length || 1)], size: broke ? rand(18, 30) : rand(12, 19) });
        }
        for (let i = 0; i < (broke ? 7 : 3); i++) effects.push({ kind: 'dust', x: x + rand(-0.4, 0.4) * size, y: y + rand(-0.4, 0.4) * size, vx: rand(-60, 60), vy: rand(-50, 20), g: 20, size: rand(9, 16), col: '#f0d2a0', t: 0, dur: rand(0.4, 0.7) });
        if (broke) {
            effects.push({ kind: 'surge', x, y, r: size * 0.4, to: size * 1.5, art: waveArt('#ffcf7a'), t: 0, dur: 0.36, a: 0.8 });
            for (let i = 0; i < 6; i++) bit(artOf('glint', '#ffd75e', '#fff6d0'), x, y, rand(0, 6.3), rand(30, 90), rand(14, 22), rand(0.5, 0.9), { twinkle: true, rot: rand(0.1, 3) });
        }
    }

    // A gem landing (game.js): a puff of dust each side of where it touched, bigger for a heavier gem and a
    // harder landing, and for the heavy ones a short shake of the jar (not when the phone asks for less motion).
    // (x, y) is the bottom of the gem, r its size.
    const lessMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let shake = null;   // { amp: how far, t, dur, thump: the first jolt, down }
    function thud(x, y, r, tier, impact) {
        const k = Math.min(1, impact);
        if (k < 0.25) return;
        if (tier >= 1 && effects.length < 200) {
            const n = Math.round(2 + tier * 0.7 * k);
            for (let i = 0; i < n; i++) {
                const side = i % 2 ? 1 : -1;
                effects.push({ kind: 'dust', x: x + side * rand(0.1, 0.55) * r, y: y - down * rand(0, 6),
                    vx: side * rand(50, 150) * (0.6 + 0.6 * k), vy: -down * rand(8, 44) * k, g: 30 * down,
                    size: rand(8, 13) + tier * 1.7, t: 0, dur: rand(0.36, 0.62) });
            }
        }
        if (tier >= 3) quake(Math.min(7, (tier - 2) * 1.2 * k), 0.14 + tier * 0.014, k * Math.min(1, tier / 9));
    }
    function shakeStep(dt) {
        if (!shake) return;
        shake.t += dt;
        if (shake.t >= shake.dur) { shake = null; boardEl.style.transform = ''; if (placeLater) place(); return; }
        const fade = 1 - shake.t / shake.dur, a = shake.amp * fade * fade, th = shake.thump * Math.exp(-shake.t * 16);
        boardEl.style.transform = `translate3d(${(Math.sin(shake.t * 63) * a * 0.35).toFixed(2)}px, ${(Math.sin(shake.t * 89) * a * 0.8 + th * 5 * down).toFixed(2)}px, 0) scale(${(1 + th * 0.012).toFixed(4)})`;
    }
    function quake(amp, dur, thump = 0) {
        if (!boardEl || (lessMotion && lessMotion.matches)) return;
        const left = shake ? shake.amp * (1 - shake.t / shake.dur) : 0;
        if (amp > left) shake = { amp, t: 0, dur, thump };
    }

    // For every part of the game: a kick of the jar (k: 0 to 1), any short word in the middle of it (cool: ice blue,
    // else fire), and a rain of confetti
    function punch(k = 0.5) {
        const q = Math.max(0, Math.min(1, k));
        quake(1.5 + 7.5 * q, 0.2 + 0.28 * q, 0.4 + 0.9 * q);
    }
    function word(text, cool = false, dur = 1.1, look = cool ? 'cool' : 'hot') {
        effects = effects.filter(e => e.kind !== 'word');   // one at a time
        for (const e of effects) if (e.kind === 'praise' && !e.big) e.dur = Math.min(e.dur, e.t + 0.14);   // (praise that is there makes room)
        const y = wordAt();
        for (const f of flights) if (f.t < f.hold && Math.abs(f.y - y) < 50) f.t = f.hold;
        effects.push({ kind: 'word', text: String(text), look, size: Math.min(look === 'gold' ? 84 : 60, 60 * (W - 40) / Letters.width(String(text), 60)), y, t: 0, dur });
        if (own()) cheer(y, 12);
    }
    // A sign that another part of the game draws itself, over the jar and among the words, until it is over: { dur, draw(ctx,
    // K, e, k, dt), boxes: the places it takes just now, as in `written`, so that points and labels keep clear of them }.
    // speaks: is one of the big words up?
    function sign(e) { effects.push(Object.assign(e, { kind: 'guest', t: 0 })); return e; }
    const speaks = () => effects.some(e => (e.kind === 'praise' || e.kind === 'word') && e.t < e.dur - 0.12);
    function fevered() {   // (Fever starts: its name in gold, a wave of golden light behind it)
        word('FEVER!', false, 1.35, 'gold');
        const y = wordAt();
        for (let i = 0; i < 3; i++) effects.push({ kind: 'surge', x: W / 2, y, r: 40, to: 210 + i * 70, art: waveArt('#ffc93d'), t: -i * 0.11, dur: 0.7, a: 0.75 - i * 0.18 });
    }
    // paper in the colours of the set's own gems, tumbling down (a floating set: up) through the jar
    let papers = [];
    function confetti(n = 40) {
        const tiers = own() ? SPRITES.map((s, i) => Gems.coloursOf(s)[i % 2 ? 2 : 0]) : ['#ff6fa8', '#ffd75e', '#7ad7ff', '#9be86a', '#c79bff', '#ff9d5c'];
        for (let i = 0; i < n && papers.length < 130; i++) papers.push({ x: rand(0, W), y: down > 0 ? rand(-150, -8) : rand(H + 8, H + 150), vx: rand(-30, 30), vy: rand(130, 260) * down, w: rand(7, 12), h: rand(9, 15),
            rot: rand(0, 6.3), vr: rand(-3, 3), flip: rand(0, 6.3), vf: rand(6, 13), sway: rand(0, 6.3), col: tiers[i % tiers.length], t: 0, dur: rand(2, 3.4) });
    }
    function drawPapers(dt) {
        let n = 0;
        for (const p of papers) {
            p.t += dt;
            if (p.t >= p.dur || (down > 0 ? p.y > H + 20 : p.y < -20)) continue;
            papers[n++] = p;
            p.flip += p.vf * dt; p.rot += p.vr * dt;
            p.vy += (down * 120 - p.vy) * dt * 0.9;   // (paper: it soon falls no faster)
            p.x += (p.vx + 34 * Math.sin(p.t * 3 + p.sway)) * dt; p.y += p.vy * dt;
            const f = Math.cos(p.flip), left = p.dur - p.t;
            ctx.setTransform(K * Math.cos(p.rot), K * Math.sin(p.rot), -K * Math.sin(p.rot) * f, K * Math.cos(p.rot) * f, X + K * p.x, Y + K * p.y);
            ctx.globalAlpha = left < 0.4 ? left / 0.4 : 1;
            ctx.fillStyle = p.col; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            if (f < 0) { ctx.fillStyle = 'rgba(0, 0, 0, 0.22)'; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }   // (its other side is in the shade)
            else if (f > 0.85) { ctx.fillStyle = 'rgba(255, 255, 255, 0.45)'; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
        }
        papers.length = n;
        ctx.globalAlpha = 1; ctx.setTransform(K, 0, 0, K, X, Y);
    }

    // ---------- animation ----------
    // How each kind of effect looks, k: 0 (it starts) to 1 (it is over). Those in SIGNS are words: they come last, over
    // all else, and one that would lie on another moves out of its way.
    const SIGNS = { praise: 1, word: 1, title: 1, combo: 1, tag: 1, guest: 1 };
    function aside(e, y, need, dt) {   // (a label glides out of the way of the big word)
        e.off += (clearOfWord(e, y, need) - e.off) * Math.min(1, dt * 14);
        return y + e.off;
    }
    const LOOK = {
        burst(e, k) { draw(img[e.name], e.x, e.y, e.size * (0.35 + 0.75 * easeOutBack(Math.min(1, k * 1.6))), e.rot + k * 0.6, 1 - k * k); },
        ring(e, k) { draw(img.ring, e.x, e.y, e.size * (0.5 + 1.2 * Math.sqrt(k)), 0, 0.9 * (1 - k)); },
        piece(e, k, dt) {
            e.vy += 700 * dt; e.vx *= 1 - 1.2 * dt;
            e.x += e.vx * dt; e.y += e.vy * dt; e.rot += e.vr * dt;
            draw(img[e.name], e.x, e.y, e.size * Math.min(1, e.t / 0.12) * (k > 0.6 ? 1 - (k - 0.6) / 0.4 * 0.6 : 1), e.rot, k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1);
        },
        round(e, k) {   // a thin ring that opens round a gem (corners: a set of squares or circuit boards has its own)
            const q = easeOut(k), r = e.r + (e.to - e.r) * q;
            ctx.globalAlpha = 0.95 * (1 - k * k); ctx.lineWidth = e.w * (1 - 0.85 * q); ctx.strokeStyle = e.col;
            ctx.beginPath();
            if (e.corners) for (let i = 0; i <= e.corners; i++) { const a = (i + 0.5) * Math.PI * 2 / e.corners, s = r * (e.corners === 4 ? 1.2 : 1.05); ctx.lineTo(e.x + Math.cos(a) * s, e.y + Math.sin(a) * s); }
            else ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
        },
        surge(e, k) {
            const r = e.r + (e.to - e.r) * easeOut(k), a = e.a * (1 - k) * (1 - k) * 1.3;
            if (!e.spin) { soft(e.art, e.x, e.y, r, a); return; }
            ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.t * e.spin); soft(e.art, 0, 0, r, a); ctx.restore();
        },
        ping(e, k) { soft(artOf('dust', e.col, '#ffffff'), e.x, e.y, e.r * (0.6 + 0.9 * easeOut(k)), 0.75 * (1 - k)); },
        trace(e, k) {
            const p = e.pts, run = easeOut(Math.min(1, k * 1.7)), all = e.len[0] + e.len[1], at = run * all, a = k > 0.55 ? (1 - k) / 0.45 : 1;
            const q1 = Math.min(1, at / e.len[0]), q2 = Math.max(0, (at - e.len[0]) / e.len[1]);
            const hx = q2 > 0 ? p[2] + (p[4] - p[2]) * q2 : p[0] + (p[2] - p[0]) * q1, hy = q2 > 0 ? p[3] + (p[5] - p[3]) * q2 : p[1] + (p[3] - p[1]) * q1;
            ctx.beginPath(); ctx.moveTo(p[0], p[1]);
            if (q2 > 0) ctx.lineTo(p[2], p[3]);
            ctx.lineTo(hx, hy);
            ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = e.col;
            ctx.globalAlpha = 0.28 * a; ctx.lineWidth = 7; ctx.stroke();
            ctx.globalAlpha = a; ctx.lineWidth = 2.4; ctx.stroke();
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx, hy, 3.4, 0, 7); ctx.fill();
            ctx.globalAlpha = 1;
        },
        orbit(e, k) {   // the electrons of a new atom: once round it, and away
            const c = e.made && !e.made.isMerging && e.made.position || e, r = e.r * (0.9 + 0.35 * easeOut(k)), a = k > 0.6 ? (1 - k) / 0.4 : Math.min(1, k * 8);
            for (let i = 0; i < e.n; i++) {
                const tilt = e.turn + i * Math.PI / e.n, w = e.t * 11 + i * 2.1, ox = Math.cos(w) * r * 1.12, oy = Math.sin(w) * r * 0.42;
                soft(e.art, c.x + ox * Math.cos(tilt) - oy * Math.sin(tilt), c.y + ox * Math.sin(tilt) + oy * Math.cos(tilt), 9, a);
            }
        },
        combo(e, k, dt) {
            const go = Math.min(1, dt * 13);
            e.x += (e.tx - e.x) * go; e.y += (e.ty - e.y) * go; e.hit += dt;
            const y = aside(e, e.y, 66, dt), a = k > 0.75 ? (1 - k) / 0.25 : 1, at = e.text.indexOf('x'), kick = 0.42 * Math.exp(-e.hit * 11);   // (kick: the number jumps when it counts)
            if (e.heat === 2) {   // (it burns: a glow behind it, embers rising from it)
                soft(flashOf('hot'), e.x, y, e.size * 3.2, 0.32 * a * (0.8 + 0.2 * Math.sin(e.t * 31)));
                if ((e.next -= dt) < 0 && !Gems.calm()) { e.next = 0.06; bit(artOf('ember', '#ff7a2a', '#ffe08a'), e.x + rand(-1, 1) * e.size * 2.6, y + rand(-6, 8), -Math.PI / 2, rand(8, 26), rand(9, 16), rand(0.4, 0.7), { g: -70 }); }
            }
            ctx.globalAlpha = a;
            Letters.draw(ctx, K, e.text, e.x, y, e.size, ['cool', 'warm', 'hot'][e.heat], i => {
                const q = (e.t - i * 0.012) / 0.3, s = q <= 0 ? 0 : elastic(Math.min(1, q));
                return [i >= at ? s * (1.3 + kick) : s, i >= at ? e.size * 0.14 : 0, e.heat && !Gems.calm() ? Math.sin(e.t * 13 + i * 1.1) * e.heat * 0.9 : 0];
            });
            ctx.globalAlpha = 1;
        },
        title(e, k, dt) {
            if (e.t < 0) return;
            const y = aside(e, e.y, 62 + e.tall, dt), n = e.lines.join('').length, a = k > 0.82 ? (1 - k) / 0.18 : 1;
            let before = 0;
            ctx.globalAlpha = a;
            e.lines.forEach((l, j) => {
                const from = before;
                Letters.draw(ctx, K, l, W / 2, y + (j * 2 - (e.lines.length - 1)) * e.size * 0.46, e.size, e.look, i => { const q = (e.t - (from + i) * 0.34 / n) / 0.36; return [q <= 0 ? 0 : elastic(Math.min(1, q)), 0, Math.sin(e.t * 4 - (from + i) * 0.5) * 1.5]; });
                before += l.length;
            });
            ctx.globalAlpha = 1;
        },
        word(e, k) {   // letter by letter, and away the same way
            const n = e.text.length;
            Letters.draw(ctx, K, e.text, W / 2, e.y, e.size, e.look, i => {
                const q = (e.t - i * 0.22 / n) / 0.42, off = (e.t - e.dur + 0.3 - i * 0.12 / n) / 0.18;
                return [q <= 0 ? 0 : elastic(Math.min(1, q)) * (off > 0 ? Math.max(0, 1 - off) : 1), 0, Math.sin(e.t * 5 - i * 0.55) * 2.4 - Math.max(0, off) * 14, Math.sin(e.t * 4 + i) * 0.03];
            });
        },
        guest(e, k, dt) { e.draw(ctx, K, e, k, dt); ctx.globalAlpha = 1; },
        tag(e, k) {
            const s = elastic(Math.min(1, e.t / 0.35));
            ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
            Letters.draw(ctx, K, e.text, e.x, e.y - 26 * k, 26 * s, e.sour ? 'dull' : 'cool');
            ctx.globalAlpha = 1;
        },
        praise(e, k, dt) {   // (the long CONGRATULATIONS! pops with a smaller overshoot so it stays inside the board)
            const s = e.big ? easeOutBack(Math.min(1, e.t / 0.5)) : elastic(Math.min(1, e.t / 0.6));
            const w = effects.find(p => p.kind === 'word');
            e.low = (e.low || 0) + ((w ? 86 : 0) - (e.low || 0)) * (e.t < 0.03 ? 1 : Math.min(1, dt * 14));   // (never on a word like FEVER!)
            draw(img[e.name], e.x, e.y + e.low - Math.max(0, k - 0.75) * 120, Math.min(e.size, W - 30) * s, Math.sin(e.t * 5) * 0.03, k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25);
        },
        bolt(e, k) {
            const a = k < 0.55 ? (Math.sin(e.t * 95) > -0.3 ? 1 : 0.45) : 1 - (k - 0.55) / 0.45;
            line(e.pts, [[24, `rgba(255, 225, 110, ${a * 0.2})`], [12, `rgba(255, 214, 79, ${a * 0.8})`], [5, `rgba(255, 255, 255, ${a})`]]);
        },
        chip(e, k, dt) {
            e.vy += 900 * dt; e.vx *= 1 - 1.5 * dt;
            e.x += e.vx * dt; e.y += e.vy * dt; e.rot += e.vr * dt;
            const alpha = k > 0.6 ? Math.max(0, 1 - (k - 0.6) / 0.4) : 1;
            if (ready(e.im)) { draw(e.im, e.x, e.y, e.size * Math.min(1, e.t / 0.08), e.rot, alpha); return; }
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(e.x, e.y); ctx.rotate(e.rot);
            ctx.fillStyle = e.color; ctx.strokeStyle = '#4a210f'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.rect(-e.w / 2, -e.h / 2, e.w, e.h); ctx.fill(); ctx.stroke();
            ctx.restore();
        },
        dust(e, k, dt) {
            e.vx *= 1 - 3 * dt; e.vy += e.g * dt;
            e.x += e.vx * dt; e.y += e.vy * dt;
            soft(puffOf(e.col || '#efe6ff'), e.x, e.y, e.size * (0.7 + 1.1 * easeOut(k)), 0.42 * (1 - k) * Math.min(1, k * 12));
        },
        pixel(e, k, dt) {
            e.x += e.vx * dt; e.y += e.vy * dt;
            ctx.globalAlpha = Math.max(0, 1 - k * k); ctx.fillStyle = e.col;
            ctx.fillRect(Math.round(e.x - e.size / 2), Math.round(e.y - e.size / 2), e.size, e.size);   // (on whole pixels, like an old screen)
            ctx.globalAlpha = 1;
        },
        frame(e, k) {
            const s = e.r * (e.together ? 2.4 - 1.3 * k : 1.1 + 1.3 * k);
            ctx.globalAlpha = 0.85 * (1 - k); ctx.strokeStyle = e.together ? '#7dfbff' : '#ff4fd8'; ctx.lineWidth = 3;
            ctx.strokeRect(Math.round(e.x - s), Math.round(e.y - s), Math.round(2 * s), Math.round(2 * s));
            ctx.globalAlpha = 1;
        },
        sparkline(e) {
            const run = Math.min(1, e.t / e.run), fade = e.t <= e.run ? 1 : Math.max(0, 1 - (e.t - e.run) / (e.dur - e.run));
            const upTo = run * (e.pts.length - 1), whole = Math.floor(upTo), part = upTo - whole, pts = e.pts.slice(0, whole + 1);
            if (whole < e.pts.length - 1) pts.push([e.pts[whole][0] + (e.pts[whole + 1][0] - e.pts[whole][0]) * part, e.pts[whole][1] + (e.pts[whole + 1][1] - e.pts[whole][1]) * part]);
            line(pts, [[20, `rgba(80, 230, 255, ${0.16 * fade})`], [9, `rgba(70, 210, 255, ${0.7 * fade})`], [3.2, `rgba(255, 255, 255, ${fade * (Math.sin(e.t * 90) > -0.4 ? 1 : 0.6)})`]]);
            const [hx, hy] = pts[pts.length - 1];
            soft(artOf('dust', '#50e6ff', '#ffffff'), hx, hy, 15 + 3 * Math.sin(e.t * 60), fade);
        },
        callring(e, k) {
            ctx.globalAlpha = 0.7 * (1 - k); ctx.lineWidth = 3 * (1 - k) + 1; ctx.strokeStyle = '#ffd9ec';
            ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 1.1 + 44 * k, 0, Math.PI * 2); ctx.stroke();
            ctx.globalAlpha = 1;
        },
        lava(e, k, dt) {
            if (e.t < 0) return;
            e.vy += 1000 * dt;
            e.x += e.vx * dt; e.y += e.vy * dt;
            soft(artOf('ember', k < 0.5 ? '#ff9a2a' : '#e8481c', k < 0.5 ? '#fff0a0' : '#ffb04a'), e.x, e.y, e.size * (2 - 0.7 * k), 1 - k * k);
        },
        flash(e, k) {
            soft(flashOf(e.cold ? 'cold' : 'hot'), e.x, e.y, e.r * (0.6 + 0.8 * easeOut(k)), 1 - k);
            ctx.globalAlpha = 0.9 * (1 - k); ctx.lineWidth = 5 * (1 - k) + 1; ctx.strokeStyle = e.cold ? '#d6f6ff' : '#ffd27a';
            ctx.beginPath(); ctx.arc(e.x, e.y, e.r * Math.min(1, 0.3 + 1.2 * k), 0, Math.PI * 2); ctx.stroke();
            ctx.globalAlpha = 1;
        },
        steam(e, k) { if (e.t >= 0) soft(puffOf('#eef3ff'), e.x + 10 * Math.sin(e.t * 3 + e.r), e.y - 150 * k, e.r * (0.8 + 1.4 * k), 0.6 * (1 - k)); },
        smoke(e, k) { if (e.t >= 0) soft(puffOf('#4a3340'), e.x, e.y - 34 * k, e.r * (0.9 + 1.1 * k), 0.55 * (1 - k)); },
        spray(e, k, dt) {
            e.vy += 900 * dt;
            e.x += e.vx * dt; e.y += e.vy * dt;
            if (e.y > sea.y + 2 && e.vy > 0) { e.t = e.dur; return; }   // (back in the water)
            ctx.globalAlpha = 0.9 * (1 - k * k); ctx.fillStyle = '#e3f6ff';
            ctx.beginPath(); ctx.ellipse(e.x, e.y, e.size * 0.8, e.size * 1.15, Math.atan2(e.vx, -e.vy), 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = 1;
        },
        bubble(e, k, dt) {
            e.y -= e.v * dt; e.x += Math.sin(e.t * 5 + e.ph) * 14 * dt;
            if (e.y < sea.y + e.size + 3) { e.t = e.dur; return; }      // (it pops at the surface)
            soft(artOf('bubble', '#bfe9ff', '#e6f8ff'), e.x, e.y, e.size * 1.25, Math.min(1, e.t / 0.15) * 0.85);
        }
    };
    // a line through these points, drawn once for each [width, colour]: the wide faint ones first make its glow
    function line(pts, coats) {
        ctx.lineJoin = ctx.lineCap = 'round';
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        for (const [w, c] of coats) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); }
    }
    // rings that glow round gems, [x, y, r] each: soft and wide first, then the line itself
    function halos(fn, coats, wide, dash) {
        let list = [];
        try { list = fn(); } catch (e) {}
        if (!list.length) return;
        if (dash) { ctx.setLineDash([10, 7]); ctx.lineDashOffset = dash; }
        ctx.beginPath();
        for (const [x, y, r] of list) { ctx.moveTo(x + r + wide, y); ctx.arc(x, y, r + wide, 0, Math.PI * 2); }
        for (const [w, c] of coats) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke(); }
        ctx.setLineDash([]);
    }

    function loop(now) {
        requestAnimationFrame(loop);
        const real = Math.min(0.05, (now - last) / 1000), dt = real * pace;
        last = now;
        shakeStep(real);
        if ((trailsOf || seatsOf) && boardEl) {
            if (!trailCanvas) trailLayer();
            trailCtx.clearRect(0, 0, W, H);
            if (trailsOf) drawTrails();
            if (seatsOf) drawSeats(now, dt);
        }
        const busy = effects.length || bits.length || flights.length || papers.length || threadsOf || glowsOf || dangerOf || sea || heatOf || lavaOf;
        if (!busy && !drawn) return;   // (nothing in the air: this layer costs nothing)
        drawn = !!busy;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (!busy) return;
        ctx.setTransform(K, 0, 0, K, X, Y);
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();   // (the jar has walls)
        if (threadsOf) drawThreads(now / 1000);
        if (glowsOf) { const a = 0.65 + 0.3 * Math.sin(now / 90); halos(glowsOf, [[13, `rgba(255, 79, 216, ${a * 0.3})`], [7, `rgba(255, 79, 216, ${a * 0.45})`], [3, `rgba(125, 251, 255, ${a})`]], 5); }   // let go on the beat
        if (dangerOf) { const a = 0.55 + 0.35 * Math.sin(now / 140); halos(dangerOf, [[12, `rgba(255, 59, 31, ${a * 0.35})`], [3.5, `rgba(255, 96, 48, ${a})`]], 4, -now / 40); }   // the one in hand would burn them
        if (sea) drawWater(now / 1000);
        if (heatOf) drawHeat(now / 1000);
        if (lavaOf) drawLava(now / 1000);
        for (const e of effects) {
            if (SIGNS[e.kind] || e.kind === 'ping') continue;
            e.t += dt;
            if (e.t < e.dur && (e.t >= 0 || e.kind === 'lava')) LOOK[e.kind](e, Math.max(0, e.t / e.dur), dt);
        }
        if (bits.length) drawBits(dt);
        if (papers.length) drawPapers(dt);
        ctx.restore();
        if (flights.length) drawPoints(dt, false);
        for (const e of effects) if (SIGNS[e.kind] || e.kind === 'ping') { e.t += dt; if (e.t < e.dur && (e.t >= 0 || e.kind === 'title')) LOOK[e.kind](e, Math.max(0, e.t / e.dur), dt); }
        if (flights.length) drawPoints(0, true);
        effects = effects.filter(e => e.t < e.dur);
    }
    // how fast the time of the jar runs (game.js slowMo): the sparks slow down with it
    const time = k => { pace = k; };
    // for tests and tools: how much is in the air
    const count = () => ({ effects: effects.length, sparks: bits.length, points: flights.length, paper: papers.length, most: MOST });

    return { init, flip, threads, water, splash, bubble, rumble, blast, burn, trails, seats, lava, calm, erupt, heatGlow, melt, clash, dangerGlow, crumble, pixels, wave, spark, onBeat, beatGlow, calling, hop, merge, praise, zap, banner, splinters, thud, punch, word, confetti, sign, speaks, texts: written,
        points, scored, flying, owe, time, clear, place, count, gemName: t => gemName(t) };
})();
