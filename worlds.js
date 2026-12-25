// --- WORLDS ---
// Every gem set is a place of its own: the scene behind the jar and inside it, and the glass of the jar.
//
// A scene is painted by code, once, onto two canvases that fill the page: the place itself (still) and its lights
// (glow). After that it costs next to nothing: the browser only lays them over each other, brighter or dimmer, and
// 30 times a second a few small things move on a third canvas (life): dust, bubbles, embers. Their pictures are
// painted once too. Everything a scene does with the game goes through one number, how alive the place is:
// a combo raises it step by step and it fades by itself, each merge sends a light through the scene, a full jar
// makes it dim and red, and the end of a game puts the lights out until the next one starts.
//
// The jar is glass round the board, not in it: the walls of the physics are the board's edges and its floor is the
// board's lower edge, so the glass is drawn outside of them. Through the jar the place is seen out of focus and
// darker, so that the gems stand out.
//
// The colours of the jar (themes, meta.js): with the first one every place has its own colours; any other one
// tints the place and colours the glass.
const Worlds = (() => {
    const START = MINE ? 'mine' : typeof SKIN !== 'undefined' && SKIN ? SKIN.id : null;
    if (!START) return {};   // (the fruit game keeps its plain page)

    // ---------- the paint box ----------
    const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, k) => a + (b - a) * k;
    const smooth = k => { k = clamp(k); return k * k * (3 - 2 * k); };
    const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const rgba = (h, a) => { const [r, g, b] = rgb(h); return `rgba(${r}, ${g}, ${b}, ${a})`; };
    const mix = (a, b, k) => { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.round(lerp(v, B[i], clamp(k))).toString(16).padStart(2, '0')).join(''); };
    // colours from dark to light: ramp([...])(0 to 1)
    const ramp = list => { const c = list.map(rgb); return k => { k = clamp(k) * (c.length - 1); const i = Math.min(c.length - 2, Math.floor(k)), f = k - i; return `rgb(${c[i].map((v, j) => Math.round(lerp(v, c[i + 1][j], f))).join(', ')})`; }; };
    // dice that fall the same way every time, so a place always looks the same, whenever it is painted again
    const dice = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

    // a brush: a canvas in the page's own px, how big the page is, where the jar stands, and the strokes the scenes share
    function brush(g, view, R) {
        const { w, h } = view;
        const rnd = (a, b) => a + R() * (b - a), pick = list => list[Math.floor(R() * list.length)];
        const p = { ...view, g, R, rnd, pick };
        // a gradient from (x0, y0) to (x1, y1); stops: [place, colour], ...
        p.lin = (x0, y0, x1, y1, ...stops) => { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([k, c]) => q.addColorStop(clamp(k), c)); return q; };
        p.rad = (x, y, r, ...stops) => { const q = g.createRadialGradient(x, y, 0, x, y, Math.max(0.1, r)); stops.forEach(([k, c]) => q.addColorStop(clamp(k), c)); return q; };
        p.wash = (style, op = 'source-over', a = 1) => { g.save(); g.globalCompositeOperation = op; g.globalAlpha = a; g.fillStyle = style; g.fillRect(-2, -2, w + 4, h + 4); g.restore(); };
        p.sky = (...stops) => p.wash(p.lin(0, 0, 0, h, ...stops));
        // a soft round light (squeeze: how high it is for its width)
        p.light = (x, y, r, colour, a = 1, op = 'screen', squeeze = 1) => {
            g.save(); g.globalCompositeOperation = op; g.translate(x, y); g.scale(1, squeeze);
            g.fillStyle = p.rad(0, 0, r, [0, rgba(colour, a)], [0.22, rgba(colour, a * 0.66)], [0.5, rgba(colour, a * 0.25)], [0.76, rgba(colour, a * 0.06)], [1, rgba(colour, 0)]);
            g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.restore();
        };
        p.shape = (pts, style, line) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); if (style) { g.fillStyle = style; g.fill(); } if (line) { g.strokeStyle = line; g.stroke(); } };
        // the same with round corners: a smooth line through the middles between the points
        p.curve = (pts, style, open) => {
            const n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
            g.beginPath();
            if (open) { g.moveTo(...pts[0]); for (let i = 1; i < n - 1; i++) g.quadraticCurveTo(...pts[i], ...mid(pts[i], pts[i + 1])); g.lineTo(...pts[n - 1]); }
            else { g.moveTo(...mid(pts[n - 1], pts[0])); for (let i = 0; i < n; i++) g.quadraticCurveTo(...pts[i], ...mid(pts[i], pts[(i + 1) % n])); g.closePath(); }
            if (style) { g.fillStyle = style; g.fill(); }
        };
        // paints on a picture 1/k as big, which is then blown up: everything on it is out of focus, and quick to paint
        p.soft = (k, draw, a = 1, op = 'source-over') => {
            const c = sheet(w / k, h / k), cg = c.getContext('2d');
            cg.scale(c.width / w, c.height / h);
            draw(brush(cg, view, R));
            g.save(); g.globalAlpha = a; g.globalCompositeOperation = op; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, w, h); g.restore();
        };
        // a beam of light from (x, y) along `angle` (0: straight down), `long` px, from width a to width b
        p.beam = (x, y, angle, long, a, b, colour, k = 1, op = 'screen') => {
            g.save(); g.translate(x, y); g.rotate(-angle); g.globalCompositeOperation = op;
            const q = g.createLinearGradient(0, 0, 0, long); q.addColorStop(0, rgba(colour, k)); q.addColorStop(0.45, rgba(colour, k * 0.45)); q.addColorStop(1, rgba(colour, 0));
            g.fillStyle = q; g.beginPath(); g.moveTo(-a / 2, 0); g.lineTo(a / 2, 0); g.lineTo(b / 2, long); g.lineTo(-b / 2, long); g.fill(); g.restore();
        };
        // rough rock round a hole. The hole is a line of points; from it the rock goes out ring by ring in flat faces,
        // each as light as it is near the light and turned to it. col: a ramp. o: { light: [x, y], reach, rings, gain, base, rough }
        p.rock = (hole, col, o) => {
            const n = hole.length, [lx, ly] = o.light;
            let mx = 0, my = 0; hole.forEach(q => { mx += q[0] / n; my += q[1] / n; });
            const steps = o.rings || [0, 26, 70, 150, 300, 620, 1400], rough = o.rough === undefined ? 0.5 : o.rough;
            let ring = hole;
            g.lineWidth = 1; g.lineJoin = 'round';
            for (let s = 1; s < steps.length; s++) {
                const next = hole.map(([x, y]) => { const a = Math.atan2(y - my, x - mx) + rnd(-0.1, 0.1) * rough, d = (steps[s] + rnd(-0.5, 0.5) * (steps[s] - steps[s - 1]) * rough); return [x + Math.cos(a) * d, y + Math.sin(a) * d]; });
                for (let i = 0; i < n; i++) {
                    const j = (i + 1) % n, quad = R() < 0.5 ? [[ring[i], ring[j], next[i]], [ring[j], next[j], next[i]]] : [[ring[i], ring[j], next[j]], [ring[i], next[j], next[i]]];
                    for (const tri of quad) {
                        const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
                        if (cx < -160 || cx > w + 160 || cy < -160 || cy > h + 160) continue;
                        // (which way the face is turned: toward the hole, a little up or down and left or right at random)
                        const tilt = Math.atan2(my - cy, mx - cx) + rnd(-1.1, 1.1), dx = lx - cx, dy = ly - cy, d = Math.hypot(dx, dy) || 1;
                        const facing = 0.5 + 0.5 * (Math.cos(tilt) * dx + Math.sin(tilt) * dy) / d, near = Math.exp(-d / o.reach);
                        const k = (o.base || 0.06) + near * (0.25 + 0.75 * facing) * (o.gain || 1) + rnd(-0.03, 0.03);
                        const c = col(k); p.shape(tri, c, c);
                    }
                }
                ring = next;
            }
        };
        // a line of points round a cave's mouth: (cx, cy) its middle, rx and ry half its size, flat along `floor`
        p.mouth = (cx, cy, rx, ry, n, rough, floor) => {
            const pts = [];
            for (let i = 0; i < n; i++) {
                const a = i / n * TAU + rnd(-0.3, 0.3) * TAU / n, k = 1 + rnd(-1, 1) * rough;
                let y = cy + Math.sin(a) * ry * k;
                if (floor !== undefined && y > floor) y = floor + rnd(-3, 3);
                pts.push([cx + Math.cos(a) * rx * k, y]);
            }
            return pts;
        };
        // a crystal: a six-sided prism with a point, its foot at (x, y), leaning by `lean` (0: straight up).
        // c: [dark, middle, light, edge]; lit from the left (side -1) or the right (1)
        p.prism = (x, y, long, wide, lean, c, side = -1, a = 1) => {
            const W2 = wide / 2, top = -long * 0.76, tip = [wide * 0.05 * side, -long];
            g.save(); g.translate(x, y); g.rotate(lean); g.scale(side < 0 ? 1 : -1, 1); g.globalAlpha *= a;
            const up = (lo, hi) => { const q = g.createLinearGradient(0, 0, 0, -long); q.addColorStop(0, lo); q.addColorStop(1, hi); return q; };
            const i = -wide * 0.14, o = wide * 0.24;
            p.shape([[-W2, 0], [i, wide * 0.1], [i, top * 0.95], [-W2, top]], up(c[1], c[2]));
            p.shape([[i, wide * 0.1], [o, wide * 0.08], [o, top * 0.9], [i, top * 0.95]], up(c[0], c[1]));
            p.shape([[o, wide * 0.08], [W2, 0], [W2, top * 0.86], [o, top * 0.9]], up(mix(c[0], '#000000', 0.25), mix(c[0], c[1], 0.5)));
            p.shape([[-W2, top], [i, top * 0.95], tip], c[3]);
            p.shape([[i, top * 0.95], [o, top * 0.9], tip], c[2]);
            p.shape([[o, top * 0.9], [W2, top * 0.86], tip], c[1]);
            // light caught inside, and the edges
            g.globalAlpha *= 0.5; p.shape([[-W2 * 0.8, -long * 0.12], [-W2 * 0.45, -long * 0.1], [-W2 * 0.5, -long * 0.6], [-W2 * 0.8, -long * 0.66]], c[3]);
            p.shape([[i * 0.4, -long * 0.3], [o * 0.7, -long * 0.22], [o * 0.5, -long * 0.42]], c[2]);
            g.globalAlpha *= 1.6; g.lineWidth = Math.max(0.6, wide * 0.035); g.strokeStyle = c[3]; g.lineJoin = 'round';
            g.beginPath(); g.moveTo(i, wide * 0.1); g.lineTo(i, top * 0.95); g.lineTo(...tip); g.lineTo(-W2, top); g.lineTo(i, top * 0.95); g.moveTo(o, top * 0.9); g.lineTo(...tip); g.stroke();
            g.restore();
        };
        // a cluster of crystals growing from (x, y) toward `lean`, the longest in the middle
        p.cluster = (x, y, n, long, lean, spread, c, side = -1, a = 1) => {
            const all = [];
            for (let i = 0; i < n; i++) { const k = n > 1 ? i / (n - 1) * 2 - 1 : 0; all.push([k + rnd(-0.12, 0.12), rnd(0.75, 1.05) * (1 - 0.55 * Math.abs(k))]); }
            all.sort((q, r) => q[1] - r[1] || q[0] - r[0]);
            for (const [k, l] of all) p.prism(x + Math.cos(lean) * k * long * 0.2, y + Math.sin(lean) * k * long * 0.2, long * l, long * rnd(0.15, 0.22) * (0.6 + 0.4 * l), lean + k * spread, c, side, a);
        };
        // darker at the top and the bottom, where there is text
        p.calm = (colour, top, bottom) => {
            const to = view.jar.y + 30, from = Math.min(view.floor + 6, h - 60);
            if (top) { g.fillStyle = p.lin(0, 0, 0, to, [0, rgba(colour, top)], [0.62, rgba(colour, top * 0.8)], [1, rgba(colour, 0)]); g.fillRect(0, 0, w, to); }
            if (bottom) { g.fillStyle = p.lin(0, from, 0, h, [0, rgba(colour, 0)], [0.35, rgba(colour, bottom * 0.8)], [1, rgba(colour, bottom)]); g.fillRect(0, from, w, h - from); }
        };
        return p;
    }

    // small pictures for the things that move, each painted once: size px across, drawn in a square from -1 to 1
    function picture(size, draw) {
        const c = sheet(size * 2, size * 2), g = c.getContext('2d');
        g.scale(size, size); g.translate(1, 1); draw(g);
        c.half = size / 2;
        return c;
    }
    const dot = (colour, hard = 0.15) => picture(24, g => { const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, rgba(colour, 1)); q.addColorStop(hard, rgba(colour, 0.85)); q.addColorStop(0.45, rgba(colour, 0.26)); q.addColorStop(1, rgba(colour, 0)); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); });
    const glint = colour => picture(32, g => {   // a star of light with four rays
        const q = g.createRadialGradient(0, 0, 0, 0, 0, 0.5); q.addColorStop(0, rgba(colour, 0.9)); q.addColorStop(1, rgba(colour, 0)); g.fillStyle = q; g.fillRect(-1, -1, 2, 2);
        g.fillStyle = '#ffffff'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, r = i % 2 ? 0.075 : 0.98; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill();
    });

    // ---------- the scenes ----------
    // glass: the colour of the jar's glass; wave: the light a merge sends; dark: how the jar's inside is darkened,
    // [the colour it is seen in, a dark one laid over it, how much at the top, how much at the bottom]; paint: the place; glow: its lights; life: gives a function that
    // draws what moves (canvas, seconds since it began, seconds since the last time, how alive: 0 to 1)
    const SCENES = {};

    // a lantern on a chain, its ring at (x, y), s its height; `on` paints only its light
    function lantern(p, x, y, s, long, on) {
        const { g } = p, w = s * 0.42;
        if (on) { p.light(x, y + s * 0.62, s * 4.2, '#ffb45a', 0.6, 'lighter'); p.light(x, y + s * 0.62, s * 1.3, '#fff0c0', 0.95, 'lighter'); return; }
        g.strokeStyle = '#120a0c'; g.lineWidth = Math.max(1.4, s * 0.05); g.beginPath(); g.moveTo(x, y - long); g.lineTo(x, y); g.stroke();
        g.beginPath(); g.arc(x, y + s * 0.07, s * 0.09, 0, TAU); g.stroke();
        p.shape([[x - w * 0.3, y + s * 0.14], [x + w * 0.3, y + s * 0.14], [x + w * 0.62, y + s * 0.32], [x - w * 0.62, y + s * 0.32]], '#2a1714');
        g.fillStyle = p.lin(0, y + s * 0.32, 0, y + s * 0.9, [0, '#ffd27a'], [0.45, '#fff3c4'], [1, '#ff9a3c']); g.fillRect(x - w * 0.5, y + s * 0.32, w, s * 0.56);
        p.light(x, y + s * 0.64, s * 0.3, '#ffffff', 0.9, 'source-over');
        g.fillStyle = '#2a1714'; g.fillRect(x - w * 0.56, y + s * 0.32, w * 0.12, s * 0.58); g.fillRect(x + w * 0.44, y + s * 0.32, w * 0.12, s * 0.58);
        p.shape([[x - w * 0.62, y + s * 0.88], [x + w * 0.62, y + s * 0.88], [x + w * 0.5, y + s], [x - w * 0.5, y + s]], '#3a201a');
        g.fillStyle = 'rgba(255, 220, 150, 0.7)'; g.fillRect(x - w * 0.6, y + s * 0.315, w * 1.2, Math.max(1, s * 0.022)); g.fillRect(x - w * 0.6, y + s * 0.88, w * 1.2, Math.max(1, s * 0.022));
    }

    SCENES.rocks = {
        glass: '#ffd9a0', wave: '#ffc070', dark: ['#9a6248', '#1c0d0c', 0.34, 0.5],
        spots: p => ({ sun: [p.w * (p.wide ? 0.6 : 0.7), p.h * 0.1], lamps: p.wide ? [[p.jar.x * 0.62, p.h * 0.2, 86], [p.w - p.jar.x * 0.36, p.h * 0.34, 58]] : [[p.w * 0.13, p.h * 0.2, 60]] }),
        paint(p) {
            const { w, h, g, rnd, jar } = p, { sun, lamps } = this.spots(p), F = p.floor, mid = w / 2;
            p.sky([0, '#6b3a22'], [0.3, '#a8622e'], [0.62, '#7a4329'], [1, '#2a1516']);
            p.light(sun[0], sun[1] + h * 0.12, h * 0.6, '#ffcf82', 0.95);
            // the cave goes back in three arches of rock, each further one lighter and softer
            const span = Math.max(w * 0.42, Math.min(w * 0.6, h * 0.62));
            p.soft(6, q => q.rock(q.mouth(mid + w * 0.04, h * 0.42, span * 0.58, h * 0.36, 26, 0.16, F - h * 0.04), ramp(['#5a2f22', '#8a4e2c', '#c98244', '#ffd690']), { light: [sun[0], sun[1] + h * 0.16], reach: h * 0.42, gain: 1, base: 0.12 }));
            p.soft(3, q => {
                q.rock(q.mouth(mid - w * 0.02, h * 0.44, span * 0.84, h * 0.43, 30, 0.14, F + 4), ramp(['#331a1a', '#5c3022', '#a05e30', '#ffbf6a']), { light: [sun[0], sun[1] + h * 0.1], reach: h * 0.4, gain: 0.95, base: 0.1 });
                for (let i = 0; i < 9; i++) { const x = rnd(0.04, 0.96) * w, l = h * rnd(0.05, 0.17), b = l * rnd(0.2, 0.32); q.shape([[x - b, h * 0.03], [x + b, h * 0.03], [x + b * 0.15, h * 0.05 + l]], '#5a3022'); q.shape([[x - b, h * 0.03], [x - b * 0.1, h * 0.03], [x + b * 0.15, h * 0.05 + l]], x < sun[0] ? '#4a261f' : '#a06032'); }
            });
            // the ground: slabs of stone in the light of the lamp
            const slab = ramp(['#1c0f12', '#4a2820', '#8f5530', '#e0a058']);
            g.fillStyle = p.lin(0, F - 26, 0, h, [0, '#7a4629'], [0.2, '#4c2a20'], [1, '#1a0e11']); g.fillRect(0, F - 26, w, h);
            for (let row = 0, y = F - 26; y < h + 20; row++) {
                const deep = 12 + row * 13; let x = -rnd(0, 60);
                while (x < w + 20) { const wide = rnd(38, 74) * (0.7 + row * 0.3), k = Math.exp(-Math.abs(x + wide / 2 - mid) / (w * 0.42)) * Math.exp(-(y - F) / (h * 0.16)); const c = slab(0.1 + 0.5 * k + rnd(-0.06, 0.06));
                    p.shape([[x + 2, y], [x + wide - 2, y + rnd(-1, 1)], [x + wide + 3 - (mid - x) * 0.02, y + deep - 2], [x - 3 - (mid - x) * 0.02, y + deep - 2]], c); g.fillStyle = `rgba(255, 206, 140, ${0.2 * k})`; g.fillRect(x + 2, y, wide - 4, 1.4); x += wide; }
                y += deep;
            }
            // the near rock, dark, with a warm edge
            const near = p.mouth(mid, h * 0.45, Math.max(w * 0.5, span * 1.02), h * 0.54, 34, 0.07, F + h * 0.2);
            p.rock(near, ramp(['#150b0e', '#2c1618', '#633524', '#c27a3e']), { light: [sun[0], sun[1]], reach: h * 0.3, gain: 0.85, base: 0.07, rings: [0, 20, 60, 140, 300, 620] });
            const violet = ['#4a1f78', '#8a3fc8', '#c98bff', '#f4deff'], gold = '#ffd36a';
            const seams = p.wide ? [[jar.x * 0.28, F - 8, 0.12, 74], [w - jar.x * 0.3, F + 2, -0.18, 92], [jar.x * 0.1, h * 0.56, 1.1, 52], [w - 10, h * 0.5, -1.2, 60]] : [[4, F + h * 0.075, 0.5, 40], [w - 6, F + h * 0.055, -0.55, 50]];
            seams.forEach(([x, y, lean, s]) => { p.light(x, y - s * 0.3, s * 1.5, '#a050ff', 0.35); p.cluster(x, y, 5, s, lean, 0.62, violet, lean > 0 ? 1 : -1); });
            for (let i = 0; i < (p.wide ? 60 : 26); i++) { const side = p.R() < 0.5, x = side ? rnd(0, 0.1) * w : w - rnd(0, 0.1) * w, y = rnd(0.16, 0.98) * h; g.fillStyle = rgba(gold, rnd(0.25, 0.8)); const s = rnd(0.8, 2.2); p.shape([[x - s, y], [x, y - s], [x + s * 1.3, y], [x, y + s * 0.8]], g.fillStyle); }
            // the light that falls in, and the lamps
            p.soft(8, q => { q.beam(sun[0], -h * 0.06, w * 0.0007 + 0.18, h * 0.9, w * 0.1 + 20, w * 0.3 + 60, '#ffdf9c', 0.5); q.beam(sun[0] + w * 0.06, -h * 0.06, 0.34, h * 0.8, 24, 100, '#ffdf9c', 0.4); q.beam(sun[0] - w * 0.04, -h * 0.06, 0.06, h * 0.75, 18, 80, '#ffe7b4', 0.35); });
            lamps.forEach(([x, y, s]) => { p.light(x, y + s * 0.6, s * 3.4, '#ff9d3c', 0.5); lantern(p, x, y, s, h); });
            p.calm('#170b0d', 0.62, 0.5);
        },
        glow(p) {
            const { w, h } = p, { sun, lamps } = this.spots(p);
            p.soft(8, q => { q.beam(sun[0], -h * 0.06, w * 0.0007 + 0.18, h, w * 0.12 + 24, w * 0.4 + 80, '#ffdf9c', 0.6, 'lighter'); q.light(w / 2, p.floor, Math.max(w * 0.6, 260), '#ffab4c', 0.4, 'lighter', 0.42); });
            lamps.forEach(([x, y, s]) => lantern(p, x, y, s, 0, true));
        },
        life(p) {
            const { sun } = this.spots(p), mote = dot('#ffe3ae'), bits = [], near = dot('#ffcf8a', 0.02);
            for (let i = 0; i < 34; i++) bits.push({ k: p.R(), x: p.R(), s: p.rnd(1.6, 4.4) * (i % 7 ? 1 : 2.6), v: p.rnd(0.008, 0.024), a: p.R() * TAU, near: i % 7 === 0 });
            return (g, t, dt, e) => {
                for (const b of bits) {   // dust, in the light that falls in
                    b.k += b.v * dt * (1 + 2.4 * e); if (b.k > 1) { b.k = 0; b.x = Math.random(); }
                    const y = b.k * p.h, x = sun[0] - y * 0.2 + (b.x - 0.5) * (p.w * 0.3 + 60 + y * 0.42) + Math.sin(t * 0.5 + b.a) * 9;
                    g.globalAlpha = (b.near ? 0.2 : 0.62) * Math.sin(b.k * Math.PI) * (0.55 + 0.45 * Math.sin(t * 1.3 + b.a * 3)) * (0.7 + 0.6 * e);
                    g.drawImage(b.near ? near : mote, x - b.s * 2, y - b.s * 2, b.s * 4, b.s * 4);
                }
            };
        }
    };

    // ---------- the page ----------
    const root = document.documentElement, el = (tag, cls) => { const e = document.createElement(tag); e.className = cls; e.setAttribute('aria-hidden', 'true'); return e; };
    const page = el('div', ''), still = el('canvas', 'w-still'), glow = el('canvas', 'w-glow'), life = el('canvas', 'w-life'), dim = el('i', 'w-dim');
    page.id = 'world';
    page.append(still, glow, life);
    const waves = [0, 1, 2, 3].map(() => { const e = el('i', 'w-wave'); page.append(e); return e; });
    page.append(dim);
    document.body.prepend(page);
    // the jar: what is seen through it and the back of its glass (under the gems), and the front of its glass (over them)
    const back = el('canvas', 'jar-back'), warm = el('canvas', 'jar-warm'), shade = el('i', 'jar-shade'), front = el('canvas', 'jar-front'), sheen = el('i', 'jar-sheen');
    board.prepend(back, warm, shade);
    board.append(front, sheen);

    const calmer = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    let id = null, scene = null, view = null, moves = null, tint = null;

    // where everything is, in the page's px: read when something is painted, never while playing
    function look() {
        const r = board.getBoundingClientRect(), w = window.innerWidth, h = window.innerHeight, edge = board.clientLeft;
        const jar = { x: r.left + edge, y: r.top + edge, w: r.width - 2 * edge, h: r.height - 2 * edge };
        const u = jar.w / GAME_WIDTH, side = Math.max(4, Math.min(16, jar.x - 3, (w - jar.x - jar.w) - 3)) - edge;
        const wall = Math.min(11, side), foot = FLOAT || h < 640 ? 9 : 13;   // how thick the glass is, at the sides and at its bottom
        return { w, h, jar, u, wall: wall + edge, foot: foot + edge, floor: Math.min(h - 40, jar.y + jar.h + (FLOAT ? 8 : foot + edge)), wide: w > 620,
            bowl: SWIRL ? { x: jar.x + SWIRL.x * u, y: jar.y + SWIRL.y * u, r: SWIRL.ring * u } : null };
    }
    const size = (c, w, h, k) => { c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d'); g.setTransform(c.width / w, 0, 0, c.height / h, 0, 0); return g; };

    // the colours of a chosen jar colour, or null for the place's own
    function chosen() {
        if (!root.dataset.theme) return null;
        const s = getComputedStyle(root), v = n => s.getPropertyValue(n).trim();
        return { top: v('--bg-top'), low: v('--bg-bottom'), edge: v('--board-edge'), board: v('--board') };
    }

    function paint() {
        view = look(); tint = chosen();
        const { w, h } = view, k = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(1.6e6 / (w * h)));
        const seed = [...id].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7);
        const g = size(still, w, h, scene.coarse || k), p = brush(g, view, dice(seed));
        scene.paint(p);
        if (tint) {   // a chosen colour: the place in its hue, as light and dark as it was
            const q = p.lin(0, 0, 0, h, [0, tint.top], [1, tint.low]);
            p.wash(q, 'color', 0.62); p.wash(q, 'soft-light', 0.45);
        }
        const lit = size(glow, w, h, scene.coarse || Math.min(1, k));
        scene.glow(brush(lit, view, dice(seed + 1)));
        if (tint) { lit.globalCompositeOperation = 'source-atop'; lit.globalAlpha = 0.45; lit.fillStyle = tint.edge; lit.fillRect(0, 0, w, h); }
        size(life, w, h, scene.coarse || Math.min(1.5, window.devicePixelRatio || 1));
        paintJar();
        moves = scene.life ? scene.life(brush(life.getContext('2d'), view, dice(seed + 2))) : null;
        const c = tint ? tint.edge : scene.wave;
        waves.forEach(e => { e.style.background = `radial-gradient(closest-side, ${rgba(c, 0.5)}, ${rgba(c, 0.16)} 42%, ${rgba(c, 0.34)} 72%, ${rgba(c, 0)})`; });
        page.classList.toggle('coarse', !!scene.coarse);
        page.classList.add('ready');
    }

    // ---------- the jar ----------
    // Three pictures round and in the board: the place seen through the jar and the far half of its rim (back, under the
    // gems), the light in it when the place is alive (warm), and the glass itself (front, over the gems, clear but for a
    // few highlights). Everything here is measured from the jar's inner top left corner, its floor is at h, and the jar
    // of a floating set stands on its head. A round jar (THE SWIRL) is a bowl: its ring and seats are drawn by the game.
    function paintJar() {
        const { jar, wall, foot, u, bowl } = view, { w, h } = jar, glass = tint ? tint.edge : scene.glass, dpr = window.devicePixelRatio || 1;
        const M = Math.max(wall, foot) + 26;
        const box = (c, k) => {
            c.style.left = c.style.top = `${-M}px`; c.style.width = `${w + 2 * M}px`; c.style.height = `${h + 2 * M}px`;
            const g = size(c, w + 2 * M, h + 2 * M, k); g.translate(M, M); if (FLOAT) { g.translate(0, h); g.scale(1, -1); } g.lineJoin = 'round'; return g;
        };
        const lin = (g, x0, y0, x1, y1, ...s) => { const q = g.createLinearGradient(x0, y0, x1, y1); s.forEach(([a, c]) => q.addColorStop(a, c)); return q; };
        const b = box(back, Math.min(1.5, dpr)), f = box(front, Math.min(2.5, dpr)), white = a => `rgba(255, 255, 255, ${a})`;
        const inner = 11 * u, outer = wall + 15, lip = Math.min(9, wall), ry = jar.y > 110 ? 8 : 6;
        // the outline of the glass: k 0 its outside, 1 its inside
        const cx = bowl ? bowl.x - jar.x : w / 2, cy = bowl ? bowl.y - jar.y : 0, R = bowl ? bowl.r : 0, mouth = bowl ? SWIRL.mouth * Math.PI / 180 : 0;
        const line = bowl ? (g, k) => g.arc(cx, cy, lerp(R + wall - 1, R - 2, k), -Math.PI / 2 + mouth, Math.PI * 1.5 - mouth)
            : (g, k) => { const a = lerp(wall, 0, k), y = h + lerp(foot, 0, k), r = lerp(outer, inner, k); g.moveTo(-a, -1); g.lineTo(-a, y - r); g.arcTo(-a, y, r - a, y, r); g.lineTo(w + a - r, y); g.arcTo(w + a, y, w + a, y - r, r); g.lineTo(w + a, -1); };
        const top = bowl ? cy - R * Math.cos(mouth) : -2, half = bowl ? R * Math.sin(mouth) + lip : w / 2 + lip - 1;   // (the rim: how high, how wide)

        // what is behind the jar, out of focus: a small copy, blown up
        const s = 5, small = sheet((w + 2 * wall) / s, (h + 2 * foot) / s), sg = small.getContext('2d'), r = still.width / view.w;
        sg.imageSmoothingQuality = 'high';
        sg.drawImage(still, (jar.x - wall) * r, (jar.y - foot) * r, (w + 2 * wall) * r, (h + 2 * foot) * r, 0, 0, small.width, small.height);
        const seen = g => { g.save(); if (FLOAT) { g.translate(0, h); g.scale(1, -1); } g.drawImage(small, -wall, -foot, w + 2 * wall, h + 2 * foot); g.restore(); };
        // ...darker, in the place's own colour, and with less contrast, so that the gems stand out
        const [deep, dark, over, under] = scene.dark, dk = tint ? mix(dark, tint.board, 0.6) : dark, dp = tint ? mix(deep, tint.top, 0.55) : deep;
        const inside = sheet(w * 0.75 + 16, h * 0.75 + 16), n = inside.getContext('2d'), pad = 10;
        n.scale(inside.width / (w + 2 * pad), inside.height / (h + 2 * pad)); n.translate(pad, pad);
        const all = c => { n.fillStyle = c; n.fillRect(-pad, -pad, w + 2 * pad, h + 2 * pad); };
        n.imageSmoothingQuality = 'high'; seen(n);
        n.globalCompositeOperation = 'multiply'; all(dp);
        n.globalCompositeOperation = 'source-over'; all(lin(n, 0, 0, 0, h, [0, rgba(dk, over)], [1, rgba(dk, under)]));
        // the glass is thicker to look through toward its sides: the light it leads along its edge, then a dark band
        if (bowl) {
            const q = n.createRadialGradient(cx, cy, R * 0.55, cx, cy, R); [[0, rgba(dk, 0)], [0.62, rgba(dk, 0.3)], [0.84, rgba(glass, 0.12)], [1, rgba(glass, 0.42)]].forEach(([a, c]) => q.addColorStop(a, c)); all(q);
        } else {
            for (const side of [0, 1]) {
                const x = side ? w : 0, d = side ? -1 : 1;
                n.fillStyle = lin(n, x, 0, x + d * w * 0.2, 0, [0, rgba(glass, 0.34)], [0.1, rgba(glass, 0.12)], [0.2, rgba(dk, 0.3)], [0.5, rgba(dk, 0.14)], [1, rgba(dk, 0)]); n.fillRect(side ? w * 0.8 : -pad, -pad, w * 0.2 + pad, h + 2 * pad);
            }
            n.fillStyle = lin(n, 0, h, 0, h - 70 * u, [0, rgba(glass, 0.4)], [0.2, rgba(glass, 0.15)], [1, rgba(glass, 0)]); n.fillRect(-pad, h - 70 * u, w + 2 * pad, 70 * u + pad);
        }
        b.save(); b.beginPath();
        if (bowl) { b.arc(cx, cy, R, -Math.PI / 2 + mouth, Math.PI * 1.5 - mouth); b.ellipse(cx, top, half - lip, ry, 0, Math.PI, TAU); }
        else { b.ellipse(cx, top, w / 2, ry, 0, Math.PI, TAU); b.lineTo(w, h - inner); b.arcTo(w, h, w - inner, h, inner); b.lineTo(inner, h); b.arcTo(0, h, 0, h - inner, inner); }
        b.closePath(); b.clip();
        b.globalAlpha = 0.82; b.drawImage(inside, -pad, -pad, w + 2 * pad, h + 2 * pad);   // (the rest lets a little of what moves behind the jar through)
        b.restore();
        // the far half of the rim
        for (const [y, lw, c] of [[0, 4, rgba(glass, 0.42)], [-1.8, 1, white(0.6)], [1.6, 0.8, white(0.25)]]) { b.lineWidth = lw; b.strokeStyle = c; b.beginPath(); b.ellipse(cx, top + y, half - 1, ry, 0, Math.PI, TAU); b.stroke(); }
        // the shadow the jar throws on the ground, and the light it lets through
        if (!FLOAT && !bowl) {
            const wide = w * 0.62; b.save(); b.translate(w / 2, h + foot + 1); b.scale(1, 0.06);
            const q = b.createRadialGradient(0, 0, w * 0.2, 0, 0, wide); q.addColorStop(0, 'rgba(0, 0, 0, 0.62)'); q.addColorStop(0.7, 'rgba(0, 0, 0, 0.4)'); q.addColorStop(1, 'rgba(0, 0, 0, 0)');
            b.fillStyle = q; b.beginPath(); b.arc(0, 0, wide, 0, TAU); b.fill(); b.restore();
        }

        // the glass: through its thickness the place is seen again, out of place; it is bright along both its edges and
        // clear in between, all the way round, which is what makes it look thick
        f.save(); f.beginPath(); line(f, 0); f.closePath(); line(f, 1); f.closePath(); f.clip('evenodd');
        f.globalAlpha = 0.45; if (bowl) { f.fillStyle = rgba(glass, 0.5); f.fillRect(-M, -M, w + 2 * M, h + 2 * M); } else seen(f);
        f.globalAlpha = 1; f.fillStyle = rgba(glass, 0.2); f.fillRect(-M, 0, w + 2 * M, h + M);
        const thick = Math.max(wall, foot), steps = Math.ceil(thick * 1.4), profile = [[0, 0.72], [0.1, 0.34], [0.22, 0.07], [0.5, 0.02], [0.68, 0.14], [0.82, 0.3], [0.93, 0.5], [1, 0.85]];
        for (let i = 0; i <= steps; i++) {
            const k = i / steps, j = profile.findIndex(q => q[0] >= k), [k1, a1] = profile[j], [k0, a0] = profile[Math.max(0, j - 1)];
            f.lineWidth = thick / steps + 0.5; f.strokeStyle = white(lerp(a0, a1, k1 > k0 ? (k - k0) / (k1 - k0) : 1) * 0.72); f.beginPath(); line(f, k); f.stroke();
            if (k > 0.2 && k < 0.6) { f.strokeStyle = rgba(dk, 0.1); f.stroke(); }
        }
        if (!bowl) {   // light gathers in the heavy bottom
            for (const [x, ww, a] of [[0.5, 0.42, 0.55], [0.16, 0.1, 0.4], [0.87, 0.07, 0.35]]) {
                f.save(); f.translate(w * x, h + foot * 0.5); f.scale(1, foot * 0.52 / (w * ww));
                const q = f.createRadialGradient(0, 0, 0, 0, 0, w * ww); q.addColorStop(0, white(a)); q.addColorStop(0.45, rgba(mix(glass, '#ffffff', 0.4), a * 0.6)); q.addColorStop(1, rgba(glass, 0));
                f.fillStyle = q; f.beginPath(); f.arc(0, 0, w * ww, 0, TAU); f.fill(); f.restore();
            }
        }
        f.restore();
        // long soft highlights down the glass, light enough to see every gem behind them
        const streak = (x, y, rx, ry2, a, turn = 0) => {
            f.save(); f.translate(x, y); f.rotate(turn); f.scale(rx, ry2); const q = f.createRadialGradient(0, 0, 0, 0, 0, 1);
            q.addColorStop(0, white(a)); q.addColorStop(0.55, white(a * 0.8)); q.addColorStop(0.8, white(a * 0.28)); q.addColorStop(1, white(0)); f.fillStyle = q; f.beginPath(); f.arc(0, 0, 1, 0, TAU); f.fill(); f.restore();
        };
        if (bowl) { for (const [a, rr, long, al] of [[-2.55, 0.86, 0.2, 0.3], [-2.2, 0.88, 0.05, 0.26], [0.75, 0.9, 0.16, 0.16]]) { f.lineCap = 'round'; f.lineWidth = R * 0.045; f.strokeStyle = white(al * 0.6); f.beginPath(); f.arc(cx, cy, R * rr, a - long, a + long); f.stroke(); } }
        else { streak(w * 0.06, h * 0.25, w * 0.024, h * 0.21, 0.36); streak(w * 0.103, h * 0.17, w * 0.009, h * 0.11, 0.3); streak(w * 0.955, h * 0.6, w * 0.013, h * 0.28, 0.22); }

        // the near half of the rim: a round lip of glass
        const rim = (y, lw, c, a0 = 0, a1 = Math.PI) => { f.lineWidth = lw; f.strokeStyle = c; f.beginPath(); f.ellipse(cx, top + y, half, ry, 0, a0, a1); f.stroke(); };
        f.lineCap = 'round';
        rim(2.6, 7, rgba(dk, 0.3)); rim(0, 7.4, rgba(mix(glass, '#ffffff', 0.2), 0.6)); rim(2.2, 1.6, rgba(dk, 0.32)); rim(3.3, 1, white(0.5)); rim(-2.4, 1.5, white(0.92));
        rim(-0.4, 3.2, white(0.9), Math.PI * 0.67, Math.PI * 0.82); rim(-0.4, 2.6, white(0.75), Math.PI * 0.62, Math.PI * 0.64); rim(-0.2, 2.4, white(0.5), Math.PI * 0.14, Math.PI * 0.24);

        // the light inside the jar when the place is alive
        const g = box(warm, 0.4), wc = tint ? tint.edge : scene.wave;
        g.beginPath(); if (bowl) g.arc(cx, cy, R, 0, TAU); else g.rect(0, 0, w, h); g.clip();
        for (const [x, y, rad, a] of bowl ? [[cx, cy + R * 0.4, R * 1.1, 0.5]] : [[w / 2, h, w * 0.95, 0.5], [0, h * 0.5, w * 0.3, 0.3], [w, h * 0.5, w * 0.3, 0.3]]) { const q = g.createRadialGradient(x, y, 0, x, y, rad); q.addColorStop(0, rgba(wc, a)); q.addColorStop(0.5, rgba(wc, a * 0.35)); q.addColorStop(1, rgba(wc, 0)); g.fillStyle = q; g.fillRect(0, 0, w, h); }
    }

    // ---------- what the place does with the game ----------
    // alive: how lively the place is now, 0 to 1 (a combo raises it, it fades); beat: the light of the last merges;
    // fear: how near the end is (danger); lights: 1 while a game is on, 0 once it is over; shine: a level-up or a new best
    let alive = 0, beat = 0, fear = 0, fearGoal = 0, lights = 1, lightsGoal = 1, shine = 0, bested = false;
    const set = (e, o) => { if (e.shown === undefined || Math.abs(e.shown - o) > 0.004) { e.shown = o; e.style.opacity = o.toFixed(3); } };
    let t = 0, last = 0;
    function frame(now) {
        requestAnimationFrame(frame);
        if (!scene || document.hidden || now - last < 31) return;
        const dt = Math.min(0.1, (now - last) / 1000); last = now;
        const still = calmer.matches;
        alive *= Math.exp(-dt / 5); beat *= Math.exp(-dt / 0.45); shine *= Math.exp(-dt / 0.8);
        fear += (fearGoal - fear) * Math.min(1, dt * 5); lights += (lightsGoal - lights) * Math.min(1, dt * (lightsGoal ? 7 : 1.8));
        const e = still ? 0 : clamp(alive + shine);
        const breath = still ? 0 : scene.breath ? scene.breath(now / 1000) : 0.03 * Math.sin(now / 900);
        set(glow, clamp((0.34 + 0.4 * e + (still ? 0 : beat * 0.4) + breath) * lights * (1 - 0.55 * fear)));
        set(warm, clamp((0.12 + 0.6 * e + (still ? 0 : beat * 0.45)) * lights * (1 - 0.7 * fear)));
        set(dim, clamp(0.55 * fear + 0.62 * (1 - lights))); set(shade, clamp(0.4 * fear + 0.5 * (1 - lights)));
        if (still || !moves) return;
        t += dt;
        const g = life.getContext('2d');
        g.globalAlpha = 1; g.clearRect(0, 0, view.w, view.h);
        moves(g, t, dt, e); g.globalAlpha = 1;
    }

    // a light goes out from (x, y), in the board's px: k 0 to 1, how great the merge was
    let nth = 0;
    function wave(x, y, k) {
        if (calmer.matches || !view) return;
        const e = waves[nth++ % waves.length], px = view.jar.x + x * view.u, py = view.jar.y + y * view.u, big = Math.max(view.w, view.h) * (0.5 + 1.3 * k) / 400;
        e.animate([{ transform: `translate(${px}px, ${py}px) scale(${big * 0.12})`, opacity: 0.25 + 0.6 * k }, { transform: `translate(${px}px, ${py}px) scale(${big})`, opacity: 0 }], { duration: 650 + 650 * k, easing: 'cubic-bezier(0.15, 0.6, 0.4, 1)' });
    }
    function shineOn() {
        shine = 1;
        if (calmer.matches) return;
        wave(225, 320, 1);
        sheen.classList.remove('on'); void sheen.offsetWidth; sheen.classList.add('on');
    }

    function show(name) {
        if (!SCENES[name]) name = 'rocks';
        id = name; scene = SCENES[id];
        root.dataset.world = id;
        paint();
    }

    // the home menu: the place comes in front of the game and right behind the menu (index.html)
    const menu = document.getElementById('menu'), up = () => page.classList.toggle('up', getComputedStyle(menu).display !== 'none');
    if (menu) { new MutationObserver(up).observe(menu, { attributes: true, attributeFilter: ['style', 'class'] }); up(); }

    show(START);
    requestAnimationFrame(frame);
    let again = 0;
    window.addEventListener('resize', () => { clearTimeout(again); again = setTimeout(paint, 160); });

    return { show, paint, wave, shine: shineOn, SCENES, set alive(v) { alive = v; }, get alive() { return alive; }, get id() { return id; } };
})();
