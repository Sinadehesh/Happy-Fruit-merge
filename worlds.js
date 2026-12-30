// --- WORLDS ---
// Every gem set is a place of its own: the scene behind the jar and inside it, and the glass of the jar.
//
// A scene is painted by code, once, onto two canvases that fill the page: the place itself (still) and its lights
// (glow). After that it costs next to nothing: the browser only lays them over each other, brighter or dimmer, and
// 30 times a second a few small things move on a third canvas (life): dust, bubbles, embers. Their pictures are
// painted once too. Everything a scene does with the game goes through one number, how alive the place is:
// a combo raises it step by step and it fades by itself, each merge sends a light through the scene, a full jar
// makes it dim and red, and the end of a game puts the lights out until the next one starts. While Fever runs (game.js)
// the place and its jar turn gold: a second picture of each, painted ahead of time, comes up over the first one.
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
        // a flat face of rock: a hair bigger than it is, so that no seam shows between two of them
        p.face = (pts, style) => {
            let cx = 0, cy = 0; const n = pts.length; for (const q of pts) { cx += q[0] / n; cy += q[1] / n; }
            g.fillStyle = style; g.beginPath();
            for (let i = 0; i < n; i++) { const dx = pts[i][0] - cx, dy = pts[i][1] - cy, k = 1 + 0.9 / (Math.abs(dx) + Math.abs(dy) + 1); if (i) g.lineTo(cx + dx * k, cy + dy * k); else g.moveTo(cx + dx * k, cy + dy * k); }
            g.fill();
        };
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
        // clouds: fn(x, y) gives the colour [r, g, b, a] at each spot of a small picture, k px of the page each, blown up
        p.cloud = (k, fn, a = 1, op = 'source-over') => {
            const c = sheet(w / k, h / k), cg = c.getContext('2d'), im = cg.createImageData(c.width, c.height);
            for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) { const q = fn(x * k, y * k); im.data[i] = q[0]; im.data[i + 1] = q[1]; im.data[i + 2] = q[2]; im.data[i + 3] = 255 * clamp(q[3]); }
            cg.putImageData(im, 0, 0);
            g.save(); g.globalAlpha = a; g.globalCompositeOperation = op; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, w, h); g.restore();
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
                        p.face(tri, col(k));
                    }
                }
                ring = next;
            }
        };
        // the ground: flat stones in perspective from height y0 down to the page's foot, lit like the rock. Gives its corners
        // (rows of [x, y]), so that light can run along the cracks between them
        p.ground = (y0, col, o) => {
            const rows = o.rows || 7, first = o.wide || 46, open = o.open || 0.5, cols = Math.ceil(w / first) + 6, mid = o.mid === undefined ? w / 2 : o.mid, [lx, ly] = o.light, at = [];
            for (let r = 0; r <= rows; r++) {
                const k = r / rows, y = y0 + (h - y0 + 16) * Math.pow(k, 1.5), s = first * (1 + r * open);
                at.push(Array.from({ length: cols + 1 }, (_, c) => [mid + (c - cols / 2 + (r % 2 ? 0.1 : -0.1)) * s + (r ? rnd(-0.22, 0.22) : rnd(-0.1, 0.1)) * s, y + (r && r < rows ? rnd(-0.24, 0.24) * (h - y0) / rows * (0.35 + k) : 0)]));
            }
            g.lineWidth = 1;
            for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
                const a = at[r][c], b = at[r][c + 1], d = at[r + 1][c + 1], e = at[r + 1][c];
                if (b[0] < -40 && d[0] < -40 || a[0] > w + 40 && e[0] > w + 40) continue;
                const near = Math.exp(-Math.hypot((a[0] + d[0]) / 2 - lx, ((a[1] + d[1]) / 2 - ly) * 2.2) / o.reach), tone = (o.base || 0.08) + near * (o.gain || 1) + rnd(-0.05, 0.05);
                p.face([a, b, d], col(tone + 0.05 * near)); p.face([a, d, e], col(tone - 0.04));
                g.save(); g.globalAlpha = 0.1 + 0.3 * near; g.strokeStyle = col(tone + 0.4); g.beginPath(); g.moveTo(a[0], a[1] + 1); g.lineTo(b[0], b[1] + 1); g.stroke();
                g.globalAlpha = 0.5; g.strokeStyle = col(0); g.beginPath(); g.moveTo(...b); g.lineTo(...d); g.lineTo(...e); g.stroke(); g.restore();
            }
            return at;
        };
        // lays a tile on the ground in true perspective, from height y0 down: it is `size0` px wide at y0 and lies as if the
        // horizon were `deep` px higher (squeeze: how flat it is at y0). One thin strip after the other, each a little bigger
        p.lay = (tile, y0, size0, deep, squeeze, a, op = 'screen') => {
            const T = tile.width, H = tile.height, n = Math.ceil(w / size0 / 2) * 2 + 3, row = sheet(T * n, H * 2), rg = row.getContext('2d'), C = deep * deep / (squeeze * size0), at = y => C * (1 / deep - 1 / (y - y0 + deep)), step = 2.5;
            rg.fillStyle = rg.createPattern(tile, 'repeat'); rg.fillRect(0, 0, row.width, row.height);
            g.save(); g.globalCompositeOperation = op;
            for (let y = y0; y < h; y += step) {
                const s = size0 * (y - y0 + deep) / deep, v = at(y) % 1 * H, high = Math.max(0.7, (at(y + step) - at(y)) * H), wide = Math.min(w / s * T, row.width);
                g.globalAlpha = a * clamp((y - y0) / 20 + 0.1); g.drawImage(row, (row.width - wide) / 2, v, wide, high, w / 2 - wide / T * s / 2, y, wide / T * s, step + 0.4);
            }
            g.restore();
        };
        // a spike of rock hanging from (x, y), or standing on it (long < 0): lit on one side
        p.spike = (x, y, wide, long, light, dark, side = 1) => {
            const n = 5, L = [], M = [], Q = [];
            for (let i = 0; i <= n; i++) { const k = i / n, b = wide / 2 * Math.pow(1 - k, 1.25) * (i && i < n ? rnd(0.8, 1.2) : 1); L.push([x - b, y + long * k]); Q.push([x + b, y + long * k]); M.push([x - side * b * 0.25 * (i && i < n ? rnd(0.3, 1.6) : 1), y + long * k]); }
            p.shape([...L, ...M.slice().reverse()], side > 0 ? dark : light); p.shape([...M, ...Q.slice().reverse()], side > 0 ? light : dark);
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
        // darker at the top and the bottom, where there is text: on a wide page only over and under the jar
        p.calm = (colour, top, bottom) => {
            const { jar, floor } = view, mid = jar.x + jar.w / 2, soft = [[0, 1], [0.2, 0.96], [0.4, 0.8], [0.6, 0.5], [0.8, 0.18], [1, 0]];
            const part = (y, rx, ry, a) => { g.save(); g.translate(mid, y); g.scale(rx, ry); g.fillStyle = p.rad(0, 0, 1, ...soft.map(([k, v]) => [k, rgba(colour, a * v)])); g.fillRect(-1, -1, 2, 2); g.restore(); };
            const band = (y0, y1, a) => { g.fillStyle = p.lin(0, y0, 0, y1, ...soft.map(([k, v]) => [k, rgba(colour, a * v)])); g.fillRect(0, Math.min(y0, y1), w, Math.abs(y1 - y0)); };
            if (view.wide) { part(jar.y * 0.2, jar.w * 1.4, jar.y * 1.5, top); part(h, jar.w * 1.3, Math.max((h - floor) * 1.35, (h - view.words) * 1.7), bottom); return; }
            // (the shade at the bottom is there from a little above the words in the tray, wherever that is; it comes up behind the jar if need be)
            band(0, jar.y + jar.h * 0.3, top); const y = Math.min(view.words - 12, h - 40); band(y, y - Math.max(64, (y - floor) * 1.1), bottom); g.fillStyle = rgba(colour, bottom); g.fillRect(0, y, w, h - y);
        };
        return p;
    }

    // a tile of cells (n by m of them on a tile of w by h px that repeats without a seam): `line` gives how strong the picture is
    // for how far a point is from the border between two cells (0: on it). Nets of light under water, cracks in lava.
    function cells(w, h, n, m, R, colour, line) {
        const at = Array.from({ length: n * m }, () => [R(), R()]), c = sheet(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), [r0, g0, b0] = rgb(colour);
        for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
            const u = x / w * n, v = y / h * m, a = Math.floor(u), b = Math.floor(v); let d1 = 9, d2 = 9;
            for (let q = b - 1; q <= b + 1; q++) for (let p = a - 1; p <= a + 1; p++) {
                const o = at[(q + m) % m * n + (p + n) % n], dx = p + o[0] - u, dy = q + o[1] - v, d = dx * dx + dy * dy;
                if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
            }
            im.data[i] = r0; im.data[i + 1] = g0; im.data[i + 2] = b0; im.data[i + 3] = 255 * clamp(line(Math.sqrt(d2) - Math.sqrt(d1)));
        }
        g.putImageData(im, 0, 0);
        return c;
    }

    // smooth noise, 0 to 1, and the same in four sizes on top of each other: clouds
    function noise(R) {
        const n = 64, at = Float32Array.from({ length: n * n }, () => R());
        const one = (x, y) => { const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), i = a & 63, j = (b & 63) * n, k = (a + 1) & 63, l = ((b + 1) & 63) * n; return lerp(lerp(at[j + i], at[j + k], s), lerp(at[l + i], at[l + k], s), t); };
        return (x, y) => one(x, y) * 0.5 + one(x * 2.03 + 11, y * 2.03 + 7) * 0.27 + one(x * 4.1 + 3, y * 4.1 + 19) * 0.15 + one(x * 8.3 + 29, y * 8.3 + 5) * 0.08;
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

    // The first place a new player sees: a cave of deep blue stone full of amethysts that shine, near and far, and one warm
    // lantern on the left, whose light lies on the cold stone and catches in the crystals
    SCENES.rocks = {
        glass: '#dccbff', wave: '#d2a8ff', dark: ['#7c66f6', '#120938', 0.1, 0.42], air: ['#1b125c', '#2b1c84', '#331f86', 0.58],
        // (what shines through the glass: [x, y on the page, how far, colour, how strong])
        through(p) { const [x, y, l] = this.lamp(p); return p.wide ? [] : [[x, y + l * 0.62, l * 3.4, '#ff7426', 0.6], [x, y + l * 0.62, l * 1.1, '#ffa03c', 0.9]]; },
        lamp: p => p.wide ? [p.jar.x * 0.4, p.h * 0.17, 92] : [p.w * 0.105, p.h * 0.215, 58],
        hues: { pale: ['#6b3ff0', '#a273ff', '#dcbcff', '#ffffff'], violet: ['#3d1299', '#8239ee', '#c893ff', '#faeeff'], pink: ['#72148a', '#d64ce0', '#ffa2f6', '#fff2fe'], blue: ['#152c96', '#3f7cf6', '#9fcdff', '#f2faff'], deep: ['#1c0a62', '#5122b4', '#9a5ff6', '#ead0ff'] },
        // the crystals close to us: [x, y of the foot, how long, how it leans, colour, how many]
        near(p) {
            const { w, h, jar, floor: F } = p;
            return p.wide ? [[jar.x * 0.26, F + 34, 196, 0.12, 'violet', 7], [jar.x * 0.02, F - 40, 250, 0.5, 'deep', 6], [w - jar.x * 0.3, F + 40, 226, -0.14, 'violet', 8], [w - 4, F - 30, 260, -0.46, 'deep', 6], [jar.x * 0.6, F + 56, 92, 0.1, 'pink', 5], [w - jar.x * 0.66, F + 60, 84, -0.1, 'blue', 5]]
                : [[-2, F + (h - F) * 0.45, 136, 0.4, 'violet', 6], [w + 2, F + (h - F) * 0.4, 152, -0.4, 'violet', 7], [w * 0.16, F + (h - F) * 0.36, 50, 0.16, 'pink', 5], [w * 0.85, F + (h - F) * 0.44, 46, -0.1, 'blue', 4]];
        },
        paint(p) {
            const { w, h, g, rnd, jar } = p, F = p.floor, mid = w / 2, heart = [mid + w * 0.05, h * 0.42], lamp = this.lamp(p), fire = [lamp[0], lamp[1] + lamp[2] * 0.62], { pale, violet, pink, blue, deep } = this.hues, tips = this.tips = [];
            const span = Math.max(w * 0.44, Math.min(w * 0.6, h * 0.6));
            p.sky([0, '#0e0832'], [0.36, '#36239c'], [0.62, '#2a1c84'], [1, '#0a0620']);
            p.light(...heart, h * 0.46, '#9358ff', 0.95); p.light(heart[0], heart[1] + h * 0.06, h * 0.2, '#f0b8ff', 0.6);
            // far off: a hall of light violet stone, and in its middle a crystal as big as a house
            p.soft(6, q => {
                q.rock(q.mouth(heart[0], h * 0.41, span * 0.62, h * 0.34, 26, 0.16, F - h * 0.05), ramp(['#21176e', '#4430b2', '#7f5ff0', '#e8c2ff']), { light: heart, reach: h * 0.36, gain: 0.9, base: 0.14, rings: [0, 26, 70, 150, 300] });
                q.light(heart[0], F - h * 0.17, h * 0.3, '#c17dff', 0.95);
                q.cluster(heart[0], F - h * 0.04, 7, h * 0.38, 0.02, 0.5, pale, -1); q.light(heart[0], F - h * 0.13, h * 0.16, '#ffc4ff', 0.7);
                for (const [x, l, lean, c] of [[0.24, 0.15, 0.2, pale], [0.8, 0.19, -0.2, pale], [0.64, 0.1, -0.06, pink]]) q.cluster(mid + (x - 0.5) * span * 1.7, F - h * 0.045, 5, h * l, lean, 0.5, c, lean > 0 ? 1 : -1, 0.9);
                for (const [x, l] of [[0.26, 0.14], [0.6, 0.1], [0.82, 0.17]]) q.cluster(mid + (x - 0.5) * span * 1.8, h * 0.04, 4, h * l, Math.PI + (0.5 - x) * 0.5, 0.4, pale, -1, 0.75);
            });
            // the arch in front of it: blue stone, warm where the lantern reaches it
            p.soft(2.2, q => {
                q.rock(q.mouth(mid, h * 0.43, span * 0.93, h * 0.44, 28, 0.13, F + 2), ramp(['#120b40', '#281d78', '#6a4cc0', '#c0648e', '#ffab78']), { light: fire, reach: h * 0.27, gain: 1.05, base: 0.15, rings: [0, 26, 70, 150, 300, 620] });
                for (const [x, l, lean, c] of [[-0.88, 0.3, 0.42, violet], [0.86, 0.36, -0.36, violet], [-0.6, 0.16, 0.2, pink], [0.58, 0.17, -0.16, blue]]) { q.light(mid + x * span, F - h * l * 0.4, h * l * 0.9, c[1], 0.55); q.cluster(mid + x * span, F + 2, 6, h * l, lean, 0.62, c, -1); }
                for (const [x, l, lean, c] of [[-0.72, 0.17, 2.8, deep], [0.76, 0.24, 3.5, violet], [0.24, 0.1, 3.2, blue]]) q.cluster(mid + x * span, -8, 5, h * l, lean, 0.5, c, x < 0 ? 1 : -1);
                for (let i = 0; i < 6; i++) q.spike(rnd(0, 1) * w, -6, h * 0.05, h * rnd(0.05, 0.13), '#5b49c0', '#1d1656', 1);
            });
            // the ground: slabs of dark stone with the light of the crystals on them
            p.ground(F - 22, ramp(['#090522', '#20165c', '#5a3cbc', '#e0aaff']), { light: [heart[0], F - 6], reach: Math.max(w * 0.36, 200), gain: 0.62, base: 0.1 });
            p.rock(p.mouth(mid, h * 0.45, Math.max(w * 0.5, span * 1.02), h * 0.54, 34, 0.07, F + h * 0.2), ramp(['#080420', '#1a1052', '#44309c', '#9a4a80', '#f08c5c']), { light: fire, reach: h * 0.22, gain: 1.1, base: 0.09, rings: [0, 20, 60, 140, 300, 620] });
            for (const side of [-1, 1]) p.cluster(side < 0 ? -6 : w + 6, h * 0.015, 5, Math.min(150, h * 0.15), side < 0 ? 2.5 : -2.5, 0.6, deep, -1);
            // the lantern, and its light on everything around it
            p.light(...fire, h * 0.42, '#ff6a24', 0.7); p.light(...fire, h * 0.15, '#ffc873', 0.6);
            p.light(p.wide ? lamp[0] : -w * 0.06, F + (h - F) * 0.3, Math.max(h * 0.2, 150), '#ff7a30', 0.55, 'screen', 0.7);   // (its light on the ground)
            // where the light catches a point: the glints
            for (let i = 0; i < 60 && tips.length < 12; i++) { const x = rnd(0.02, 0.98) * w, y = rnd(0.03, 0.95) * h, behind = x > jar.x - 6 && x < jar.x + jar.w + 6 && y > jar.y && y < F; if (y < jar.y || behind && tips.filter(q => q[2]).length > 2 || !behind && y > F && x > w * 0.24 && x < w * 0.76) continue; tips.push([x, y, +behind]); }
            p.calm('#0c0730', 0.6, 0.5);
            // close to us: big ones, each in its own light
            for (const [x, y, l, lean, c, n] of this.near(p)) { const hue = this.hues[c]; p.light(x, y - l * 0.36, l * 1.6, hue[1], 0.7); p.cluster(x, y, n, l, lean, 0.66, hue, -1); p.light(x + Math.sin(lean) * l * 0.36, y - l * 0.32, l * 0.62, hue[2], 0.5); }
            lantern(p, ...lamp, h); p.light(...fire, lamp[2] * 0.9, '#ffb04a', 0.5);
        },
        glow(p) {
            const { w, h } = p, lamp = this.lamp(p);
            p.soft(8, q => {
                q.light(w * 0.55, h * 0.4, h * 0.42, '#d3a8ff', 0.5, 'lighter');
                for (const [a, k] of [[-0.8, 0.26], [-0.3, 0.32], [0.35, 0.3], [0.8, 0.26]]) q.beam(w * 0.55, h * 0.34, a, h * 0.6, 18, w * 0.16 + 40, '#dfc0ff', k, 'lighter');
                q.light(w / 2, p.floor, Math.max(w * 0.6, 260), '#b98aff', 0.5, 'lighter', 0.3);
                for (const [x, y, l, , c] of this.near(p)) q.light(x, y - l * 0.4, l * 1.25, this.hues[c][1], 0.8, 'lighter');
            });
            lantern(p, ...lamp, 0, true);
        },
        life(p) {
            const mote = dot('#f2e2ff'), warm = dot('#ffc27a', 0.25), star = glint('#f6e8ff'), [lx, ly, ls] = this.lamp(p), bits = [], embers = [0, 0.2, 0.4, 0.6, 0.8].map(k => ({ k, a: k * 30 }));
            const tips = this.tips.map(([x, y]) => ({ x, y, a: p.R() * TAU, v: p.rnd(0.5, 1.1), s: p.rnd(14, 32) }));
            for (let i = 0; i < 22; i++) bits.push({ x: p.R() * p.w, y: p.R() * p.h, s: p.rnd(1.6, 4.4), v: p.rnd(4, 12), a: p.R() * TAU, b: p.rnd(1.2, 3) });
            return (g, t, dt, e) => {
                for (const b of bits) { b.y -= b.v * dt * (1 + 2.4 * e); b.x += Math.sin(t * 0.5 + b.a) * 7 * dt; if (b.y < -6) { b.y = p.h + 6; b.x = Math.random() * p.w; } const k = Math.max(0, Math.sin(t * b.b + b.a)); g.globalAlpha = 0.16 + 0.8 * k * k; const r = b.s * (0.8 + 0.7 * k); g.drawImage(mote, b.x - r, b.y - r, 2 * r, 2 * r); }
                g.globalCompositeOperation = 'lighter'; const f = ls * (1.7 + 0.12 * Math.sin(t * 7) + 0.1 * Math.sin(t * 11.3) + 0.6 * e); g.globalAlpha = 0.4; g.drawImage(warm, lx - f, ly + ls * 0.62 - f, 2 * f, 2 * f); g.globalCompositeOperation = 'source-over';
                for (const m of embers) { m.k += dt * 0.16 * (1 + 2 * e); if (m.k > 1) m.k = 0; g.globalAlpha = 0.9 * Math.sin(m.k * Math.PI); g.drawImage(warm, lx + 26 * Math.sin(t * 0.7 + m.a) * m.k + 30 * m.k - 3, ly + ls * 0.4 - m.k * p.h * 0.2 - 3, 6, 6); }
                for (const b of tips) { const k = Math.max(0, Math.sin(t * b.v * (1 + e) + b.a)) ** 6, r = b.s * (0.5 + 0.7 * k) * (1 + 0.4 * e); if (k < 0.02) continue; g.globalAlpha = k; g.drawImage(star, b.x - r, b.y - r, 2 * r, 2 * r); }
            };
        }
    };

    SCENES.crystal = {
        glass: '#bff1ff', wave: '#9feaff', dark: ['#4484b8', '#061a38', 0.18, 0.44],
        paint(p) {
            const { w, h, g, rnd, jar } = p, F = p.floor, mid = w / 2, heart = [mid + w * 0.03, h * 0.36], tips = this.tips = [];
            p.sky([0, '#0e3a70'], [0.34, '#5cc0e2'], [0.6, '#3a94c6'], [1, '#0a2750']);
            p.light(heart[0], heart[1], h * 0.5, '#e8fdff', 1);
            const span = Math.max(w * 0.44, Math.min(w * 0.6, h * 0.6));
            const ice = ['#5fb0da', '#92d8f1', '#cdf5ff', '#ffffff'], blue = ['#1c5a9a', '#3b8fcc', '#85d4f3', '#e6fcff'], deep = ['#07204a', '#114684', '#2c84c8', '#9fe9ff'], violet = ['#3b2f94', '#6c5cd6', '#b0a6ff', '#f1eeff'];
            // far off: pale halls of ice with clusters standing in the light
            p.soft(6, q => {
                q.rock(q.mouth(heart[0], h * 0.4, span * 0.62, h * 0.34, 26, 0.16, F - h * 0.05), ramp(['#2a6da8', '#58acd8', '#a5e6f8', '#ffffff']), { light: heart, reach: h * 0.4, gain: 0.9, base: 0.16, rings: [0, 26, 70, 150, 300] });
                for (const [x, l, lean] of [[0.3, 0.17, 0.12], [0.68, 0.22, -0.14], [0.5, 0.12, 0.02]]) q.cluster(mid + (x - 0.5) * span * 1.7, F - h * 0.05, 5, h * l, lean, 0.5, ice, lean > 0 ? 1 : -1, 0.85);
                for (const [x, l] of [[0.24, 0.16], [0.6, 0.12], [0.84, 0.2]]) q.cluster(mid + (x - 0.5) * span * 1.8, h * 0.04, 4, h * l, Math.PI + (0.5 - x) * 0.5, 0.4, ice, -1, 0.8);
            });
            p.soft(2.4, q => {
                q.rock(q.mouth(mid, h * 0.43, span * 0.92, h * 0.44, 28, 0.13, F + 2), ramp(['#0d3466', '#1f629f', '#4fb1de', '#d8f9ff']), { light: heart, reach: h * 0.36, gain: 0.85, base: 0.1, rings: [0, 26, 70, 150, 300, 620] });
                for (const [x, l, lean, c] of [[-0.86, 0.3, 0.42, blue], [0.88, 0.34, -0.4, blue], [-0.62, 0.17, 0.2, violet], [0.6, 0.2, -0.16, blue]]) q.cluster(mid + x * span, F + 2, 6, h * l, lean, 0.62, c, x < 0 ? 1 : -1);
                for (const [x, l, lean] of [[-0.7, 0.2, 2.8], [0.76, 0.24, 3.5], [0.2, 0.1, 3.2], [-0.24, 0.12, 3.05]]) q.cluster(mid + x * span, -8, 5, h * l, lean, 0.5, blue, x < 0 ? 1 : -1);
            });
            // a floor of ice: the hall stands in it upside down
            g.fillStyle = p.lin(0, F - 20, 0, h, [0, '#8fdcf4'], [0.16, '#3c93c8'], [0.55, '#14497f'], [1, '#081f42']); g.fillRect(0, F - 20, w, h);
            const k = g.canvas.width / w, up = Math.min(F - 20, h - F + 20);
            for (let i = 0, n = 10; i < n; i++) { g.save(); g.globalAlpha = 0.42 * Math.pow(1 - i / n, 1.3); g.translate(0, F - 20); g.scale(1, -0.8); g.drawImage(g.canvas, 0, (F - 20 - up * (i + 1) / n) * k, w * k, up / n * k, 0, -up * (i + 1) / n, w, up / n + 0.8); g.restore(); }
            g.strokeStyle = 'rgba(232, 252, 255, 0.4)'; g.lineWidth = 1;
            for (let i = 0; i < 13; i++) { let x = rnd(-0.1, 1.1) * w, y = F - 16 + rnd(0, 1) * (h - F); g.globalAlpha = rnd(0.25, 0.8); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += rnd(-60, 60); y += rnd(2, 14); g.lineTo(x, y); } g.stroke(); } g.globalAlpha = 1;
            // near: big dark crystals in the corners, with bright edges
            const near = p.wide ? [[jar.x * 0.3, F + 30, 170, 0.12, deep, 7], [jar.x * 0.02, F - 60, 230, 0.5, deep, 6], [w - jar.x * 0.34, F + 38, 190, -0.16, deep, 7], [w - 4, F - 40, 240, -0.46, deep, 6], [jar.x * 0.62, F + 50, 74, 0.1, violet, 5], [w - jar.x * 0.66, F + 56, 66, -0.1, violet, 5]]
                : [[-4, F + (h - F) * 0.42, 118, 0.42, deep, 6], [w + 4, F + (h - F) * 0.36, 134, -0.42, deep, 6], [w * 0.13, F + (h - F) * 0.36, 40, 0.2, violet, 4]];
            near.forEach(([x, y, l, lean, c, n]) => { p.light(x, y - l * 0.3, l * 1.1, '#4fc4ff', 0.25); p.cluster(x, y, n, l, lean, 0.66, c, lean > 0 ? 1 : -1); });
            for (const side of [-1, 1]) { const x = side < 0 ? -6 : w + 6; p.cluster(x, h * 0.02, 5, Math.min(150, h * 0.17), side < 0 ? 2.5 : -2.5, 0.6, deep, -side); }
            // where the light catches a point: the glints
            for (let i = 0; i < 40 && tips.length < 14; i++) { const x = rnd(0.02, 0.98) * w, y = rnd(0.03, 0.93) * h; if (x > jar.x - 6 && x < jar.x + jar.w + 6 && y > jar.y && y < F) { if (tips.filter(q => q[2]).length < 4) tips.push([x, y, 1]); } else tips.push([x, y, 0]); }
            // mist lies over the ice
            p.soft(10, q => { for (let i = 0; i < 9; i++) q.light(rnd(0, 1) * w, F + rnd(-26, 20), rnd(0.2, 0.4) * w + 40, '#e4fbff', 0.32, 'source-over', 0.16); });
            p.calm('#05183a', 0.72, 0.56);
        },
        glow(p) {
            const { w, h } = p, mid = w / 2, heart = [mid + w * 0.03, h * 0.36];
            p.soft(8, q => {
                q.light(heart[0], heart[1], h * 0.46, '#dffcff', 0.5, 'lighter');
                for (const [a, k] of [[-0.9, 0.3], [-0.4, 0.36], [0.3, 0.34], [0.8, 0.3]]) q.beam(heart[0], heart[1] - h * 0.1, a, h * 0.6, 18, w * 0.16 + 40, '#c9f8ff', k, 'lighter');
                q.light(mid, p.floor, Math.max(w * 0.6, 260), '#a8f0ff', 0.5, 'lighter', 0.3);
            });
        },
        life(p) {
            const star = glint('#c8f6ff'), flake = dot('#f0fdff'), fog = picture(64, g => { const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, 'rgba(226, 250, 255, 0.5)'); q.addColorStop(1, 'rgba(226, 250, 255, 0)'); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); });
            const tips = (this.tips || []).map(([x, y]) => ({ x, y, a: p.R() * TAU, v: p.rnd(0.5, 1.1), s: p.rnd(16, 34) })), bits = [];
            for (let i = 0; i < 16; i++) bits.push({ x: p.R() * p.w, y: p.R() * p.h, s: p.rnd(2, 5), v: p.rnd(5, 14), a: p.R() * TAU });
            return (g, t, dt, e) => {
                for (let i = 0; i < 3; i++) { const wide = p.w * 0.9 + 120, x = ((t * (7 + i * 3) + i * 0.37 * (p.w + wide)) % (p.w + wide)) - wide; g.globalAlpha = 0.34; g.drawImage(fog, x, p.floor - 34 + i * 14, wide, 62); }
                for (const b of bits) { b.y += b.v * dt * (1 + 2 * e); b.x += Math.sin(t * 0.6 + b.a) * 6 * dt; if (b.y > p.h) { b.y = -6; b.x = Math.random() * p.w; } g.globalAlpha = 0.45 + 0.3 * Math.sin(t + b.a); g.drawImage(flake, b.x - b.s, b.y - b.s, b.s * 2, b.s * 2); }
                for (const b of tips) { const k = Math.max(0, Math.sin(t * b.v * (1 + e) + b.a)) ** 6, s = b.s * (0.5 + 0.7 * k) * (1 + 0.4 * e); if (k < 0.02) continue; g.globalAlpha = k; g.drawImage(star, b.x - s, b.y - s, 2 * s, 2 * s); }
            };
        }
    };

    SCENES.ocean = {
        glass: '#a8f0ff', wave: '#8ff2ff', dark: ['#4a93b8', '#03203f', 0.16, 0.42],
        // a weed: a ribbon that grows from (x, y), long px high, bending; also drawn while it sways
        weed(g, x, y, long, wide, bend, colour, wave = 0) {
            const n = 9, at = i => { const k = i / n; return [x + bend * k * k + Math.sin(k * 6 + wave) * wide * 1.3 * k, y - long * k, wide * Math.pow(1 - k, 0.6)]; };
            g.fillStyle = colour; g.beginPath(); g.moveTo(x - wide, y);
            for (let i = 1; i < n; i++) { const a = at(i), b = at(i + 1); g.quadraticCurveTo(a[0] - a[2], a[1], (a[0] - a[2] + b[0] - b[2]) / 2, (a[1] + b[1]) / 2); }
            g.lineTo(at(n)[0], at(n)[1]);
            for (let i = n - 1; i > 0; i--) { const a = at(i), b = at(i - 1); g.quadraticCurveTo(a[0] + a[2], a[1], (a[0] + a[2] + b[0] + b[2]) / 2, (a[1] + b[1]) / 2); }
            g.fill();
        },
        // one coral of a reef, all in one colour: a fan, tubes, a brain, a table, weeds
        coral(q, x, y, s, c, kind) {
            const { g, rnd } = q;
            const fan = (x, y, l, a, d) => { const x2 = x + Math.sin(a) * l, y2 = y - Math.cos(a) * l; g.lineWidth = Math.max(1, l * 0.24); g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); if (d < 4) { fan(x2, y2, l * rnd(0.64, 0.84), a + rnd(0.2, 0.55), d + 1); fan(x2, y2, l * rnd(0.64, 0.84), a - rnd(0.2, 0.55), d + 1); } };
            g.fillStyle = g.strokeStyle = c; g.lineCap = 'round';
            if (kind === 0) fan(x, y + 3, s * 0.42, rnd(-0.15, 0.15), 0);
            else if (kind === 1) for (let i = 0; i < 5; i++) { g.save(); g.translate(x + (i - 2) * s * 0.17, y + 4); g.rotate((i - 2) * 0.17); const l = s * rnd(0.6, 1.1), t = s * 0.1; g.beginPath(); g.moveTo(-t, 0); g.quadraticCurveTo(-t * 0.5, -l * 0.6, -t * 1.2, -l); g.lineTo(t * 1.2, -l); g.quadraticCurveTo(t * 0.5, -l * 0.6, t, 0); g.fill(); g.beginPath(); g.ellipse(0, -l, t * 1.2, t * 0.5, 0, 0, TAU); g.fill(); g.restore(); }
            else if (kind === 2) { for (const [dx, r] of [[0, 0.5], [-0.5, 0.32], [0.46, 0.36]]) { g.beginPath(); g.arc(x + dx * s, y + 4, r * s, Math.PI, TAU); g.fill(); } }
            else if (kind === 3) { g.fillRect(x - s * 0.08, y - s * 0.5, s * 0.16, s * 0.56); for (const [dy, r] of [[-0.5, 0.62], [-0.78, 0.4]]) { g.beginPath(); g.ellipse(x + (r - 0.5) * s * 0.3, y + dy * s, r * s, s * 0.12, 0, 0, TAU); g.fill(); } }
            else for (let i = 0; i < 3; i++) this.weed(g, x + (i - 1) * s * 0.2, y + 4, s * rnd(1.4, 2.6), s * 0.09, rnd(-0.5, 0.5) * s, c, rnd(0, 6));
        },
        reef(q, y, high, c, s, every, frame) {   // a hill of corals; frame: how high it climbs at the sides of the page
            const { w, h, rnd } = q, far = x => Math.abs(x / w * 2 - 1), up = x => y - high * (0.5 + 0.5 * Math.sin(x * 2.1 / Math.min(w, 700) + high)) - frame * Math.pow(far(x), 5);
            const pts = [[-60, h + 60]]; for (let x = -60; x <= w + 80; x += 24) pts.push([x, up(x) + rnd(-3, 3)]); pts.push([w + 80, h + 60]); q.curve(pts, c, true);
            for (let x = rnd(-20, 10); x < w + 20; x += every * rnd(0.6, 1.4)) if (up(x) < h) this.coral(q, x, up(x), s * rnd(0.6, 1.25), c, Math.floor(rnd(0, 4.99)));
        },
        paint(p) {
            const { w, h, g, rnd, jar } = p, F = p.floor, mid = w / 2;
            p.sky([0, '#46d6d8'], [0.1, '#22a9c9'], [0.36, '#1077ab'], [0.68, '#0a4f86'], [1, '#03203f']);
            p.light(mid + w * 0.12, -h * 0.03, h * 0.66, '#c8fff2', 0.95);
            // the surface, seen from below
            p.soft(3, q => { for (let i = 0; i < 34; i++) { q.g.fillStyle = `rgba(232, 255, 250, ${rnd(0.12, 0.45)})`; q.g.beginPath(); q.g.ellipse(rnd(-0.05, 1.05) * w, rnd(0, 1) ** 2 * 0.09 * h, rnd(14, 60), rnd(1.5, 5), rnd(-0.1, 0.1), 0, TAU); q.g.fill(); } });
            // reefs going back into the blue
            p.soft(6, q => { this.reef(q, F - h * 0.13, h * 0.12, '#2c9ec0', h * 0.06, 34, h * 0.24); });
            p.soft(8, q => { for (const [x, a, k, b] of [[0.14, -0.12, 0.5, 80], [0.36, -0.03, 0.62, 110], [0.6, 0.05, 0.66, 130], [0.86, 0.15, 0.5, 100]]) q.beam(x * w + w * 0.04, -30, a, h * 0.9, 24, b + w * 0.08, '#c8fff0', k * 0.62); });
            p.soft(3, q => this.reef(q, F - h * 0.035, h * 0.09, '#137099', h * 0.065, 40, h * 0.42));
            // the sand, with a net of light on it
            g.fillStyle = p.lin(0, F - 24, 0, h, [0, '#63c1b8'], [0.2, '#2f8d9c'], [0.55, '#125474'], [1, '#052440']);
            const sand = [[-30, h + 30], [-30, F - 20]]; for (let x = -30; x <= w + 70; x += 50) sand.push([x, F - 20 + 6 * Math.sin(x * 0.017) + rnd(-2, 2)]); sand.push([w + 70, h + 30]); p.curve(sand, g.fillStyle, true);
            const net = cells(144, 144, 6, 6, p.R, '#d8fff0', d => Math.pow(clamp(1 - d * 1.25), 5));
            p.lay(net, F - 12, 96, 90, 0.34, 0.42); p.lay(net, F - 12, 141, 110, 0.32, 0.3);
            // the near reef, dark, and a few corals in their colours
            p.soft(1.6, q => p.wide ? this.reef(q, h + 34, 8, '#083d63', 70, 62, h * 0.64) : this.reef(q, F + (h - F) * 0.9, 8, '#073252', 30, 46, h * 0.22));
            const hues = [['#ff8f8a', '#8a2f56'], ['#ffc27a', '#9a4a2c'], ['#c5a2f5', '#4b2f8a']], spot = p.wide ? [[0.2, 34, 74, 0, 0], [0.58, 60, 54, 1, 1], [0.86, 70, 34, 2, 2]] : [[0.06, 0.4, 32, 0, 0], [0.17, 0.52, 22, 1, 1]];
            for (const side of [0, 1]) spot.forEach(([x, y, s, hue, kind], i) => {
                const wd = p.wide ? jar.x : w, px = side ? w - x * wd : x * wd, py = p.wide ? F + y : F + (h - F) * y, [c1, c2] = hues[(hue + side) % 3];
                this.coral(p, px, py, s, p.lin(0, py - s, 0, py + 4, [0, c1], [1, c2]), side ? (kind + 1) % 3 : kind);
            });
            p.calm('#02223f', 0.72, 0.62);
        },
        glow(p) {
            const { w, h } = p;
            p.soft(8, q => { for (const [x, a, b] of [[0.1, -0.12, 90], [0.32, -0.03, 120], [0.55, 0.04, 150], [0.78, 0.12, 110], [0.95, 0.2, 90]]) q.beam(x * w + w * 0.02, -30, a, h * 0.92, 26, b + w * 0.12, '#c8fff4', 0.4, 'lighter'); q.light(w / 2, p.floor + 10, Math.max(w * 0.6, 260), '#8ff5e6', 0.42, 'lighter', 0.3); });
        },
        life(p) {
            const ray = sheet(64, 256), rg = ray.getContext('2d'), a = rg.createLinearGradient(0, 0, 0, 256); a.addColorStop(0, 'rgba(214, 255, 246, 0.42)'); a.addColorStop(0.6, 'rgba(180, 250, 246, 0.1)'); a.addColorStop(1, 'rgba(180, 250, 246, 0)');
            rg.fillStyle = a; rg.fillRect(0, 0, 64, 256); rg.globalCompositeOperation = 'destination-in'; const b = rg.createLinearGradient(0, 0, 64, 0); b.addColorStop(0, 'rgba(0, 0, 0, 0)'); b.addColorStop(0.5, 'rgba(0, 0, 0, 1)'); b.addColorStop(1, 'rgba(0, 0, 0, 0)'); rg.fillStyle = b; rg.fillRect(0, 0, 64, 256);
            const ball = picture(16, g => { g.lineWidth = 0.14; g.strokeStyle = 'rgba(226, 252, 255, 0.85)'; g.fillStyle = 'rgba(190, 244, 255, 0.18)'; g.beginPath(); g.arc(0, 0, 0.86, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(-0.34, -0.36, 0.17, 0, TAU); g.fill(); });
            const fish = c => picture(28, g => { g.fillStyle = c; g.beginPath(); g.ellipse(0.12, 0, 0.62, 0.3, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(-0.4, 0); g.quadraticCurveTo(-0.72, -0.1, -0.92, -0.38); g.quadraticCurveTo(-0.76, 0, -0.92, 0.38); g.quadraticCurveTo(-0.72, 0.1, -0.4, 0); g.fill(); g.beginPath(); g.moveTo(-0.1, -0.24); g.quadraticCurveTo(0.06, -0.56, 0.34, -0.22); g.fill(); });
            const kind = fish('#a6ecee'), rays = [0.12, 0.36, 0.58, 0.84].map(x => ({ x, a: p.R() * TAU })), air = [], shoal = [], weeds = [];
            for (let i = 0; i < 13; i++) air.push({ x: p.R() * p.w, y: p.R() * p.h, s: p.rnd(2, 6), v: p.rnd(20, 46), a: p.R() * TAU });
            for (let i = 0; i < 7; i++) shoal.push({ dx: p.rnd(-70, 70), dy: p.rnd(-34, 34), s: p.rnd(8, 14), a: p.R() * TAU });
            for (const side of [0, 1]) for (let i = 0; i < 4; i++) { const x = p.wide ? p.jar.x * p.rnd(0.02, 0.5) : p.rnd(-4, 26); weeds.push({ x: side ? p.w - x : x, l: p.rnd(0.12, 0.27) * p.h, w: p.wide ? p.rnd(5, 8) : p.rnd(3.4, 5), a: p.R() * TAU, c: ['#0f7468', '#22a07a', '#0c5a72'][i % 3] }); }
            return (g, t, dt, e) => {
                for (const r of rays) { g.save(); g.translate(r.x * p.w, -20); g.rotate(-0.04 + 0.1 * (r.x - 0.5) * -2 + 0.045 * Math.sin(t * 0.32 + r.a)); g.globalAlpha = (0.5 + 0.3 * Math.sin(t * 0.5 + r.a)) * (0.8 + 0.6 * e); const wide = p.w * 0.12 + 60; g.drawImage(ray, -wide / 2, 0, wide, p.h * 0.95); g.restore(); }
                const x0 = ((t * 17) % (p.w + 360)) - 180, y0 = p.h * 0.3 + 34 * Math.sin(t * 0.13);
                for (const f of shoal) { g.save(); g.translate(x0 + f.dx + 6 * Math.sin(t * 0.8 + f.a), y0 + f.dy + 5 * Math.sin(t + f.a)); g.scale(1 + 0.07 * Math.sin(t * 9 + f.a), 1); g.globalAlpha = 0.6; g.drawImage(kind, -f.s, -f.s, 2 * f.s, 2 * f.s); g.restore(); }
                g.globalAlpha = 0.95; for (const q of weeds) this.weed(g, q.x, p.floor + (p.h - p.floor) * 0.6, q.l, q.w, 26 * Math.sin(t * 0.7 + q.a) * (1 + 0.6 * e), q.c, t * 1.1 + q.a);
                for (const q of air) { q.y -= q.v * dt * (1 + 2.2 * e); if (q.y < -8) { q.y = p.h + 8; q.x = Math.random() * p.w; } g.globalAlpha = 0.6; const x = q.x + 5 * Math.sin(t * 1.6 + q.a); g.drawImage(ball, x - q.s, q.y - q.s, 2 * q.s, 2 * q.s); }
            };
        }
    };

    SCENES.royal = {
        glass: '#ffe2a6', wave: '#ffd98a', dark: ['#8a4a78', '#1d0a20', 0.16, 0.42],
        // a flame that stands on (x, y), drawn a little different every time
        candles: p => p.wide ? [[p.jar.x * 0.6, p.h * 0.52, 1], [p.w - p.jar.x * 0.6, p.h * 0.52, 1]] : [[p.w * 0.075, p.h * 0.315, 0.62], [p.w * 0.925, p.h * 0.315, 0.62]],
        arms: [[-34, 10], [0, 0], [34, 10]],
        paint(p) {
            const { w, h, g, rnd, jar } = p, F = p.floor, mid = w / 2, span = Math.min(w * 0.86, h * 0.72);
            p.sky([0, '#1d0a28'], [0.35, '#571b42'], [0.7, '#3a1032'], [1, '#150713']);
            // the end of the hall: a tall window with the night behind it
            const ww = span * 0.52, top = h * 0.075, foot = h * 0.6;
            const arch = (q, x, y, ww, hh) => { q.beginPath(); q.moveTo(x - ww / 2, y + hh); q.lineTo(x - ww / 2, y + ww * 0.62); q.quadraticCurveTo(x - ww / 2, y + ww * 0.18, x, y); q.quadraticCurveTo(x + ww / 2, y + ww * 0.18, x + ww / 2, y + ww * 0.62); q.lineTo(x + ww / 2, y + hh); q.closePath(); };
            p.soft(2, q => {
                const c = q.g;
                // pillars of the hall, smaller and smaller toward the window
                for (const [k, tone] of [[0.36, 0.2], [0.52, 0.1]]) for (const side of [-1, 1]) {
                    const x = mid + side * span * k, pw = span * (k * 0.16), y = h * 0.02, f = lerp(foot + 10, F, (k - 0.3) / 0.3), lit = side < 0 ? [0.72, 0.95] : [0.05, 0.28];
                    c.fillStyle = q.lin(x - pw / 2, 0, x + pw / 2, 0, [0, '#2a0f2c'], [lit[0], mix('#8a4668', '#000000', tone)], [(lit[0] + lit[1]) / 2, mix('#e2a48c', '#5a2040', tone * 2)], [lit[1], mix('#7a3a5c', '#000000', tone)], [1, '#2a0f2c']); c.fillRect(x - pw / 2, y, pw, f - y);
                    for (const [yy, hh, kk] of [[f - pw * 0.5, pw * 0.5, 1.34], [f - pw * 0.72, pw * 0.2, 1.18], [h * 0.16, pw * 0.16, 1.2]]) { c.fillStyle = q.lin(x - pw * 0.7, 0, x + pw * 0.7, 0, [0, '#5a3010'], [lit[0], '#f3bf5a'], [1, '#6a3a14']); c.fillRect(x - pw * kk / 2, yy, pw * kk, hh); }
                }
                arch(c, mid, top - 9, ww + 26, foot - top + 9); c.fillStyle = q.lin(0, top, 0, foot, [0, '#b87a34'], [0.5, '#7a4322'], [1, '#4a2418']); c.fill();
                arch(c, mid, top, ww, foot - top); c.fillStyle = q.lin(0, top, 0, foot, [0, '#101c52'], [0.5, '#34509c'], [1, '#a9b9ea']); c.fill();
                c.save(); arch(c, mid, top, ww, foot - top); c.clip();
                for (let i = 0; i < 46; i++) { c.fillStyle = `rgba(255, 255, 255, ${rnd(0.3, 0.95)})`; const r = rnd(0.5, 1.5); c.fillRect(mid + rnd(-0.5, 0.5) * ww, top + rnd(0, 0.72) * (foot - top), r, r); }
                const mx = mid + ww * 0.2, my = top + (foot - top) * 0.34, mr = ww * 0.15; q.light(mx, my, mr * 4.4, '#cfdcff', 0.8); c.fillStyle = '#fff8e2'; c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fill(); c.fillStyle = 'rgba(206, 198, 214, 0.55)'; for (const [a, b, r] of [[-0.3, -0.2, 0.24], [0.28, 0.1, 0.17], [-0.1, 0.42, 0.15]]) { c.beginPath(); c.arc(mx + a * mr, my + b * mr, r * mr, 0, TAU); c.fill(); }
                const town = [[mid - ww, foot]]; for (let x = mid - ww / 2 - 6; x < mid + ww / 2 + 10; x += ww * 0.09) { const y = foot - rnd(0.05, 0.16) * (foot - top); town.push([x, y], [x + ww * 0.03, y - rnd(0, 26)], [x + ww * 0.06, y]); } town.push([mid + ww, foot]); q.shape(town, '#2c3a7c');
                c.restore();
                c.strokeStyle = '#3a1c2e'; c.lineWidth = Math.max(3, ww * 0.022); c.beginPath(); for (const k of [-1 / 6, 1 / 6]) { c.moveTo(mid + ww * k, top + ww * 0.1); c.lineTo(mid + ww * k, foot); } for (const k of [0.34, 0.62]) { c.moveTo(mid - ww / 2, lerp(top, foot, k)); c.lineTo(mid + ww / 2, lerp(top, foot, k)); } c.stroke();
                arch(c, mid, top, ww, foot - top); c.lineWidth = Math.max(4, ww * 0.03); c.strokeStyle = '#d99a48'; c.stroke();
                c.fillStyle = q.lin(0, foot - 8, 0, F + 8, [0, '#8a4a34'], [0.16, '#4a1f34'], [1, '#331028']); c.fillRect(0, foot, w, F - foot + 10);
            });
            // the floor: dark marble squares, the window's light lying on it
            g.fillStyle = p.lin(0, F - 30, 0, h, [0, '#5a2340'], [0.3, '#34122e'], [1, '#12060f']); g.fillRect(0, F - 30, w, h);
            const far = F - h * 0.16;
            for (let r = 0; r < 9; r++) for (let c = -9; c < 9; c++) if ((r + c) & 1) {
                const y0 = F - 30 + (h - F + 60) * Math.pow(r / 9, 1.5), y1 = F - 30 + (h - F + 60) * Math.pow((r + 1) / 9, 1.5), s = span * 0.16, x = (c, y) => mid + c * s * (y - far) / (F - far);
                p.shape([[x(c, y0), y0], [x(c + 1, y0), y0], [x(c + 1, y1), y1], [x(c, y1), y1]], `rgba(214, 130, 120, ${0.2 * (1 - r / 11)})`);
            }
            for (const [k, a] of [[0.35, 0.2], [0.6, 0.17], [0.85, 0.14]]) p.soft(14, q => q.beam(mid + ww * 0.06, top + (foot - top) * 0.3, 0.1, h * 0.75, ww * k, ww * (0.6 + k * 1.1), '#b9ccff', a * 1.3));
            p.soft(8, q => q.light(mid, F + 16, span * 0.6, '#a9bcff', 0.4, 'screen', 0.24));
            // curtains, held back by golden ropes
            for (const side of [-1, 1]) {
                const wd = p.wide ? jar.x * 0.52 : w * 0.15, X = d => side < 0 ? d : w - d, tie = h * (p.wide ? 0.55 : 0.46), n = 7;
                for (let i = n - 1; i >= 0; i--) {
                    const a = i / n, b = (i + 1.25) / n, k = i % 2, x = (q, y) => { const v = y / h; return X(wd * (y < tie ? lerp(q * 1.45, q * 0.5, Math.pow(y / tie, 1.6)) : lerp(q * 0.5, q * 0.98, Math.pow((y - tie) / (h - tie), 0.6)))); };
                    const pts = []; for (let j = 0; j <= 12; j++) pts.push([x(b, j / 12 * h * 1.02), j / 12 * h * 1.02 - 6]); for (let j = 12; j >= 0; j--) pts.push([x(a, j / 12 * h * 1.02), j / 12 * h * 1.02 - 6]);
                    p.shape(pts, p.lin(0, 0, 0, h, [0, k ? '#6a0f26' : '#4a0a20'], [0.4, k ? '#c62c40' : '#7a1430'], [0.52, k ? '#8a1a32' : '#4a0a20'], [0.7, k ? '#a82038' : '#64102a'], [1, '#26060f']));
                }
                g.strokeStyle = '#e7ad4a'; g.lineWidth = p.wide ? 6 : 3.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(X(-4), tie - 6); g.quadraticCurveTo(X(wd * 0.4), tie + 12, X(wd * 0.68), tie - 4); g.stroke();
                const tx = X(wd * 0.62), ts = p.wide ? 11 : 6; g.fillStyle = '#f0bd5c'; g.beginPath(); g.arc(tx, tie + ts, ts * 0.7, 0, TAU); g.fill(); p.shape([[tx - ts * 0.7, tie + ts * 1.5], [tx + ts * 0.7, tie + ts * 1.5], [tx + ts, tie + ts * 4], [tx - ts, tie + ts * 4]], p.lin(0, tie + ts, 0, tie + ts * 4, [0, '#ffd98a'], [1, '#a8661e']));
            }
            // candlesticks
            for (const [x, y, s] of this.candles(p)) {
                const c = g; c.lineCap = 'round'; p.light(x, y - 26 * s, 150 * s, '#ff9d4a', 0.5);
                for (const [lw, col] of [[7 * s, '#7a4414'], [3.4 * s, '#f0b850']]) { c.strokeStyle = col; c.lineWidth = lw; for (const [dx, dy] of this.arms) { c.beginPath(); if (dx) { c.moveTo(x, y + 44 * s); c.quadraticCurveTo(x + dx * s, y + 46 * s, x + dx * s, y + (dy + 16) * s); } else { c.moveTo(x, y + 16 * s); c.lineTo(x, y + (p.wide ? 210 : 74) * s); } c.stroke(); } }
                if (p.wide) { p.shape([[x - 30 * s, y + 224 * s], [x + 30 * s, y + 224 * s], [x + 10 * s, y + 200 * s], [x - 10 * s, y + 200 * s]], '#c78a34'); }
                for (const [dx, dy] of this.arms) { const cx = x + dx * s, cy = y + dy * s; c.fillStyle = '#d99c3e'; c.fillRect(cx - 7 * s, cy + 12 * s, 14 * s, 4 * s); c.fillStyle = p.lin(cx - 4 * s, 0, cx + 4 * s, 0, [0, '#fff3d6'], [1, '#d9b890']); c.fillRect(cx - 4 * s, cy - 14 * s, 8 * s, 27 * s); }
            }
            // heaps of gold in the corners
            for (const side of [-1, 1]) this.hoard(p, side < 0 ? (p.wide ? jar.x * 0.2 : -6) : w - (p.wide ? jar.x * 0.2 : -6), p.wide ? F + 62 : F + (h - F) * 0.56, p.wide ? jar.x * 0.62 : 74, p.wide ? 120 : 58, p.wide ? 120 : 46, side);
            p.calm('#170713', 0.56, 0.6);
        },
        hoard(p, x, y, wide, high, n, side) {
            const { g, rnd } = p, hill = u => Math.exp(-u * u * 2.6), coins = [];
            const pts = [[x - wide * 1.1, y + 70]]; for (let u = -1; u <= 1.01; u += 0.1) pts.push([x + u * wide, y - high * hill(u) + rnd(-2, 2)]); pts.push([x + wide * 1.1, y + 70]); p.curve(pts, p.lin(0, y - high, 0, y + 50, [0, '#c98a2c'], [0.5, '#6e3f16'], [1, '#2c1410']), true);
            for (let i = 0; i < n; i++) { const u = rnd(-1, 1); coins.push([x + u * wide, y - high * hill(u) * rnd(0.05, 1) + rnd(0, 14), p.wide ? rnd(6, 11) : rnd(4.4, 7.4), rnd(-0.5, 0.5), rnd(0.35, 0.75)]); }
            coins.sort((a, b) => a[1] - b[1]);
            for (const [cx, cy, r, turn, flat] of coins) {
                const k = clamp((y + 20 - cy) / (high + 20));
                g.save(); g.translate(cx, cy); g.rotate(turn); g.scale(1, flat); g.fillStyle = mix('#3a1d10', '#8a5518', k); g.beginPath(); g.arc(0, r * 0.34, r, 0, TAU); g.fill();
                g.fillStyle = mix('#7a4a1a', '#ffce58', k * 0.9 + rnd(0, 0.1)); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.lineWidth = r * 0.16; g.strokeStyle = mix('#a86f26', '#fff0b4', k); g.beginPath(); g.arc(0, 0, r * 0.66, 0, TAU); g.stroke(); g.restore();
            }
            const gem = (gx, gy, r, a, b) => { p.shape([[gx - r, gy - r * 0.2], [gx - r * 0.5, gy - r * 0.75], [gx + r * 0.5, gy - r * 0.75], [gx + r, gy - r * 0.2], [gx, gy + r]], b); p.shape([[gx - r, gy - r * 0.2], [gx - r * 0.5, gy - r * 0.75], [gx, gy - r * 0.2], [gx, gy + r]], a); p.shape([[gx - r * 0.5, gy - r * 0.75], [gx + r * 0.5, gy - r * 0.75], [gx, gy - r * 0.2]], '#ffffff88'); };
            const s = p.wide ? 12 : 7; gem(x - side * wide * 0.42, y - high * 0.62, s, '#ff6f86', '#a81c40'); gem(x - side * wide * 0.66, y - high * 0.2, s * 0.8, '#6fd0ff', '#1c5fae'); gem(x - side * wide * 0.2, y - high * 0.82, s * 0.7, '#8af0a8', '#1f8a4c');
        },
        glow(p) {
            const { w, h } = p, span = Math.min(w * 0.86, h * 0.72), mid = w / 2;
            p.soft(8, q => { for (const k of [0.4, 0.75]) q.beam(mid + span * 0.04, h * 0.24, 0.1, h * 0.76, span * 0.36 * k, span * (0.3 + 0.7 * k), '#c4d3ff', 0.17, 'lighter'); q.light(mid, p.floor, Math.max(w * 0.6, 260), '#ffb95a', 0.42, 'lighter', 0.36); for (const x of [0, w]) q.light(x, p.floor + 30, 190, '#ffc25a', 0.5, 'lighter'); });
            for (const [x, y, s] of this.candles(p)) for (const [dx, dy] of this.arms) p.light(x + dx * s, y + (dy - 22) * s, 80 * s, '#ffc067', 0.7, 'lighter');
        },
        life(p) {
            const fire = picture(32, g => { const q = g.createRadialGradient(0, 0.3, 0, 0, 0.1, 0.9); q.addColorStop(0, '#ffffff'); q.addColorStop(0.35, '#fff0a8'); q.addColorStop(0.7, '#ffae3c'); q.addColorStop(1, 'rgba(255, 110, 30, 0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -1); g.bezierCurveTo(0.16, -0.5, 0.52, -0.1, 0.46, 0.4); g.bezierCurveTo(0.42, 0.86, -0.42, 0.86, -0.46, 0.4); g.bezierCurveTo(-0.52, -0.1, -0.16, -0.5, 0, -1); g.fill(); });
            const mote = dot('#ffdf8a', 0.3), star = glint('#ffe9a8'), dust = [], shine = [], F = p.floor;
            for (let i = 0; i < 22; i++) dust.push({ x: p.R() * p.w, y: p.R() * p.h, s: p.rnd(1.6, 4), v: p.rnd(7, 17), a: p.R() * TAU });
            for (let i = 0; i < 9; i++) { const side = i % 2, x = p.wide ? p.jar.x * p.rnd(0.02, 0.7) : p.rnd(0, 58); shine.push({ x: side ? p.w - x : x, y: p.wide ? F + p.rnd(-40, 60) : F + (p.h - F) * p.rnd(0.34, 0.62), a: p.R() * TAU, v: p.rnd(0.5, 1), s: p.rnd(9, 18) }); }
            return (g, t, dt, e) => {
                let i = 0; for (const [x, y, s] of this.candles(p)) for (const [dx, dy] of this.arms) { const f = Math.sin(t * 9 + i * 2.1) * 0.5 + Math.sin(t * 14.3 + i) * 0.5, hh = 17 * s * (1 + 0.12 * f + 0.4 * e), ww = 10 * s; g.globalAlpha = 0.95; g.drawImage(fire, x + dx * s - ww + f * 0.8, y + (dy - 14) * s - hh * 1.72, ww * 2, hh * 2); i++; }
                for (const b of dust) { b.y += b.v * dt * (1 + 2 * e); b.x += Math.sin(t * 0.7 + b.a) * 8 * dt; if (b.y > p.h + 6) { b.y = -6; b.x = Math.random() * p.w; } g.globalAlpha = 0.25 + 0.6 * Math.max(0, Math.sin(t * 1.8 + b.a * 4)); g.drawImage(mote, b.x - b.s, b.y - b.s, 2 * b.s, 2 * b.s); }
                for (const b of shine) { const k = Math.max(0, Math.sin(t * b.v * (1 + e) + b.a)) ** 8, r = b.s * (0.4 + 0.7 * k); if (k > 0.02) { g.globalAlpha = k; g.drawImage(star, b.x - r, b.y - r, 2 * r, 2 * r); } }
            };
        }
    };

    SCENES.cosmic = {
        glass: '#d9ccff', wave: '#c9a8ff', dark: ['#8a80c8', '#0a0722', 0.1, 0.24],
        paint(p) {
            const { w, h, g, rnd } = p, mid = w / 2, big = Math.max(w, h), F = p.floor;
            p.sky([0, '#070418'], [0.5, '#0d0830'], [1, '#05030f']);
            // the nebula: two veils of gas, folded over each other, across the page from corner to corner
            const n = noise(p.R), hot = [226, 74, 170], cool = [58, 122, 236], violet = [128, 72, 228];
            p.cloud(9, (x, y) => {
                const u = x / big * 5, v = y / big * 5, a = n(u + 2, v), b = n(u + 3.1 * a + 9, v + 2.6 * a + 4), across = ((x - mid) * 0.82 + (y - h * 0.4) * 0.5) / (big * 0.3), veil = Math.exp(-across * across);
                const k = clamp((b - 0.36) * 2.6) * (0.3 + 0.9 * veil), c = clamp((n(u * 0.8 + 20, v * 0.8 + 3) - 0.3) * 2.4), from = c < 0.5 ? cool : violet, to = c < 0.5 ? violet : hot, f = c < 0.5 ? c * 2 : c * 2 - 1, light = 0.5 + 0.8 * k;
                return [lerp(from[0], to[0], f) * light, lerp(from[1], to[1], f) * light, lerp(from[2], to[2], f) * light, k * 1.05];
            });
            p.light(mid + w * 0.16, h * 0.27, big * 0.2, '#ffc4f0', 0.6); p.light(mid - w * 0.2, h * 0.5, big * 0.24, '#5f8dff', 0.35);
            for (let i = 0; i < Math.min(420, w * h / 1500); i++) { const s = p.R() ** 4 * 1.5 + 0.5; g.fillStyle = `rgba(${pickStar(p.R())}, ${rnd(0.25, 1)})`; g.fillRect(rnd(0, 1) * w, rnd(0, 1) * h, s, s); }
            for (let i = 0; i < 7; i++) p.light(rnd(0, 1) * w, rnd(0, 0.7) * h, rnd(7, 15), '#dfe6ff', 0.95);
            // a planet with rings, far away, and a small moon
            const world = (x, y, r, a, b, ring) => {
                const arc = (from, to) => { g.save(); g.translate(x, y); g.rotate(-0.4); for (const [k, lw, c] of [[1.95, 0.2, 'rgba(255, 214, 190, 0.55)'], [1.62, 0.22, 'rgba(240, 170, 190, 0.7)']]) { g.lineWidth = r * lw; g.strokeStyle = c; g.beginPath(); g.ellipse(0, 0, r * k, r * k * 0.27, 0, from, to); g.stroke(); } g.restore(); };
                if (ring) arc(Math.PI, TAU);
                g.fillStyle = p.rad(x - r * 0.4, y - r * 0.4, r * 1.5, [0, a], [0.6, b], [1, '#120a2c']); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
                g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.translate(x, y); g.rotate(-0.4); g.fillStyle = 'rgba(255, 255, 255, 0.13)'; for (const [yy, hh] of [[-0.6, 0.16], [-0.18, 0.2], [0.34, 0.12]]) g.fillRect(-r, yy * r, 2 * r, hh * r); g.restore();
                if (ring) arc(0, Math.PI);
            };
            const s = p.wide ? 1.7 : 1; world(p.wide ? w * 0.13 : w * 0.17, h * 0.24, 25 * s, '#ffcfa8', '#c25a86', true); world(p.wide ? w * 0.88 : w * 0.86, h * 0.44, 11 * s, '#e6ecff', '#7d86c4');
            // the edge of the planet below: its air glows, its night side is dark
            const R = Math.max(w * 0.95, h * 0.72), cx = mid - w * 0.1, cy = F + 16 + R;
            g.fillStyle = p.g.createRadialGradient(cx, cy, R - 4, cx, cy, R + h * 0.13); [[0, 'rgba(190, 236, 255, 0.95)'], [0.07, 'rgba(110, 178, 255, 0.62)'], [0.3, 'rgba(96, 92, 236, 0.26)'], [1, 'rgba(96, 60, 220, 0)']].forEach(([k, c]) => g.fillStyle.addColorStop(k, c)); g.beginPath(); g.arc(cx, cy, R + h * 0.13, 0, TAU); g.fill();
            g.save(); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.clip();
            g.fillStyle = g.createRadialGradient(cx, cy, R * 0.72, cx, cy, R); [[0, '#0a0724'], [0.6, '#15104a'], [0.9, '#2f3f9e'], [0.985, '#7ab4f4'], [1, '#e6fbff']].forEach(([k, c]) => g.fillStyle.addColorStop(k, c)); g.fillRect(0, F, w, h - F);
            p.cloud(6, (x, y) => { if (y < F) return [0, 0, 0, 0]; const d = (y - F) / (h - F), k = clamp((n(x / 130 + 40, y / 34 + 3) - 0.46) * 4); return [150, 190, 255, k * 0.36 * (1 - d * 0.7)]; });
            for (let i = 0; i < 70; i++) { const a = rnd(-0.6, 0.6), d = rnd(0.03, 0.4), x = cx + Math.sin(a) * R * (1 - d), y = cy - Math.cos(a) * R * (1 - d); g.fillStyle = `rgba(255, 214, 140, ${rnd(0.2, 0.75)})`; g.fillRect(x, y, 1.4, 1.1); }
            g.restore();
            p.calm('#06041a', 0.42, 0.64);
        },
        glow(p) {
            const { w, h } = p, big = Math.max(w, h);
            p.soft(8, q => { q.light(w * 0.64, h * 0.27, big * 0.3, '#ff9ae6', 0.55, 'lighter'); q.light(w * 0.26, h * 0.5, big * 0.3, '#6f9cff', 0.5, 'lighter'); q.light(w * 0.4, p.floor + 14, Math.max(w * 0.8, 300), '#a6d6ff', 0.6, 'lighter', 0.16); });
        },
        life(p) {
            const star = glint('#e6ecff'), rock = picture(20, g => { g.fillStyle = '#6a5a8c'; g.beginPath(); for (const [a, r] of [[0, 0.9], [0.8, 0.7], [1.7, 0.86], [2.6, 0.66], [3.5, 0.92], [4.4, 0.7], [5.4, 0.84]]) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.fill(); g.fillStyle = '#a99acb'; g.beginPath(); g.moveTo(-0.8, -0.1); g.lineTo(-0.2, -0.7); g.lineTo(0.5, -0.5); g.lineTo(0, -0.1); g.fill(); });
            const stars = [], rocks = []; let next = 4, shot = null;
            for (let i = 0; i < 24; i++) stars.push({ x: p.R() * p.w, y: p.R() * p.floor, s: p.rnd(4, 13), a: p.R() * TAU, v: p.rnd(0.6, 1.6) });
            for (let i = 0; i < 6; i++) rocks.push({ x: p.R() * p.w, y: p.rnd(0.1, 0.75) * p.h, s: p.rnd(3, 9), v: p.rnd(-9, 9) || 5, a: p.R() * TAU, r: p.rnd(-0.4, 0.4) });
            return (g, t, dt, e) => {
                for (const b of stars) { const k = 0.35 + 0.65 * Math.abs(Math.sin(t * b.v * (1 + e) + b.a)), r = b.s * (0.6 + 0.5 * k) * (1 + 0.4 * e); g.globalAlpha = k; g.drawImage(star, b.x - r, b.y - r, 2 * r, 2 * r); }
                for (const b of rocks) { b.x += b.v * dt * (1 + 2 * e); if (b.x < -20) b.x = p.w + 20; if (b.x > p.w + 20) b.x = -20; g.save(); g.translate(b.x, b.y); g.rotate(t * b.r + b.a); g.globalAlpha = 0.85; g.drawImage(rock, -b.s, -b.s, 2 * b.s, 2 * b.s); g.restore(); }
                // now and then a shooting star
                next -= dt * (1 + 3 * e);
                if (next < 0 && !shot) { const left = Math.random() < 0.5; shot = { x: left ? -30 : p.w + 30, y: p.h * (0.03 + 0.34 * Math.random()), vx: (left ? 1 : -1) * 520, vy: 190, k: 0 }; next = 7 + 7 * Math.random(); }
                if (shot) {
                    shot.x += shot.vx * dt; shot.y += shot.vy * dt; shot.k += dt; const x2 = shot.x - shot.vx * 0.2, y2 = shot.y - shot.vy * 0.2, q = g.createLinearGradient(shot.x, shot.y, x2, y2); q.addColorStop(0, 'rgba(255, 255, 255, 0.95)'); q.addColorStop(1, 'rgba(170, 190, 255, 0)');
                    g.globalAlpha = 1; g.strokeStyle = q; g.lineWidth = 2.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(shot.x, shot.y); g.lineTo(x2, y2); g.stroke(); if (shot.k > 2.2) shot = null;
                }
            };
        }
    };
    const pickStar = k => k < 0.7 ? '255, 255, 255' : k < 0.85 ? '190, 208, 255' : '255, 222, 196';

    SCENES.volcano = {
        glass: '#ffc49a', wave: '#ff9a4a', dark: ['#a86448', '#160709', 0.14, 0.42],
        breath: t => 0.13 * Math.sin(t * 1.05) + 0.05 * Math.sin(t * 2.3),
        paint(p) {
            const { w, h, g, rnd, jar } = p, F = p.floor, mid = w / 2, big = Math.max(w, h), n = noise(p.R);
            p.sky([0, '#120709'], [0.28, '#3a1013'], [0.5, '#8c2413'], [0.68, '#ff7a24'], [0.76, '#ffc04a'], [1, '#1a0a0a']);
            // smoke, lit from below
            p.cloud(9, (x, y) => { const u = x / big * 5, v = y / big * 6.4, a = n(u, v), b = n(u + 2.4 * a, v + 2 * a + 7), low = clamp(y / (F * 0.86)), k = clamp((b - 0.34) * 2.7) * (1 - 0.8 * Math.pow(low, 2.2)), lit = clamp((0.62 - b) * 2.2) * low; return [lerp(26, 226, lit), lerp(13, 84, lit), lerp(17, 34, lit), k * 0.95]; });
            // the volcano, with rivers of fire
            const top = h * 0.26, half = Math.min(w * 0.6, h * 0.42);
            p.soft(3.5, q => {
                const c = q.g, L = [], S = [];
                for (let i = 0; i <= 14; i++) { const k = i / 14, d = lerp(half * 0.14, half * 1.25, Math.pow(k, 1.55)); L.push([mid - d + rnd(-5, 5), lerp(top, F, k)]); S.push([mid + d + rnd(-5, 5), lerp(top, F, k)]); }
                q.light(mid, top, h * 0.26, '#ffb648', 0.95);
                q.shape([...L, ...S.reverse()], q.lin(0, top, 0, F, [0, '#5a1f18'], [0.4, '#36130f'], [1, '#6a2412']));
                for (const [x, y, b, l] of [[-0.02, 0, -0.35, 1], [0.1, 0.02, 1.5, 0.8], [-0.11, 0.03, -1.5, 0.6]]) {
                    let px = mid + x * half, py = top + y * h; const pts = [[px, py]]; for (let i = 0; i < 9 * l; i++) { py += (F - top) / 9; px += (rnd(-0.06, 0.06) + 0.05 * b) * half * (0.5 + i * 0.2); pts.push([px, py]); }
                    for (const [lw, col] of [[15, 'rgba(255, 90, 24, 0.5)'], [7, '#ff8a2a'], [2.6, '#fff0b0']]) { c.lineCap = c.lineJoin = 'round'; c.strokeStyle = col; for (let i = 1; i < pts.length; i++) { c.lineWidth = lw * (0.45 + i * 0.12); c.beginPath(); c.moveTo(...pts[i - 1]); c.lineTo(...pts[i]); c.stroke(); } }
                }
                c.fillStyle = '#ffe28a'; c.beginPath(); c.ellipse(mid, top + 2, half * 0.14, 5, 0, 0, TAU); c.fill();
                q.light(mid, F - 10, w * 0.75, '#ff8a30', 0.75, 'screen', 0.3);
            });
            // the lake of lava the volcano stands in
            g.fillStyle = p.lin(0, F - h * 0.075, 0, F + 8, [0, '#ff7a26'], [0.4, '#ffc552'], [1, '#e8481a']); g.fillRect(0, F - h * 0.075, w, h * 0.075 + 10);
            p.soft(2, q => { for (let i = 0; i < 40; i++) { q.g.fillStyle = p.R() < 0.55 ? 'rgba(110, 22, 10, 0.55)' : 'rgba(255, 244, 190, 0.6)'; q.g.beginPath(); q.g.ellipse(rnd(0, 1) * w, F - rnd(0, 0.07) * h, rnd(12, 60), rnd(1, 3), 0, 0, TAU); q.g.fill(); } });
            // walls of black rock on both sides, lit by the lake
            p.soft(1.8, q => q.rock(q.mouth(mid, h * 0.4, Math.max(w * 0.46, Math.min(w * 0.52, h * 0.6)), h * 0.5, 34, 0.12, F + 20), ramp(['#0a0608', '#1b0f12', '#4a1c18', '#f0642c']), { light: [mid, F + 10], reach: h * 0.26, gain: 0.95, base: 0.12, rings: [0, 24, 64, 140, 290, 620] }));
            if (p.wide) for (const side of [-1, 1]) for (let i = 8; i >= 0; i--) {   // pillars of basalt
                const pw = jar.x * 0.15, x = side < 0 ? i * pw * 0.9 - 8 : w - i * pw * 0.9 + 8 - pw, y = F + 40 - (8 - i) * h * 0.05 * rnd(0.6, 1.15) - rnd(0, 30), c = clamp(i / 8);
                g.fillStyle = p.lin(x, 0, x + pw, 0, [0, side < 0 ? '#120a0d' : mix('#2a1214', '#a83c1c', c * 0.6)], [0.34, side < 0 ? '#1d1114' : '#1d1114'], [0.36, side < 0 ? '#231417' : '#170d10'], [1, side < 0 ? mix('#2a1214', '#a83c1c', c * 0.6) : '#0d0709']); g.fillRect(x, y, pw, h - y);
                p.shape([[x, y], [x + pw * 0.3, y - pw * 0.16], [x + pw * 0.8, y - pw * 0.14], [x + pw, y], [x + pw * 0.7, y + pw * 0.13], [x + pw * 0.2, y + pw * 0.13]], mix('#3a2022', '#8a3a24', c * 0.5));
            }
            // black ground with cracks; what glows in them is one of the lights
            p.ground(F - 8, ramp(['#070405', '#170e11', '#35191a', '#a83a1e']), { light: [mid, F - 20], reach: Math.max(w * 0.3, 170), gain: 0.6, base: 0.16 });
            const cracks = this.cracks = cells(192, 192, 5, 5, p.R, '#ff8a2c', d => d < 0.05 ? 1 : Math.exp(-(d - 0.05) * 13) * 0.75);
            p.lay(cracks, F + 2, 190, 96, 0.36, 0.5);
            p.calm('#0c0507', 0.5, 0.42);
        },
        glow(p) {
            const { w, h } = p, F = p.floor, mid = w / 2;
            p.lay(this.cracks, F + 2, 190, 96, 0.36, 0.95, 'lighter');
            const white = sheet(192, 192), c = white.getContext('2d'); c.drawImage(this.cracks, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#fff0b0'; c.fillRect(0, 0, 192, 192);
            p.lay(white, F + 2, 190, 96, 0.36, 0.35, 'lighter');
            p.soft(8, q => { q.light(mid, h * 0.26, h * 0.2, '#ffb040', 0.75, 'lighter'); q.light(mid, F - 14, Math.max(w * 0.75, 300), '#ff7a24', 0.75, 'lighter', 0.34); q.light(mid, F + (h - F) * 0.5, w * 0.7, '#ff5a18', 0.3, 'lighter', 0.5); });
            p.g.globalCompositeOperation = 'destination-out'; p.g.fillStyle = p.lin(0, F + 10, 0, h, [0, 'rgba(0, 0, 0, 0)'], [0.4, 'rgba(0, 0, 0, 0.35)'], [1, 'rgba(0, 0, 0, 0.6)']); p.g.fillRect(0, F, w, h - F); p.g.globalCompositeOperation = 'source-over';
        },
        life(p) {
            const ember = dot('#ffb24a', 0.34), hot = dot('#ff5a1c', 0.1), bits = [];
            for (let i = 0; i < 32; i++) bits.push({ x: p.R() * p.w, k: p.R(), s: p.rnd(1.4, 3.6) * (i % 8 ? 1 : 2.6), v: p.rnd(0.05, 0.13), a: p.R() * TAU, far: i % 8 === 0 });
            return (g, t, dt, e) => {
                for (const b of bits) {
                    b.k += b.v * dt * (1 + 2.6 * e); if (b.k > 1) { b.k = 0; b.x = Math.random() * p.w; }
                    const y = p.floor + 30 - b.k * p.floor * 1.05, x = b.x + Math.sin(t * 0.9 + b.a) * 18 * b.k + Math.sin(t * 2.7 + b.a * 3) * 4, r = b.s * (1.5 - b.k * 0.7) * (1 + 0.4 * e);
                    g.globalAlpha = (b.far ? 0.4 : 0.95) * Math.min(1, b.k * 8) * (1 - b.k) ** 0.6 * (0.7 + 0.3 * Math.sin(t * 11 + b.a * 7)); g.drawImage(b.far ? hot : ember, x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2);
                }
            };
        }
    };

    // A dusk of big square dots: everything is drawn in cells of 5 px, with few colours, one dithered into the next.
    // Its pictures are only as big as their cells, and the page shows them unsmoothed (index.html, .coarse)
    SCENES.pixel = {
        glass: '#ffd6f2', wave: '#ffb4e2', dark: ['#6d5aa6', '#120a2e', 0.14, 0.4], coarse: 1 / 5,
        // draws in cells: [canvas width, height, the ground's row, fill(x, y, w, h, colour)]
        cells(p, g) { g.setTransform(1, 0, 0, 1, 0, 0); return [g.canvas.width, g.canvas.height, Math.round(p.floor / 5), (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); }]; },
        // a small picture written in letters, one for each cell
        sprite(put, x, y, rows, colours) { rows.forEach((r, j) => [...r].forEach((k, i) => { if (colours[k]) put(x + i, y + j, 1, 1, colours[k]); })); },
        paint(p) {
            const { g, rnd } = p, [W, H, F, put] = this.cells(p, g), hor = Math.round(F * 0.9), big = p.wide ? 1.7 : 1;
            const sky = ['#120e36', '#1d1650', '#2e1e6c', '#482a86', '#6e3796', '#a0479a', '#d6618c', '#f98a78', '#ffb873', '#ffe09a'].map(rgb), bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], im = g.createImageData(W, H);
            for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) { const k = Math.round(clamp(Math.pow(clamp(y / hor), 1.15) * 9 + (bayer[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.95, 0, 9)), c = sky[k]; im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255; }
            g.putImageData(im, 0, 0);
            for (let i = 0; i < W * 0.42; i++) { const x = rnd(0, W), y = rnd(0, hor * 0.5); put(x, y, 1, 1, y < p.jar.y / 5 ? '#6a5ab8' : p.pick(['#ffffff', '#b9a6ff', '#8f7be0'])); }
            // the sun, with stripes cut out of it as it goes down
            const sx = Math.round(W * 0.55), sy = Math.round(hor * 0.68), r = Math.round(15 * big);
            for (let y = -r; y <= r; y++) { const k = (y + r) / (2 * r), half = Math.floor(Math.sqrt(r * r - y * y + r * 0.6)); if (k > 0.52 && (y + r) % Math.round(4 * big) < Math.round(1.4 * big * k)) continue; put(sx - half, sy + y, half * 2 + 1, 1, k < 0.3 ? '#fff6c2' : k < 0.55 ? '#ffe28c' : k < 0.78 ? '#ffc06a' : '#ff9a62'); }
            // hills behind hills, in steps
            const hills = (base, high, step, long, body, edge, seed) => { const at = []; for (let x = 0; x < W; x += step) { const y = Math.round(base - high * (0.5 + 0.32 * Math.sin(x / long + seed) + 0.18 * Math.sin(x / long * 2.7 + seed * 3))); at.push(y); put(x, y, step, H - y, body); put(x, y, step, 1, edge); } return x => at[clamp(Math.floor(x / step), 0, at.length - 1)]; };
            hills(hor - 6, 34 * big, 2, 17 * big, '#8a3f94', '#b4559c', 1); const mid = hills(hor + 2, 24 * big, 2, 13 * big, '#55307f', '#7a419a', 4);
            // a castle with light in its windows
            const cx = Math.round(W * (p.wide ? 0.17 : 0.2)), cy = mid(cx) + 3, dark = '#38205f';
            for (const [x, w, t] of [[0, 5, 20], [5, 9, 11], [14, 6, 27], [20, 8, 13], [28, 5, 18]]) { put(cx + x, cy - t, w, t + 6, dark); for (let i = 0; i < w; i += 2) put(cx + x + i, cy - t - 1, 1, 1, dark); put(cx + x + (w >> 1), cy - t + 4, 1, 2, '#ffd97a'); if (t > 15) put(cx + x + (w >> 1), cy - t + 9, 1, 2, '#ffb35c'); }
            const near = hills(F + 1, 15 * big, 2, 11 * big, '#28356e', '#3d5a96', 2);
            for (let i = 0; i < W / 9; i++) { const x = Math.round(rnd(0, W)), y = near(x) + 1, t = Math.round(rnd(7, 13)); for (let j = 0; j < t; j++) { const half = Math.floor((j % 4 + j * 0.42) * 0.62); put(x - half, y - t + j, half * 2 + 1, 1, j % 4 === 3 ? '#1d2c60' : '#24407a'); } }
            // the ground: grass on top, then stones, darker and darker, with something shining here and there
            put(0, F - 1, W, H, '#241a44');
            for (let y = F + 3, row = 0; y < H; y += 5, row++) for (let x = (row & 1 ? -5 : 0) - 1; x < W; x += 10) {
                const k = clamp((y - F) / (H - F)), tone = rnd(-0.12, 0.12); put(x, y, 9, 4, mix('#5a3f86', '#1b1236', k * 1.1 + tone)); put(x, y, 9, 1, mix('#7a59aa', '#2a1d4c', k * 1.1 + tone)); put(x + 1, y + 3, 8, 1, mix('#452f6c', '#140c2a', k * 1.1 + tone));
                if (p.R() < 0.09 && (p.wide ? Math.abs(x - W / 2) > p.jar.w / 10 : y > (p.words + 40) / 5 || y < (p.words - 16) / 5)) { const c = p.pick(['#5ff0e0', '#ff7ac0', '#ffd45c']); put(x + 3, y + 1, 2, 2, mix(c, '#241a44', 0.25 + k * 0.45)); put(x + 3, y + 1, 1, 1, '#ffffff'); }
            }
            put(0, F - 1, W, 2, '#6fe06a'); put(0, F + 1, W, 2, '#3fae5c'); for (let x = 0; x < W; x += 2) { const t = Math.floor(rnd(0, 3)); put(x, F + 3, 1 + (x % 3 ? 1 : 0), t, '#2f8a56'); if (p.R() < 0.3) put(x, F - 2 - (p.R() < 0.4 ? 1 : 0), 1, 2, '#8df07c'); }
            g.setTransform(W / p.w, 0, 0, H / p.h, 0, 0); p.calm('#120a2c', 0.3, 0.5); g.setTransform(1, 0, 0, 1, 0, 0);
            const shroom = ['..rrrr..', '.rrwrrr.', 'rwrrrrwr', 'rrrrwrrr', '..cccc..', '..ckck..', '..cccc..'], bush = ['...gg...gg..', '.ggllgggllg.', 'gllggglggggg', 'gggggggggggg'], c = { r: '#ff5d73', w: '#fff3e0', c: '#ffdcb0', k: '#4a2a3a', g: '#2f9a58', l: '#63cf6c' };
            this.sprite(put, p.wide ? W * 0.27 : 0, F - 8, shroom, c); this.sprite(put, p.wide ? W * 0.72 : W - 9, F - 5, bush, c); if (p.wide) { this.sprite(put, W * 0.06, F - 5, bush, c); this.sprite(put, W * 0.9, F - 8, shroom, c); }
        },
        glow(p) {
            p.light(p.w * 0.55, p.floor * 0.62, p.h * 0.34, '#ffb27a', 0.6, 'lighter'); p.light(p.w / 2, p.floor, Math.max(p.w * 0.7, 260), '#8effa0', 0.35, 'lighter', 0.22);
            
        },
        life(p) {
            const W = Math.round(p.w / 5), F = Math.round(p.floor / 5), clouds = [], stars = [], flies = [], birds = [{ x: 0.2, y: 0.24, v: 5 }, { x: 0.7, y: 0.3, v: 4 }];
            for (let i = 0; i < 4; i++) clouds.push({ x: p.R() * W, y: p.rnd(0.05, 0.42) * F, v: p.rnd(0.8, 2.2), w: Math.round(p.rnd(14, 26)) });
            for (let i = 0; i < 12; i++) stars.push({ x: p.R() * W, y: p.wide ? p.R() * F * 0.45 : p.rnd(p.jar.y / 5, F * 0.55), a: p.R() * TAU, v: p.rnd(0.6, 1.8) });
            for (let i = 0; i < 12; i++) flies.push({ x: p.R() * W, k: p.R(), v: p.rnd(0.06, 0.16), a: p.R() * TAU });
            return (g, t, dt, e) => {
                g.save(); const [, , , put] = this.cells(p, g);
                for (const s of stars) if (Math.sin(t * s.v * (1 + e) + s.a) > 0.2) { put(s.x, s.y, 1, 1, '#ffffff'); if (Math.sin(t * s.v * (1 + e) + s.a) > 0.85) { put(s.x - 1, s.y, 3, 1, '#d9ccff'); put(s.x, s.y - 1, 1, 3, '#d9ccff'); } }
                g.globalAlpha = 0.5;
                for (const c of clouds) { c.x += c.v * dt; if (c.x > W + 4) c.x = -c.w - 4; for (const [dx, dy, k, col] of [[0.3, 0, 0.36, '#ffc4e0'], [0.14, 1, 0.7, '#ffb0d2'], [0, 2, 1, '#f49ac4'], [0.06, 3, 0.86, '#c877b4']]) put(c.x + dx * c.w, c.y + dy, Math.round(k * c.w), 1, col); }
                g.globalAlpha = 1;
                for (const b of birds) { const x = ((b.x * W + t * b.v) % (W + 20)) - 10, y = b.y * F + Math.sin(t * 0.7 + b.v) * 2, up = Math.sin(t * 9 + b.v) > 0; put(x, y, 1, 1, '#1b1240'); put(x - 2, y + (up ? -1 : 0), 2, 1, '#1b1240'); put(x + 1, y + (up ? -1 : 0), 2, 1, '#1b1240'); }
                for (const f of flies) { f.k += f.v * dt * (1 + 2.5 * e); if (f.k > 1) { f.k = 0; f.x = Math.random() * W; } if (Math.sin(t * 5 + f.a) > -0.4) put(f.x + Math.sin(t + f.a) * 2, F - 2 - f.k * F * 0.5, 1, 1, f.k < 0.5 ? '#fff3a0' : '#ffb87a'); }
                g.restore();
            };
        }
    };

    // A theatre of cut paper: sheets with a wavy hole, one behind the other, each lighter than the one in front of it
    SCENES.odd = {
        glass: '#ffe9d2', wave: '#ffdc9a', dark: ['#d0609a', '#38103c', 0.12, 0.4], air: ['#7a2a86', '#b03c80', '#7c2468', 0.62],
        // shapes to cut out, round (0, 0), about 1 big: a star, a moon, a heart, a flower, a drop
        cut: {
            star: g => { for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, r = i % 2 ? 0.5 : 1; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); },
            moon: g => { g.arc(0, 0, 0.95, 0.5, TAU - 0.5); g.arc(0.46, 0, 0.63, -0.8, 0.8, true); g.closePath(); },
            heart: g => { g.moveTo(0, 0.95); g.bezierCurveTo(-1.5, -0.1, -0.75, -1.25, 0, -0.42); g.bezierCurveTo(0.75, -1.25, 1.5, -0.1, 0, 0.95); },
            flower: g => { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.moveTo(Math.cos(a) * 0.55 + 0.42, Math.sin(a) * 0.55); g.arc(Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.42, 0, TAU); } g.moveTo(0.5, 0); g.arc(0, 0, 0.5, 0, TAU); },
            drop: g => { g.moveTo(0, -1); g.bezierCurveTo(0.35, -0.35, 0.8, 0, 0.8, 0.36); g.arc(0, 0.36, 0.8, 0, Math.PI); g.bezierCurveTo(-0.8, 0, -0.35, -0.35, 0, -1); }
        },
        paint(p) {
            const { w, h, g, rnd } = p, F = p.floor, mid = w / 2, cy = h * 0.42;
            // a sheet of paper: its shadow falls on what is behind it, light catches its edge
            const paper = (path, colour, rule = 'nonzero', deep = 1) => {
                for (const [d, a] of [[13, 0.06], [9, 0.08], [6, 0.09], [3, 0.11]]) { g.save(); g.translate(d * 0.25, d * deep); g.fillStyle = `rgba(58, 12, 48, ${a})`; g.beginPath(); path(g); g.fill(rule); g.restore(); }
                g.fillStyle = colour; g.beginPath(); path(g); g.fill(rule); g.lineWidth = 1.2; g.strokeStyle = 'rgba(255, 255, 255, 0.28)'; g.stroke();
            };
            const smoothly = pts => c => { const n = pts.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; c.moveTo(...m(pts[n - 1], pts[0])); for (let i = 0; i < n; i++) c.quadraticCurveTo(...pts[i], ...m(pts[i], pts[(i + 1) % n])); c.closePath(); };
            const piece = (kind, x, y, s, turn, colour) => paper(c => { c.save(); c.translate(x, y); c.rotate(turn); c.scale(s, s); this.cut[kind](c); c.restore(); }, colour, 'nonzero', 0.5);
            p.sky([0, '#fff3d2'], [0.5, '#ffe3ae'], [1, '#ffc48c']);
            // the sun and its rays, clouds, hills
            const sx = mid + w * 0.08, sy = h * 0.33, sr = Math.min(w * 0.17, h * 0.12);
            for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; p.shape([[sx, sy], [sx + Math.cos(a - 0.1) * h, sy + Math.sin(a - 0.1) * h], [sx + Math.cos(a + 0.1) * h, sy + Math.sin(a + 0.1) * h]], 'rgba(255, 196, 96, 0.3)'); }
            paper(c => c.arc(sx, sy, sr * 1.3, 0, TAU), '#ffd98a'); paper(c => c.arc(sx, sy, sr, 0, TAU), '#ffb648');
            const cloud = (x, y, s, c) => paper(q => { for (const [dx, dy, r] of [[-1, 0.1, 0.55], [-0.3, -0.25, 0.75], [0.5, -0.1, 0.62], [1.1, 0.15, 0.45]]) { q.moveTo(x + (dx + r) * s, y + dy * s); q.arc(x + dx * s, y + dy * s, r * s, 0, TAU); } q.rect(x - 1.1 * s, y, 2.3 * s, 0.6 * s); }, c, 'nonzero', 0.6);
            const wide = Math.min(w, 760); cloud(mid - wide * 0.27, h * 0.24, wide * 0.07, '#fffaf0'); cloud(mid + wide * 0.3, h * 0.45, wide * 0.055, '#fff1de');
            const hill = (y, a, b, k, c) => { const pts = [[-90, h + 90]]; for (let x = -90; x <= w + 90; x += 45) pts.push([x, y + Math.sin(x / a + k) * b + Math.sin(x / a * 2.3 + k) * b * 0.3]); pts.push([w + 90, h + 90]); paper(smoothly(pts), c, 'nonzero', -0.7); };
            hill(h * 0.55, 120, 26, 1, '#a8dcb8'); hill(h * 0.61, 90, 22, 3, '#5cb8a6'); hill(h * 0.68, 105, 18, 5, '#2f8f94');
            // the theatre: sheet by sheet toward the front
            const sheets = ['#ffc49a', '#fb9a80', '#ee6c72', '#c84470', '#8e2c62', '#561a4a'];
            sheets.forEach((c, i) => {
                const k = i / 5, rx = w * lerp(p.wide ? 0.3 : 0.37, p.wide ? 0.475 : 0.55, k), ry = h * lerp(0.25, 0.375, k), n = 9 + i, turn = rnd(0, 6), pts = [];
                for (let j = 0; j < n * 4; j++) { const a = j / (n * 4) * TAU, wave = 1 + (j % 4 === 0 ? 0.055 : j % 4 === 2 ? -0.05 : 0) + 0.03 * Math.sin(a * 3 + turn), e = 0.72; pts.push([mid + Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), e) * rx * wave, cy + Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), e) * ry * wave]); }
                const hole = smoothly(pts); paper(q => { q.rect(-40, -40, w + 80, h + 80); hole(q); }, c, 'evenodd');
            });
            // on the stage: cut flowers and leaves in the corners
            for (const side of [0, 1]) { const X = x => side ? w - x : x, s = p.wide ? 2 : 1; for (const [x, y, r, turn, kind, c] of [[10, 0.97, 30, 0.5, 'drop', '#2f8f94'], [40, 1.0, 24, 0.9, 'drop', '#5cb8a6'], [18, 0.93, 13, 0.2, 'flower', side ? '#ffc14f' : '#ff8f8a'], [48, 0.975, 10, 0.6, 'flower', side ? '#ff8f8a' : '#ffc14f']]) piece(kind, X(x * s), h * y, r * s, side ? -turn : turn, c); }
            p.calm('#370c32', 0.62, 0.46);
        },
        glow(p) {
            const { w, h } = p; p.soft(8, q => { q.light(w * 0.58, h * 0.33, h * 0.42, '#ffe2a0', 0.75, 'lighter'); q.light(w / 2, p.floor, Math.max(w * 0.6, 260), '#ffb08a', 0.4, 'lighter', 0.3); });
        },
        life(p) {
            const shapes = [], kinds = ['star', 'moon', 'heart', 'drop', 'flower', 'star'], colours = ['#ffd45c', '#fff3d6', '#ff7d8c', '#6fd0c4', '#ffab5e', '#c9a2f0'], bits = [], W2 = Math.min(p.w, 1100);
            const at = p.wide ? [[-0.42, 0.42], [-0.33, 0.27], [-0.24, 0.5], [0.25, 0.3], [0.34, 0.52], [0.43, 0.25]] : [[-0.4, 0.3], [-0.24, 0.22], [-0.33, 0.47], [0.25, 0.27], [0.38, 0.38], [0.31, 0.55]];
            at.forEach(([x, y], i) => shapes.push({ x: p.w / 2 + x * W2, y: y * p.h, s: p.wide ? 19 : 15, a: i * 1.7, c: colours[i], pic: picture(64, g => { g.save(); g.translate(0.05, 0.1); g.scale(0.84, 0.84); g.fillStyle = 'rgba(60, 14, 50, 0.3)'; g.beginPath(); this.cut[kinds[i]](g); g.fill(); g.restore(); g.scale(0.84, 0.84); g.fillStyle = colours[i]; g.beginPath(); this.cut[kinds[i]](g); g.fill(); g.lineWidth = 0.05; g.strokeStyle = 'rgba(255, 255, 255, 0.6)'; g.stroke(); }) }));
            for (let i = 0; i < 14; i++) bits.push({ x: p.R() * p.w, y: p.R() * p.h, s: p.rnd(2.5, 5), v: p.rnd(9, 20), a: p.R() * TAU, c: colours[i % 6] });
            return (g, t, dt, e) => {
                // shapes on strings, swinging
                for (const s of shapes) { g.save(); g.translate(s.x, -10); g.rotate(0.05 * Math.sin(t * 0.9 + s.a) * (1 + 1.6 * e)); g.globalAlpha = 0.5; g.fillStyle = '#7a2a56'; g.fillRect(-0.6, 0, 1.2, s.y + 10 - s.s); g.globalAlpha = 1; g.translate(0, s.y + 10); g.rotate(0.22 * Math.sin(t * 0.8 + s.a * 2)); g.drawImage(s.pic, -s.s, -s.s, 2 * s.s, 2 * s.s); g.restore(); }
                // scraps of paper, falling and turning over
                for (const b of bits) { b.y += b.v * dt * (1 + 2 * e); if (b.y > p.h + 8) { b.y = -8; b.x = Math.random() * p.w; } g.save(); g.translate(b.x + 12 * Math.sin(t * 0.8 + b.a), b.y); g.rotate(t * 0.8 + b.a); g.scale(1, Math.cos(t * 2.1 + b.a)); g.globalAlpha = 0.75; g.fillStyle = b.c; g.fillRect(-b.s, -b.s * 0.7, 2 * b.s, 1.4 * b.s); g.restore(); }
            };
        }
    };

    // A city at night, and under the jar the board it all runs on: the jar is the chip, light runs along the lines that leave it
    SCENES.cyber = {
        glass: '#a8f4ff', wave: '#62e8ff', dark: ['#3a78a4', '#030a1c', 0.18, 0.42],
        // the lines: each a list of corners, down out of the jar, and on a wide page out of its sides as well
        lines(p) {
            const { h, jar, floor: F } = p, out = [], n = 14, mid = jar.x + jar.w / 2, deep = h - F, k = p.wide ? 0.5 : 0.42;
            for (let i = 0; i < n; i++) {
                const q = i - (n - 1) / 2, far = Math.abs(q) / (n / 2), side = Math.sign(q), x = mid + q * jar.w / n, bend = deep * (0.12 + 0.4 * (1 - far)), go = deep * k * far;
                out.push([[x, F - 4], [x, F + bend], [x + side * go, F + bend + go], [x + side * go, i % 3 === 1 ? F + bend + go + (deep - bend - go) * 0.45 : h + 8]]);
            }
            if (p.wide) for (const side of [-1, 1]) for (let j = 0; j < 8; j++) {
                const q = j - 3.5, x = side < 0 ? jar.x - p.wall : jar.x + jar.w + p.wall, y = jar.y + jar.h * (0.5 + q / 9), a = 30 + 24 * (3.5 - Math.abs(q)), go = Math.abs(q) * 30, end = j % 3 === 1 ? 90 : jar.x;
                out.push([[x, y], [x + side * a, y], [x + side * (a + go), y + Math.sign(q) * go], [x + side * (a + go + end), y + Math.sign(q) * go]]);
            }
            return out;
        },
        trace(g, l) { g.moveTo(...l[0]); for (let i = 1; i < l.length; i++) g.lineTo(...l[i]); },
        // a row of towers standing on height y; light: how many of their windows are lit
        towers(q, y, high, body, edge, win, light, wide, frame) {
            const { g, rnd, w } = q;
            for (let x = rnd(-30, 0); x < w + 10;) {
                const ww = wide * rnd(0.7, 1.4), far = Math.abs((x + ww / 2) / w * 2 - 1), hh = high * rnd(0.5, 1) * (1 + frame * far * far), top = y - hh;
                g.fillStyle = body; g.fillRect(x, top, ww, hh + 4);
                const cut = rnd(0, 1); if (cut < 0.35) g.fillRect(x + ww * 0.2, top - ww * 0.22, ww * 0.6, ww * 0.24); else if (cut < 0.6) { g.fillRect(x + ww * 0.46, top - ww * 0.7, ww * 0.08, ww * 0.7); } else if (cut < 0.75) q.shape([[x, top + 1], [x + ww, top + 1], [x + ww, top - ww * 0.35]], body);
                g.fillStyle = edge; g.fillRect(x, top, 1.4, hh); g.fillRect(x, top, ww, 1.2);
                const sx = Math.max(5, wide * 0.13), sy = sx * 1.35;
                for (let yy = top + sy; yy < y - sy; yy += sy) for (let xx = x + sx * 0.7; xx < x + ww - sx * 0.8; xx += sx) if (q.R() < light) { g.globalAlpha = rnd(0.3, 0.95); g.fillStyle = q.R() < 0.8 ? win : '#ffc066'; g.fillRect(xx, yy, sx * 0.5, sy * 0.42); }
                g.globalAlpha = 1; x += ww + rnd(0, wide * 0.12);
            }
        },
        paint(p) {
            const { w, h, g, rnd, jar } = p, F = p.floor, mid = w / 2, hor = F - h * 0.09;
            p.sky([0, '#030818'], [0.3, '#071c40'], [0.55, '#0d4a72'], [0.72, '#1b93a8'], [0.76, '#041428'], [1, '#020814']);
            for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(190, 240, 255, ${rnd(0.15, 0.6)})`; g.fillRect(rnd(0, w), rnd(0, h * 0.4), 1.3, 1.3); }
            // a great ring of light over the city
            const rr = Math.min(w * 0.33, h * 0.2), ry = h * 0.37; p.light(mid, ry, rr * 2.3, '#3fd8f0', 0.5);
            for (const [lw, a] of [[12, 0.12], [6, 0.2], [2, 0.8]]) { g.lineWidth = lw; g.strokeStyle = `rgba(150, 246, 255, ${a})`; g.beginPath(); g.arc(mid, ry, rr, 0, TAU); g.stroke(); }
            g.lineWidth = 1; g.strokeStyle = 'rgba(120, 236, 255, 0.4)'; g.setLineDash([3, 7]); g.beginPath(); g.arc(mid, ry, rr * 0.86, 0, TAU); g.stroke(); g.setLineDash([26, 14]); g.beginPath(); g.arc(mid, ry, rr * 1.12, 0, TAU); g.stroke(); g.setLineDash([]);
            p.soft(4, q => this.towers(q, hor + 30, h * 0.24, '#11587c', '#2b8fae', '#8ff4ff', 0.3, 40, 0.3));
            p.light(mid, hor, w * 0.7, '#35e0ea', 0.55, 'screen', 0.35);
            p.soft(1.8, q => this.towers(q, F + 6, h * 0.24, '#08304e', '#1c7294', '#6fe9ff', 0.3, 48, 0.9));
            p.light(mid, F, w * 0.8, '#1fb6cc', 0.4, 'screen', 0.24);
            if (p.wide) this.towers(p, F + 34, h * 0.12, '#041a30', '#155a7a', '#4fdcf6', 0.34, 74, 4.4); else this.towers(p, F + 4, h * 0.05, '#041a30', '#155a7a', '#4fdcf6', 0.34, 40, 5.5);
            // the board: a dark plate with its lines, their ends, and small parts
            g.fillStyle = p.lin(0, F - 2, 0, h, [0, '#0a3350'], [0.12, '#062138'], [1, '#020b18']); g.fillRect(0, F + (p.wide ? 26 : 0), w, h);
            g.strokeStyle = 'rgba(110, 236, 255, 0.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, F + (p.wide ? 26 : 0)); g.lineTo(w, F + (p.wide ? 26 : 0)); g.stroke();
            g.lineJoin = 'round'; const all = this.lines(p);
            for (const [lw, c] of [[4.5, 'rgba(6, 40, 66, 0.9)'], [2.2, '#126a8e'], [0.8, 'rgba(120, 236, 255, 0.55)']]) { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); all.forEach(l => this.trace(g, l)); g.stroke(); }
            all.forEach((l, i) => { const [x, y] = l[3]; if (y < h) { g.fillStyle = '#041a30'; g.strokeStyle = '#46d6ee'; g.lineWidth = 1.8; g.beginPath(); g.arc(x, y, 4.6, 0, TAU); g.fill(); g.stroke(); } });
            for (let i = 0; i < (p.wide ? 14 : 7); i++) { const x = rnd(0, w), y = F + (p.wide ? 40 : 14) + rnd(0, 1) * (h - F - 40), a = rnd(9, 24); if (Math.abs(x - mid) < jar.w * 0.3) continue; g.fillStyle = '#0a2c46'; g.fillRect(x, y, a, a * 0.55); g.strokeStyle = 'rgba(90, 210, 236, 0.45)'; g.lineWidth = 1; g.strokeRect(x, y, a, a * 0.55); }
            p.calm('#020916', 0.5, 0.5);
        },
        glow(p) {
            const { w, h, g } = p, rr = Math.min(w * 0.33, h * 0.2);
            p.soft(8, q => { q.light(w / 2, h * 0.37, rr * 2.4, '#5fe8ff', 0.5, 'lighter'); q.light(w / 2, p.floor, Math.max(w * 0.7, 280), '#2fd6e8', 0.6, 'lighter', 0.24); });
            const all = this.lines(p); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round';
            for (const [lw, c] of [[9, 'rgba(60, 200, 240, 0.12)'], [4, 'rgba(80, 224, 250, 0.25)'], [1.6, 'rgba(190, 252, 255, 0.8)']]) { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); all.forEach(l => this.trace(g, l)); g.stroke(); }
        },
        life(p) {
            const all = this.lines(p).map(l => { const long = [0]; for (let i = 1; i < 4; i++) long.push(long[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])); return { l, long }; });
            const at = (q, d) => { d = clamp(d, 0, q.long[3]); let i = 1; while (i < 3 && d > q.long[i]) i++; const k = (d - q.long[i - 1]) / ((q.long[i] - q.long[i - 1]) || 1); return [lerp(q.l[i - 1][0], q.l[i][0], k), lerp(q.l[i - 1][1], q.l[i][1], k)]; };
            const cyan = dot('#8ff6ff', 0.25), warm = dot('#ffc766', 0.25), runs = [], win = [], air = [];
            for (let i = 0; i < (p.wide ? 18 : 12); i++) runs.push({ q: p.pick(all), d: -p.rnd(0, 260), v: p.rnd(70, 130), pic: i % 4 ? cyan : warm });
            for (let i = 0; i < 9; i++) { const x = p.wide ? p.jar.x * p.rnd(0.04, 0.9) : p.rnd(0, 0.5) * p.w; win.push({ x: i % 2 ? p.w - x : x, y: p.floor - p.rnd(0.04, p.wide ? 0.4 : 0.16) * p.h, a: p.R() * TAU, v: p.rnd(0.3, 1.1) }); }
            for (let i = 0; i < 3; i++) air.push({ x: p.R(), y: p.rnd(0.1, 0.42) * p.h, v: p.rnd(12, 26) * (i % 2 ? 1 : -1), a: i * 2 });
            return (g, t, dt, e) => {
                g.globalCompositeOperation = 'lighter';
                for (const w of win) if (Math.sin(t * w.v + w.a) > 0) { g.globalAlpha = 0.8; g.fillStyle = '#ffd08a'; g.fillRect(w.x, w.y, 4, 5); }
                for (const a of air) { const span = p.w + 80, x = (((a.x * span + t * a.v * (1 + e)) % span) + span) % span - 40, y = a.y + 6 * Math.sin(t * 0.5 + a.a), on = Math.sin(t * 5 + a.a) > 0; g.globalAlpha = 0.9; g.drawImage(on ? warm : cyan, x - 4, y - 4, 8, 8); g.globalAlpha = 0.3; g.fillStyle = '#8ff6ff'; g.fillRect(a.v > 0 ? x - 16 : x, y - 0.6, 16, 1.2); }
                for (const r of runs) {
                    r.d += r.v * dt * (1 + 2.4 * e); if (r.d > r.q.long[3] + 40) { r.d = -30 - Math.random() * 160 * (1 - e); r.q = all[Math.floor(Math.random() * all.length)]; }
                    if (r.d < 0) continue;
                    for (let i = 0; i < 5; i++) { const d = r.d - i * 7; if (d < 0 || d > r.q.long[3]) continue; const [x, y] = at(r.q, d), s = 5.5 - i * 0.8; g.globalAlpha = 0.95 - i * 0.19; g.drawImage(r.pic, x - s, y - s, 2 * s, 2 * s); }
                }
                g.globalCompositeOperation = 'source-over';
            };
        }
    };

    // A wet street at night, looking down it: signs of light on both sides, and all of them again in the wet road.
    // They light up in turn, on the beat of the song (Sound.beat)
    SCENES.neon = {
        glass: '#ffc6f0', wave: '#ff74d4', dark: ['#7c4588', '#0c0416', 0.12, 0.4],
        // how the street runs: a point `side` (-1 to 1) across, `up` (0 the road, 1 the roofs) high, z (1 near, 9 far) away
        view(p) { const { w, h, floor: F } = p, mid = w / 2, vy = F - h * 0.17, X = w * (p.wide ? 0.5 : 0.62), G = h - vy, H = vy * 1.35; return { mid, vy, at: (side, up, z) => [mid + side * X / z, vy + G * (1 - up) / z - H * up / z] }; },
        signs: [[-1, 1.55, 0.6, 'heart', '#ff4fae', 0], [1, 1.5, 0.74, 'star', '#ffe25a', 1], [-1, 1.6, 0.3, 'bolt', '#43e4ff', 1], [1, 1.65, 0.4, 'moon', '#b48cff', 0], [-1, 2.7, 0.62, 'gem', '#6dffa8', 0], [1, 2.8, 0.55, 'arrow', '#ff9a4a', 1], [-1, 2.8, 0.3, 'ring', '#ff6fd0', 1], [1, 2.9, 0.28, 'heart', '#43e4ff', 0]],
        // the shapes as bent tubes of light, round (0, 0), about 1 big
        tube: {
            heart: SCENES.odd.cut.heart, star: SCENES.odd.cut.star, moon: SCENES.odd.cut.moon,
            bolt: g => { for (const [x, y] of [[0.2, -1], [-0.6, 0.15], [-0.05, 0.15], [-0.25, 1], [0.6, -0.25], [0.05, -0.25]]) g.lineTo(x, y); g.closePath(); },
            gem: g => { g.moveTo(-0.95, -0.25); g.lineTo(-0.5, -0.8); g.lineTo(0.5, -0.8); g.lineTo(0.95, -0.25); g.lineTo(0, 0.95); g.closePath(); g.moveTo(-0.95, -0.25); g.lineTo(0.95, -0.25); g.moveTo(-0.35, -0.25); g.lineTo(0, 0.95); g.lineTo(0.35, -0.25); },
            arrow: g => { for (const [x, y] of [[-0.35, -0.95], [0.35, -0.95], [0.35, 0], [0.85, 0], [0, 0.95], [-0.85, 0], [-0.35, 0]]) g.lineTo(x, y); g.closePath(); },
            ring: g => { g.arc(0, 0, 0.9, 0, TAU); g.moveTo(0.5, 0); g.arc(0, 0, 0.5, 0, TAU); }
        },
        places(p) { const v = this.view(p), big = Math.min(p.w * 0.2, 150); return this.signs.map(([side, z, up, kind, c, turn]) => { const [x, y] = v.at(side, up, z), [, foot] = v.at(side, 0, z), s = big / z; return { x: x - side * s * 0.85, y, s, foot, kind, c, turn }; }); },
        lamp(g, q, a) {   // one sign: a few wide, faint lines under a thin bright one, and a frame round it
            g.save(); g.translate(q.x, q.y); g.scale(q.s * 0.6, q.s * 0.6); g.lineJoin = g.lineCap = 'round';
            for (const [lw, k, c] of [[0.62, 0.1, q.c], [0.4, 0.16, q.c], [0.24, 0.4, q.c], [0.12, 1, mix(q.c, '#ffffff', 0.72)]]) { g.globalAlpha = a * k; g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); this.tube[q.kind](g); g.stroke(); g.beginPath(); g.moveTo(-1.35, -1.6); g.arcTo(1.6, -1.6, 1.6, 1.6, 0.4); g.arcTo(1.6, 1.6, -1.6, 1.6, 0.4); g.arcTo(-1.6, 1.6, -1.6, -1.6, 0.4); g.arcTo(-1.6, -1.6, 1.6, -1.6, 0.4); g.closePath(); g.globalAlpha *= 0.5; g.stroke(); }
            g.restore();
        },
        paint(p) {
            const { w, h, g, rnd } = p, { mid, vy, at } = this.view(p), all = this.places(p);
            p.sky([0, '#0b0418'], [0.4, '#310d48'], [0.62, '#9c2478'], [0.7, '#ff6fb0'], [1, '#0a0414']);
            p.light(mid, vy, h * 0.42, '#ff5cb4', 0.75); p.light(mid, h * 0.12, h * 0.3, '#5a2a9a', 0.5);
            // the far end of the street, in the haze
            p.soft(4, q => { for (let i = 0; i < 9; i++) { const x = mid + rnd(-0.16, 0.16) * w, ww = rnd(10, 24); q.g.fillStyle = mix('#c2408c', '#7a2470', rnd(0, 1)); q.g.fillRect(x, vy - rnd(0.05, 0.2) * h, ww, h * 0.24); } });
            // the houses on both sides, far to near
            const zs = [7, 4.8, 3.4, 2.45, 1.8, 1.3, 0.9];
            for (const side of [-1, 1]) for (let i = 0; i < zs.length - 1; i++) {
                const a = zs[i], b = zs[i + 1], up = rnd(0.7, 1.12), near = i / 5, body = mix('#8a2a74', '#120722', Math.pow(near, 0.55));
                const quad = (u0, u1, k0, k1, c) => p.shape([at(side, u0, lerp(a, b, k0)), at(side, u1, lerp(a, b, k0)), at(side, u1, lerp(a, b, k1)), at(side, u0, lerp(a, b, k1))], c);
                quad(0, up, 0, 1.02, body); g.lineWidth = 1; g.strokeStyle = mix(body, '#ff8ad0', 0.35); g.beginPath(); g.moveTo(...at(side, up, a)); g.lineTo(...at(side, up, b)); g.lineTo(...at(side, 0, b)); g.stroke();
                const rows = 8, cols = 3; for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) { const u = r / rows * up, lit = p.R(); quad(u + 0.012, u + 0.055, (c + 0.25) / cols, (c + 0.8) / cols, lit < 0.2 ? '#ffc27a' : lit < 0.42 ? '#c94fb4' : mix(body, '#000000', 0.35)); }
                quad(0.015, 0.085, 0.12, 0.9, p.pick(['#ff7ac4', '#ffb06a', '#6fd8ff', '#a46cff'])); quad(0.09, 0.105, 0.05, 0.97, mix(body, '#ffffff', 0.2));   // (a shop window)
            }
            // the wet road: the street again, upside down, drawn out and torn by the ripples
            const k = g.canvas.height / h, roadY = vy + 8;
            p.shape([at(-1, 0, 9), at(1, 0, 9), [w + 60, h + 10], [w + 60, h + 40], [-60, h + 40], [-60, h + 10]], '#0c0518');
            for (let i = 0, n = 26; i < n; i++) { const y0 = roadY + (h - roadY) * i / n, dy = (h - roadY) / n, src = Math.max(0, roadY - (y0 - roadY) * 1.15 - dy); g.save(); g.globalAlpha = 0.6 * Math.pow(1 - i / n, 0.8); g.drawImage(g.canvas, 0, src * k, w * k, dy * 1.15 * k, rnd(-3, 3) * (i / n), y0, w, dy + 0.6); g.restore(); }
            p.soft(6, q => { for (const s of all) { const y = s.foot + (s.foot - s.y) * 0.42; q.g.save(); q.g.translate(s.x, y); q.g.scale(1, 3.1); q.light(0, 0, s.s * 1.15, s.c, 0.8, 'screen'); q.g.restore(); } q.light(mid, roadY + 10, w * 0.4, '#ff7ac0', 0.7, 'screen', 0.4); });
            for (let i = 0; i < 46; i++) { const y = lerp(roadY + 8, h, Math.pow(p.R(), 0.8)), kk = (y - roadY) / (h - roadY), x = rnd(0, w); g.fillStyle = p.R() < 0.6 ? 'rgba(10, 3, 20, 0.5)' : 'rgba(255, 190, 236, 0.16)'; g.fillRect(x, y, rnd(20, 90) * (0.4 + kk), 0.8 + kk * 1.4); }
            p.light(mid, vy + 4, w * 0.5, '#ff8ac8', 0.5, 'screen', 0.35);
            for (const s of all) { p.light(s.x, s.y, s.s * 2.1, s.c, 0.42); this.lamp(g, s, 0.75); }
            p.calm('#0a0316', 0.55, 0.5);
        },
        glow(p) {
            const { mid, vy } = this.view(p); p.soft(8, q => { q.light(mid, vy, p.h * 0.36, '#ff66bc', 0.6, 'lighter'); q.light(mid, p.floor, Math.max(p.w * 0.6, 260), '#ff5ab8', 0.42, 'lighter', 0.28); for (const s of this.places(p)) q.light(s.x, s.y, s.s * 2.4, s.c, 0.4, 'lighter'); });
        },
        life(p) {
            const all = this.places(p).map(s => ({ ...s, pic: picture(96, g => { g.scale(0.42, 0.42); this.lamp(g, { ...s, x: 0, y: 0, s: 1 / 0.6 }, 1); }) })), rain = [], rings = [];
            for (let i = 0; i < 20; i++) rain.push({ x: p.R() * p.w, y: p.R() * p.h, l: p.rnd(12, 30), v: p.rnd(560, 900) });
            for (let i = 0; i < 5; i++) rings.push({ x: p.R() * p.w, y: p.floor + p.rnd(0.1, 1) * (p.h - p.floor), k: p.R(), v: p.rnd(0.7, 1.3) });
            let beats = 0, was = 0;
            return (g, t, dt, e) => {
                const b = typeof Sound !== 'undefined' && Sound.beat ? Sound.beat() : null, phase = b ? b.phase : t * 1.6 % 1;
                if (phase < was - 0.3) beats++; was = phase;
                g.globalCompositeOperation = 'lighter';
                for (const s of all) { const on = s.turn === (beats & 1), a = on ? 0.3 + (0.6 + 0.3 * e) * Math.exp(-phase * 2.4) : 0.22, r = s.s * 1.43; g.globalAlpha = a; g.drawImage(s.pic, s.x - r, s.y - r, 2 * r, 2 * r); g.globalAlpha = a * 0.4; g.drawImage(s.pic, s.x - r, s.foot + (s.foot - s.y) * 0.42 - r * 1.6, 2 * r, 3.2 * r); }
                g.strokeStyle = '#ffd6f2'; g.lineWidth = 1; g.globalAlpha = 0.24; g.beginPath();
                for (const r of rain) { r.y += r.v * dt; r.x -= r.v * dt * 0.09; if (r.y > p.h) { r.y = -r.l; r.x = Math.random() * p.w * 1.1; } g.moveTo(r.x, r.y); g.lineTo(r.x + r.l * 0.09, r.y - r.l); }
                g.stroke();
                for (const q of rings) { q.k += dt * q.v; if (q.k > 1) { q.k = 0; q.x = Math.random() * p.w; } g.globalAlpha = 0.34 * (1 - q.k); g.beginPath(); g.ellipse(q.x, q.y, 3 + 16 * q.k, 1 + 4.4 * q.k, 0, 0, TAU); g.stroke(); }
                g.globalCompositeOperation = 'source-over';
            };
        }
    };

    // A garden at the end of a warm day: a small house with light in its windows, trees, stepping stones, flowers
    SCENES.pets = {
        glass: '#fff3cf', wave: '#ffe99c', dark: ['#8c8a4c', '#122410', 0.26, 0.46],
        home: p => p.wide ? { x: p.jar.x * 0.5, y: p.floor - 8, s: Math.min(1.9, p.jar.x / 190) } : { x: p.w * 0.3, y: p.floor - p.h * 0.05, s: 0.9 },
        // the panes of light in the house: [x, y, w, h] from the middle of its foot
        panes: [[-37, -40, 20, 20], [18, -40, 20, 20], [-6, -84, 12, 12]],
        flower(g, x, y, s, c, lean) {
            g.strokeStyle = '#2f7a3c'; g.lineWidth = s * 0.16; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x, y - s * 1.4, x + lean * s, y - s * 2.5); g.stroke();
            const cx = x + lean * s, cy = y - s * 2.5; g.fillStyle = c; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU - 0.3; g.beginPath(); g.ellipse(cx + Math.cos(a) * s * 0.44, cy + Math.sin(a) * s * 0.44, s * 0.42, s * 0.3, a, 0, TAU); g.fill(); } g.fillStyle = '#ffdc62'; g.beginPath(); g.arc(cx, cy, s * 0.27, 0, TAU); g.fill();
        },
        paint(p) {
            const { w, h, g, rnd } = p, F = p.floor, H0 = this.home(p), sun = [w * 0.68, F - h * 0.2];
            p.sky([0, '#1c4a58'], [0.2, '#3f8078'], [0.42, '#a9c484'], [0.6, '#ffe39c'], [1, '#ffcb70']);
            p.light(...sun, h * 0.5, '#fff6cc', 1);
            p.soft(6, q => { for (let i = 0; i < 13; i++) { const x = rnd(-0.1, 1.1) * w, y = rnd(0.12, 0.42) * h; q.g.fillStyle = `rgba(255, 238, 190, ${rnd(0.16, 0.42)})`; for (let j = 0; j < 4; j++) { q.g.beginPath(); q.g.ellipse(x + j * 24, y + rnd(-5, 5), rnd(24, 46), rnd(5, 11), 0, 0, TAU); q.g.fill(); } } });
            // round trees, farther ones lighter; the side toward the sun shines
            const tree = (q, x, y, s, dark, lit) => {
                const c = q.g, near = x < sun[0] ? 1 : -1; c.fillStyle = mix(dark, '#4a2f1c', 0.5); c.fillRect(x - s * 0.07, y - s * 0.7, s * 0.14, s * 0.75);
                const puffs = [[0, -1.25, 0.5], [-0.4, -0.95, 0.42], [0.42, -0.98, 0.42], [0.02, -0.78, 0.48], [-0.2, -1.4, 0.34], [0.26, -1.42, 0.34]];
                c.fillStyle = dark; for (const [a, b, r] of puffs) { c.beginPath(); c.arc(x + a * s, y + b * s, r * s, 0, TAU); c.fill(); }
                c.fillStyle = lit; for (const [a, b, r] of puffs) { c.globalAlpha = 0.55; c.beginPath(); c.arc(x + (a + near * 0.1) * s, y + (b - 0.09) * s, r * s * 0.68, 0, TAU); c.fill(); } c.globalAlpha = 1;
            };
            p.soft(5, q => { for (let x = -20; x < w + 40; x += rnd(24, 52)) tree(q, x, F - h * 0.07, h * rnd(0.07, 0.12), '#9ab678', '#dcd894'); });
            p.soft(2.6, q => { q.curve([[-40, h], [-40, F - h * 0.07], [w * 0.3, F - h * 0.1], [w * 0.7, F - h * 0.065], [w + 40, F - h * 0.09], [w + 40, h]], '#84b45e', true); for (const [x, s] of p.wide ? [[0.02, 0.32], [0.33, 0.2], [0.68, 0.22], [0.8, 0.3], [0.97, 0.36]] : [[-0.02, 0.27], [0.62, 0.19], [0.84, 0.24], [1.04, 0.3]]) tree(q, x * w, F - h * 0.03, h * s, '#3f7d4a', '#a8cc6a'); });
            // the lawn, and a hedge at its far end
            for (let x = -10; x < w + 20; x += 15) { g.fillStyle = mix('#3c7f47', '#5a9c50', p.R()); g.beginPath(); g.arc(x, F - 13 + rnd(-2, 2), 14, 0, TAU); g.fill(); }
            g.fillStyle = p.lin(0, F - 14, 0, h, [0, '#8fcb5c'], [0.16, '#58a24a'], [0.5, '#2a6a38'], [1, '#0f3320']); g.fillRect(0, F - 12, w, h);
            p.light(sun[0], F + 4, w * 0.5, '#fff0a8', 0.42, 'screen', 0.2);
            // the house
            g.save(); g.translate(H0.x, H0.y); g.scale(H0.s, H0.s);
            p.shape([[-52, 0], [-52, -56], [52, -56], [52, 0]], '#e9c08c'); g.fillStyle = 'rgba(150, 84, 52, 0.3)'; g.fillRect(-52, -56, 104, 9); g.fillRect(-52, -56, 14, 56);
            p.shape([[-30, -56], [0, -104], [30, -56]], '#f3d2a0');   // (the gable)
            g.fillStyle = '#8d4a38'; g.fillRect(28, -108, 13, 32); g.fillStyle = '#6d3630'; g.fillRect(26, -111, 17, 5);
            p.shape([[-64, -52], [-40, -92], [40, -92], [64, -52], [36, -52], [0, -110], [-36, -52]], '#c0573f'); g.strokeStyle = 'rgba(90, 30, 30, 0.35)'; g.lineWidth = 1.6; for (const y of [-62, -72, -82]) { g.beginPath(); g.moveTo(-64 + (-52 - y) * 0.6, y); g.lineTo(-30, y); g.moveTo(30, y); g.lineTo(64 - (-52 - y) * 0.6, y); g.stroke(); }
            g.strokeStyle = '#ffe9c4'; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); g.moveTo(-37, -51); g.lineTo(0, -110); g.lineTo(37, -51); g.stroke();
            for (const [x, y, ww, hh] of this.panes) { g.fillStyle = '#7d4a2e'; g.fillRect(x - 2.5, y - 2.5, ww + 5, hh + 5); g.fillStyle = '#ffe48e'; g.fillRect(x, y, ww, hh); g.fillStyle = '#7d4a2e'; g.fillRect(x + ww / 2 - 0.9, y, 1.8, hh); g.fillRect(x, y + hh / 2 - 0.9, ww, 1.8); }
            g.fillStyle = '#6b3d26'; g.beginPath(); g.moveTo(-9, 1); g.lineTo(-9, -25); g.arc(0, -25, 9, Math.PI, 0); g.lineTo(9, 1); g.fill(); g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(5, -14, 1.6, 0, TAU); g.fill();
            g.restore();
            p.light(H0.x, H0.y + 6, 120 * H0.s, '#ffd678', 0.4, 'screen', 0.4);
            // stepping stones to the front, blades of grass, flowers in the corners
            for (let i = 0; i < 9; i++) { const k = (i + 0.6) / 9, y = lerp(H0.y + 8, h + 6, Math.pow(k, 1.35)), x = lerp(H0.x, w * 0.5, Math.pow(k, 0.7)) + (i % 2 ? 1 : -1) * 10 * k * (p.wide ? 2 : 1), s = lerp(6, p.wide ? 44 : 28, k); if (y < F - 8) continue; g.fillStyle = 'rgba(8, 40, 24, 0.5)'; g.beginPath(); g.ellipse(x, y + s * 0.13, s * 1.04, s * 0.4, 0, 0, TAU); g.fill(); g.fillStyle = mix('#c8bd94', '#3c5a48', k * 0.9); g.beginPath(); g.ellipse(x, y, s, s * 0.36, 0, 0, TAU); g.fill(); }
            g.lineCap = 'round'; for (let i = 0; i < (p.wide ? 260 : 130); i++) { const y = lerp(F, h, p.R()), k = (y - F) / (h - F), x = rnd(0, w), s = 4 + 9 * k; g.strokeStyle = mix(p.R() < 0.5 ? '#a8d86a' : '#4c9446', '#123a24', k * 0.75); g.lineWidth = 1 + k; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x, y - s * 0.6, x + rnd(-0.5, 0.5) * s, y - s); g.stroke(); }
            const hues = ['#ff8fb0', '#fff4e0', '#c6a2f4', '#ffb45e'];
            for (const side of [0, 1]) for (let i = 0; i < (p.wide ? 11 : 6); i++) { const x = rnd(0, p.wide ? w * 0.2 : 54), y = p.wide ? rnd(F + 26, h + 6) : F + (h - F) * rnd(0.86, 1.02); this.flower(g, side ? w - x : x, y, p.wide ? rnd(7, 11) : rnd(5, 8), hues[(i + side) % 4], rnd(-0.4, 0.4)); }
            // leaves of a near tree hang into the top corners
            for (const side of [0, 1]) for (let i = 0; i < 54; i++) { const a = p.R() * 1.5, d = Math.pow(p.R(), 0.7) * (p.wide ? 210 : 104), x = Math.cos(a) * d * 1.15, y = Math.sin(a) * d * 0.72, s = rnd(9, 17) * (p.wide ? 1.4 : 1); g.save(); g.translate(side ? w - x : x, y); g.rotate(rnd(0, 6)); g.fillStyle = mix('#12382c', '#2f6e42', p.R() * clamp(d / 120)); g.beginPath(); g.ellipse(0, 0, s, s * 0.46, 0, 0, TAU); g.fill(); g.restore(); }
            p.calm('#0a261e', 0.6, 0.58);
        },
        glow(p) {
            const { w, h } = p, H0 = this.home(p); p.soft(8, q => { q.light(w * 0.68, p.floor - h * 0.2, h * 0.42, '#ffe9a4', 0.6, 'lighter'); q.light(w / 2, p.floor + 8, Math.max(w * 0.6, 260), '#e8ff9a', 0.4, 'lighter', 0.24); });
            for (const [x, y, ww, hh] of this.panes) p.light(H0.x + (x + ww / 2) * H0.s, H0.y + (y + hh / 2) * H0.s, 40 * H0.s, '#ffd66a', 0.75, 'lighter');
        },
        life(p) {
            const H0 = this.home(p), fly = dot('#f6ff9a', 0.2), puff = dot('#fff4da', 0), flies = [], smoke = [0, 0.25, 0.5, 0.75], wing = c => picture(28, g => { g.fillStyle = c; for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(sx * 0.42, -0.25, 0.42, 0.5, sx * 0.5, 0, TAU); g.fill(); g.beginPath(); g.ellipse(sx * 0.32, 0.42, 0.3, 0.34, -sx * 0.4, 0, TAU); g.fill(); } g.fillStyle = '#4a2f2a'; g.fillRect(-0.06, -0.6, 0.12, 1.2); }), moths = [{ c: wing('#ffb0c8'), a: 0 }, { c: wing('#fff0b8'), a: 3 }];
            for (let i = 0; i < 18; i++) flies.push({ x: p.R() * p.w, y: p.wide ? p.floor + p.rnd(-0.3, 0.14) * p.h : i % 3 ? p.floor + p.R() * (p.h - p.floor) : p.R() * p.floor, a: p.R() * TAU, b: p.R() * TAU, v: p.rnd(0.5, 1.3) });
            return (g, t, dt, e) => {
                for (let i = 0; i < 4; i++) { const k = (t * 0.13 + smoke[i]) % 1, r = (5 + 15 * k) * H0.s; g.globalAlpha = 0.4 * Math.sin(k * Math.PI); g.drawImage(puff, H0.x + (34 + 18 * k * k + 4 * Math.sin(t + i * 2)) * H0.s - r, H0.y - (112 + 62 * k) * H0.s - r, 2 * r, 2 * r); }
                g.fillStyle = '#fff6c4'; this.panes.forEach(([x, y, ww, hh], i) => { g.globalAlpha = 0.22 + 0.2 * Math.sin(t * 3.1 + i * 2) * Math.sin(t * 1.3 + i); g.fillRect(H0.x + x * H0.s, H0.y + y * H0.s, ww * H0.s, hh * H0.s); });
                for (const f of flies) { const k = Math.max(0, Math.sin(t * f.v * (1.4 + e) + f.a)), r = (5 + 5 * k) * (1 + 0.5 * e); g.globalAlpha = 0.15 + 0.85 * k; g.drawImage(fly, f.x + 26 * Math.sin(t * 0.31 * f.v + f.b) - r, f.y + 15 * Math.sin(t * 0.47 * f.v + f.a) - r, 2 * r, 2 * r); }
                for (const m of moths) { const x = p.w * (0.5 + 0.44 * Math.sin(t * 0.17 + m.a)), y = p.floor + (p.wide ? -0.04 : 0.17) * p.h + 26 * Math.sin(t * 0.7 + m.a); g.save(); g.translate(x, y); g.rotate(0.3 * Math.sin(t + m.a)); g.scale(0.35 + 0.65 * Math.abs(Math.sin(t * 7 + m.a)), 1); g.globalAlpha = 0.95; g.drawImage(m.c, -8, -8, 16, 16); g.restore(); }
            };
        }
    };

    // A quiet field: waves that cross each other, thin paths round the jar, and something small running along each
    SCENES.atoms = {
        glass: '#ccffe9', wave: '#98ffd6', dark: ['#4a947d', '#03140f', 0.12, 0.34],
        // the paths: ellipses [x, y, half its length, half its width, how it is turned]
        paths(p) {
            const { w, h, bowl, jar } = p, [x, y, r] = bowl ? [bowl.x, bowl.y, bowl.r] : [jar.x + jar.w / 2, jar.y + jar.h / 2, jar.w / 2], out = [];
            for (let i = 0; i < 6; i++) out.push([x, y, r * (1.24 + 0.2 * i), r * (0.46 + 0.05 * i), i * Math.PI / 6 + 0.32]);
            for (const [cx, cy, s] of p.wide ? [[0.12, 0.22, 74], [0.88, 0.7, 92]] : [[0.1, 0.18, 40], [0.92, 0.86, 48]]) for (let i = 0; i < 3; i++) out.push([w * cx, h * cy, s, s * 0.36, i * Math.PI / 3 + 0.2]);
            return out;
        },
        paint(p) {
            const { w, h, g, rnd, jar, bowl } = p, F = p.floor, all = this.paths(p), [cx, cy, big] = all[0];
            p.sky([0, '#021613'], [0.5, '#0a4a3e'], [1, '#02100d']);
            p.light(cx, cy, Math.max(h * 0.55, big * 1.9), '#37d79c', 0.6); p.light(w * 0.08, h * 0.1, h * 0.24, '#d8ff8a', 0.16);
            // waves from two places, and the stripes where they meet
            const x1 = w * 0.1, y1 = h * 0.18, x2 = w * 0.92, y2 = h * 0.86, long = p.wide ? 13 : 9;
            p.cloud(4, (x, y) => { const a = Math.hypot(x - x1, y - y1), b2 = Math.hypot(x - x2, y - y2), v = (Math.sin(a / long) / (1 + a / 500) + Math.sin(b2 / long) / (1 + b2 / 500)) * 0.5; return [150, 255, 214, 0.11 * v + 0.05]; });
            // small crosses, a measured field
            g.strokeStyle = 'rgba(170, 255, 220, 0.2)'; g.lineWidth = 1; g.beginPath(); const step = 58; for (let y = (h / 2) % step; y < h; y += step) for (let x = (w / 2) % step; x < w; x += step) { g.moveTo(x - 3, y); g.lineTo(x + 3, y); g.moveTo(x, y - 3); g.lineTo(x, y + 3); } g.stroke();
            // the paths, and soft balls of glass in the distance
            for (const [x, y, a, b2, turn] of all) for (const [lw, k] of [[4, 0.06], [1.1, 0.3]]) { g.lineWidth = lw; g.strokeStyle = `rgba(190, 255, 226, ${k})`; g.beginPath(); g.ellipse(x, y, a, b2, turn, 0, TAU); g.stroke(); }
            const ball = (q, x, y, r, c) => { q.light(x, y, r * 2.2, c, 0.4); q.g.fillStyle = q.rad(x - r * 0.35, y - r * 0.4, r * 1.45, [0, '#ffffff'], [0.16, mix(c, '#ffffff', 0.55)], [0.55, c], [1, mix(c, '#02100d', 0.72)]); q.g.beginPath(); q.g.arc(x, y, r, 0, TAU); q.g.fill(); };
            for (const i of [6, 9]) ball(p, all[i][0], all[i][1], all[i][2] * 0.2, i === 6 ? '#ffc85c' : '#ff8a6a');
            p.soft(4, q => { for (const [x, y, r, c] of [[0.86, 0.13, 0.022, '#6fe0ff'], [0.06, 0.56, 0.03, '#8affc4'], [0.95, 0.42, 0.018, '#ffd36a'], [0.2, 0.93, 0.02, '#6fe0ff']]) ball(q, x * w, y * h, r * h, c); });
            // the bowl floats over a disc of light
            const dy = bowl ? bowl.y + bowl.r + p.foot + 10 : F, dr = jar.w * 0.3; p.light(cx, dy, dr * 1.8, '#7dffcb', 0.75, 'screen', 0.16);
            for (const [k, a] of [[1, 0.75], [0.7, 0.4], [1.32, 0.25]]) { g.lineWidth = 1.6; g.strokeStyle = `rgba(200, 255, 230, ${a})`; g.beginPath(); g.ellipse(cx, dy, dr * k, dr * k * 0.12, 0, 0, TAU); g.stroke(); }
            p.calm('#020f0c', 0.5, 0.42);
        },
        glow(p) {
            const { w, h, g } = p, all = this.paths(p), [cx, cy, big] = all[0]; p.soft(8, q => { q.light(cx, cy, big * 1.7, '#6dffc0', 0.5, 'lighter'); q.light(cx, p.floor, Math.max(w * 0.5, 240), '#8dffd2', 0.45, 'lighter', 0.24); });
            g.globalCompositeOperation = 'lighter'; for (const [x, y, a, b2, turn] of all) for (const [lw, k] of [[5, 0.1], [1.4, 0.6]]) { g.lineWidth = lw; g.strokeStyle = `rgba(190, 255, 226, ${k})`; g.beginPath(); g.ellipse(x, y, a, b2, turn, 0, TAU); g.stroke(); }
        },
        life(p) {
            const all = this.paths(p), pics = [dot('#fff0a8', 0.24), dot('#a8ffe0', 0.24), dot('#ffb89a', 0.24)], runs = all.map((q, i) => ({ q, a: p.R() * TAU, v: (i < 6 ? p.rnd(0.24, 0.5) : p.rnd(0.9, 1.5)) * (i % 2 ? 1 : -1), pic: pics[i % 3], s: i < 6 ? 6 : 4 })), rings = [0, 0.33, 0.67];
            return (g, t, dt, e) => {
                // slow waves go out from the middle
                g.strokeStyle = '#a8ffdc'; g.lineWidth = 1.4; for (const o of rings) { const k = (t * 0.07 + o) % 1; g.globalAlpha = 0.3 * (1 - k) * Math.min(1, k * 6); g.beginPath(); g.arc(all[0][0], all[0][1], all[0][2] * (0.8 + 1.9 * k), 0, TAU); g.stroke(); }
                for (const r of runs) {
                    r.a += r.v * dt * (1 + 2.4 * e); const [x, y, a, b2, turn] = r.q, c = Math.cos(turn), n = Math.sin(turn);
                    for (let i = 0; i < 4; i++) { const u = r.a - Math.sign(r.v) * i * 0.055, ex = Math.cos(u) * a, ey = Math.sin(u) * b2, s = r.s * (1 - i * 0.2) * (1 + 0.4 * e); g.globalAlpha = 0.95 - i * 0.26; g.drawImage(r.pic, x + ex * c - ey * n - s, y + ex * n + ey * c - s, 2 * s, 2 * s); }
                }
            };
        }
    };

    // The Gem Mine, whatever the set: a tunnel held up by timber, rails that run into the dark, lanterns, gems in the walls
    SCENES.mine = {
        glass: '#ffe2b4', wave: '#ffd08a', dark: ['#5f688c', '#0d1020', 0.26, 0.48],
        view(p) { const { w, h, floor: F } = p, mid = w / 2, vy = F - h * 0.15, X = w * (p.wide ? 0.42 : 0.6), G = h - vy + 20, H = vy * 1.04; return (side, up, z) => [mid + side * X / z, vy + G * (1 - up) / z - H * up / z]; },
        lamps(p) { const at = this.view(p); return p.wide ? [[...at(-0.62, 0.86, 1.25), 74], [...at(0.6, 0.84, 1.9), 46], [...at(-0.5, 0.86, 3), 28]] : [[...at(-0.5, 0.9, 1.75), 40], [...at(0.55, 0.88, 2.6), 27]]; },
        paint(p) {
            const { w, h, g, rnd } = p, F = p.floor, mid = w / 2, at = this.view(p), vy = F - h * 0.15, lamps = this.lamps(p);
            p.sky([0, '#0c0e1c'], [0.6, '#2a2a40'], [1, '#07080f']);
            p.light(mid, vy - h * 0.05, h * 0.36, '#ffbe6e', 0.95);
            const slate = ['#0d1020', '#252c48', '#4c5a82', '#e8b88a'];
            p.soft(5, q => q.rock(q.mouth(mid, vy - h * 0.09, w * 0.15 + 26, h * 0.19, 22, 0.14, vy + 14), ramp(['#3a3044', '#6a5264', '#b8845e', '#ffd493']), { light: [mid, vy - h * 0.04], reach: h * 0.2, gain: 1, base: 0.14, rings: [0, 26, 70, 150, 300] }));
            p.soft(2, q => q.rock(q.mouth(mid, h * 0.45, w * 0.27 + 24, h * 0.33, 28, 0.12, F - 10), ramp(slate), { light: [mid, vy], reach: h * 0.36, gain: 0.9, base: 0.14, rings: [0, 26, 70, 150, 300, 620] }));
            p.ground(F - 22, ramp(['#0a0c18', '#20243a', '#4c4a5c', '#d29a64']), { light: [mid, F - 10], reach: Math.max(w * 0.3, 180), gain: 0.55, base: 0.1 });
            // the rails, on their sleepers
            for (let z = 7; z > 0.9; z *= 0.86) { const a = at(-0.34, 0, z), b2 = at(0.34, 0, z), t = 17 / z; p.shape([[a[0], a[1] - t], [b2[0], b2[1] - t], [b2[0] + t, b2[1]], [a[0] - t, a[1]]], mix('#8a5f3c', '#2a1c18', clamp(1.25 - z / 5))); }
            for (const side of [-0.22, 0.22]) { const a = at(side, 0, 8), b2 = at(side, 0, 0.9), n = at(side * 1.13, 0, 0.9); p.shape([a, b2, n], p.lin(0, a[1], 0, h, [0, '#ffd9a0'], [0.4, '#a7a2ae'], [1, '#4a4c60'])); }
            // frames of timber, far to near: two posts and a beam, lit from the tunnel's end
            for (const z of [5.2, 3.3, 2.15, 1.42]) {
                const t = (p.wide ? 46 : 27) / z, near = clamp(1.3 - z / 5.4), wood = mix('#b87a48', '#3a241c', near), shine = mix('#ffcf8c', '#8a5a38', near), dark = mix('#5a3826', '#170d0d', near);
                for (const side of [-1, 1]) { const [x, y0] = at(side * 0.98, 0, z), [, y1] = at(side, 0.93, z); p.shape([[x - t / 2, y0], [x - t / 2, y1], [x + t / 2, y1], [x + t / 2, y0]], wood); g.fillStyle = shine; g.fillRect(side < 0 ? x + t * 0.3 : x - t / 2, y1, t * 0.2, y0 - y1); g.fillStyle = dark; g.fillRect(side < 0 ? x - t / 2 : x + t * 0.28, y1, t * 0.22, y0 - y1); }
                const [xl, y] = at(-1.1, 0.95, z), [xr] = at(1.1, 0.95, z); g.fillStyle = wood; g.fillRect(xl, y - t * 0.6, xr - xl, t * 1.1); g.fillStyle = shine; g.fillRect(xl, y + t * 0.34, xr - xl, t * 0.18); g.fillStyle = dark; g.fillRect(xl, y - t * 0.6, xr - xl, t * 0.22);
                for (const side of [-1, 1]) { const [x, yy] = at(side * 0.98, 0.93, z), d = t * 2.2 * -side; p.shape([[x, yy + t * 2.4], [x + d, yy + t * 0.3], [x + d + t * 0.6 * -side, yy + t * 0.3], [x, yy + t * 3.2]], wood); }
            }
            // the near rock, with gems in it
            p.rock(p.mouth(mid, h * 0.46, Math.max(w * 0.5, p.wide ? w * 0.4 : 0), h * 0.6, 34, 0.06, h + 60), ramp(slate), { light: [mid, vy], reach: h * 0.3, gain: 0.7, base: 0.06, rings: [0, 22, 62, 140, 300, 620] });
            const hues = [['#0f5f7a', '#2fb4d8', '#a8f0ff', '#f0feff'], ['#7a1f5a', '#e0529a', '#ffb0d8', '#fff0f8'], ['#1f6a3a', '#46c46a', '#b8f7c0', '#f2fff2']];
            (p.wide ? [[0.03, 0.62, 1.2, 46], [0.09, 0.95, 0.3, 58], [0.965, 0.5, -1.2, 44], [0.93, 0.97, -0.35, 62], [0.05, 0.3, 1.5, 34]] : [[0.0, 0.8, 0.7, 34], [1.0, 0.775, -0.7, 36], [0.02, 0.97, 0.4, 30], [0.99, 0.96, -0.4, 32]]).forEach(([x, y, lean, s], i) => { p.light(x * w, y * h, s * 1.5, hues[i % 3][1], 0.4); p.cluster(x * w, y * h, 4, s, lean, 0.6, hues[i % 3], lean > 0 ? 1 : -1); });
            lamps.forEach(([x, y, s]) => { p.light(x, y + s * 0.6, s * 3.6, '#ff9d3c', 0.5); lantern(p, x, y, s, s * 0.5); });
            p.calm('#090b16', 0.55, 0.5);
        },
        glow(p) { p.soft(8, q => { q.light(p.w / 2, p.floor - p.h * 0.18, p.h * 0.3, '#ffbe6a', 0.65, 'lighter'); q.light(p.w / 2, p.floor, Math.max(p.w * 0.6, 260), '#ffb45c', 0.45, 'lighter', 0.3); }); this.lamps(p).forEach(([x, y, s]) => lantern(p, x, y, s, 0, true)); },
        life(p) {
            const mote = dot('#ffe0b0'), star = glint('#e6fbff'), bits = [], shine = [], flame = dot('#ffc46a', 0.1), lamps = this.lamps(p);
            for (let i = 0; i < 20; i++) bits.push({ x: p.R() * p.w, y: p.R() * p.h, s: p.rnd(1.6, 4), v: p.rnd(4, 12), a: p.R() * TAU });
            for (let i = 0; i < 9; i++) { const x = p.rnd(0, p.wide ? 0.13 : 0.08) * p.w; shine.push({ x: i % 2 ? p.w - x : x, y: p.rnd(0.24, 0.97) * p.h, a: p.R() * TAU, v: p.rnd(0.5, 1), s: p.rnd(8, 17) }); }
            return (g, t, dt, e) => {
                g.globalCompositeOperation = 'lighter'; lamps.forEach(([x, y, s], i) => { const r = s * (1.5 + 0.12 * Math.sin(t * 7 + i * 2) + 0.1 * Math.sin(t * 11.7 + i) + 0.5 * e); g.globalAlpha = 0.45; g.drawImage(flame, x - r, y + s * 0.62 - r, 2 * r, 2 * r); }); g.globalCompositeOperation = 'source-over';
                for (const b of bits) { b.y -= b.v * dt * (1 + 2.4 * e); b.x += Math.sin(t * 0.5 + b.a) * 6 * dt; if (b.y < -6) { b.y = p.h + 6; b.x = Math.random() * p.w; } g.globalAlpha = 0.2 + 0.45 * Math.max(0, Math.sin(t * 1.2 + b.a * 3)); g.drawImage(mote, b.x - b.s, b.y - b.s, 2 * b.s, 2 * b.s); }
                for (const b of shine) { const k = Math.max(0, Math.sin(t * b.v * (1 + e) + b.a)) ** 8, r = b.s * (0.4 + 0.7 * k); if (k > 0.02) { g.globalAlpha = k; g.drawImage(star, b.x - r, b.y - r, 2 * r, 2 * r); } }
            };
        }
    };

    // ---------- the page ----------
    const root = document.documentElement, el = (tag, cls) => { const e = document.createElement(tag); e.className = cls; e.setAttribute('aria-hidden', 'true'); return e; };
    const page = el('div', ''), still = el('canvas', 'w-still'), glow = el('canvas', 'w-glow'), gold = el('canvas', 'w-gold'), life = el('canvas', 'w-life'), dim = el('i', 'w-dim');
    page.id = 'world';
    // the rays of a Fever: one small picture that turns slowly, behind the jar and in it (to turn a picture costs a phone next to nothing)
    const rays = [el('canvas', 'w-rays'), el('canvas', 'w-rays')], within = el('div', 'jar-rays');
    within.append(rays[1]); within.style.opacity = 0;
    if (typeof SWIRL !== 'undefined' && SWIRL) within.style.display = 'none';   // (a round jar has the rays behind it only)
    page.append(still, glow, gold, rays[0], life);
    const waves = [0, 1, 2, 3].map(() => { const e = el('i', 'w-wave'); page.append(e); return e; });
    page.append(dim);
    document.body.prepend(page);
    // the jar: what is seen through it and the back of its glass (under the gems), and the front of its glass (over them)
    const back = el('canvas', 'jar-back'), warm = el('canvas', 'jar-warm'), shade = el('i', 'jar-shade'), front = el('canvas', 'jar-front'), sheen = el('i', 'jar-sheen');
    const amber = el('canvas', 'jar-amber'), gilt = el('canvas', 'jar-gilt');   // (Fever: gold inside the jar, and its glass)
    board.prepend(back, warm, amber, within, shade);
    board.append(front, gilt, sheen);

    const calmer = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    let id = null, scene = null, view = null, moves = null, tint = null;

    // where everything is, in the page's px: read when something is painted, never while playing
    function look() {
        const r = board.getBoundingClientRect(), w = window.innerWidth, h = window.innerHeight, edge = board.clientLeft;
        const jar = { x: r.left + edge, y: r.top + edge, w: r.width - 2 * edge, h: r.height - 2 * edge };
        const u = jar.w / GAME_WIDTH, side = Math.max(4, Math.min(16, jar.x - 3, (w - jar.x - jar.w) - 3)) - edge;
        const wall = Math.min(11, side), foot = FLOAT || h < 640 ? 9 : 13;   // how thick the glass is, at the sides and at its bottom
        const label = document.querySelector('.tray-label'), words = label ? label.getBoundingClientRect() : { height: 0 };
        return { w, h, jar, u, words: words.height ? words.top : jar.y + jar.h + 40, wall: wall + edge, foot: foot + edge, floor: Math.min(h - 40, jar.y + jar.h + (FLOAT ? 8 : foot + edge)), wide: w > 620,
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
        const { w, h } = view, k = Math.min(1.6, window.devicePixelRatio || 1, Math.sqrt(1.4e6 / (w * h)));
        const seed = [...id].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7);
        const g = size(still, w, h, scene.coarse || k), p = brush(g, view, dice(seed));
        scene.paint(p);
        if (tint) {   // a chosen colour: the place in its hue, as light and dark as it was
            const q = p.lin(0, 0, 0, h, [0, tint.top], [1, tint.low]);
            p.wash(q, 'color', 0.62); p.wash(q, 'soft-light', 0.45);
        }
        const lit = size(glow, w, h, scene.coarse || Math.min(1, k));
        const shining = brush(lit, view, dice(seed + 1)); scene.glow(shining);
        lit.globalCompositeOperation = 'destination-out'; shining.calm('#000000', 0.78, 0.72); lit.globalCompositeOperation = 'source-over';   // (they keep off the words)
        if (tint) { lit.globalCompositeOperation = 'source-atop'; lit.globalAlpha = 0.45; lit.fillStyle = tint.edge; lit.fillRect(0, 0, w, h); }
        size(life, w, h, scene.coarse || Math.min(1.5, window.devicePixelRatio || 1));
        paintJar();
        moves = scene.life ? scene.life(brush(life.getContext('2d'), view, dice(seed + 2))) : null;
        waveLook = [tint ? tint.edge : scene.wave, '#ffd257'].map(c => `radial-gradient(closest-side, ${rgba(c, 0.5)}, ${rgba(c, 0.16)} 42%, ${rgba(c, 0.34)} 72%, ${rgba(c, 0)})`);
        golden = 0; clearTimeout(gildSoon); if (typeof FEVER !== 'undefined' && FEVER) gildSoon = setTimeout(gild, 1500);
        page.classList.toggle('coarse', !!scene.coarse);
        page.classList.add('ready');
    }

    // ---------- Fever ----------
    // The place in gold: the same picture, as light and as dark as it was, so each place stays itself, with one warm light
    // behind the jar. Painted in two steps a moment after the place, when there is time, so that Fever starts without a hitch
    let golden = 0, gildSoon = 0, goldJar = null, waveLook = [];
    function gild() {
        clearTimeout(gildSoon);
        if (golden === 0) { gildPage(); golden = 1; gildSoon = setTimeout(gild, 120); }
        else if (golden === 1) { goldJar(); goldJar = null; golden = 2; }
    }
    function gildPage() {
        const { w, h, jar, wall, foot, floor, bowl } = view, g = size(gold, w, h, scene.coarse || Math.min(1, still.width / w)), p = brush(g, view, dice(77)), mid = jar.x + jar.w / 2;
        g.imageSmoothingEnabled = !scene.coarse;
        g.drawImage(still, 0, 0, w, h);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.45; g.drawImage(glow, 0, 0, w, h); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        p.wash(p.lin(0, 0, 0, h, [0, '#d07c0c'], [0.45, '#ffb420'], [1, '#d8800e']), 'color', 0.96);
        p.wash(p.lin(0, 0, 0, h, [0, '#e8a53a'], [0.5, '#ffd87a'], [1, '#e09238']), 'soft-light', 0.7);
        p.wash(p.lin(0, 0, 0, h, [0, '#8e4800'], [0.4, '#d47c08'], [1, '#a65800']), 'screen', 0.85);
        // the light behind the jar: a glow that follows its glass, and the rays that turn round its middle
        const cy = bowl ? bowl.y : jar.y + jar.h * 0.52, far = Math.hypot(w, h) * 0.75;
        p.soft(6, q => {
            q.light(mid, cy, Math.max(jar.w * 0.95, h * 0.5), '#ffbe45', 0.55);
        }, 1, 'screen');
        p.soft(7, q => {
            q.g.strokeStyle = 'rgba(255, 206, 96, 0.8)'; q.g.lineWidth = 30; q.g.beginPath();
            if (bowl) q.g.arc(bowl.x, bowl.y, bowl.r + wall, 0, TAU); else { const l = jar.x - wall, r = jar.x + jar.w + wall, t = FLOAT ? jar.y - foot : jar.y, b = FLOAT ? jar.y + jar.h : jar.y + jar.h + foot; q.g.rect(l, t, r - l, b - t); }
            q.g.stroke();
        }, bowl ? 0.55 : 0.85, 'screen');
        p.calm('#5a2a00', 0.46, 0.52);
        paintRays(mid, cy, far);
    }

    function paintRays(x, y, far) {
        const { jar, bowl } = view, n = 512, c = rays[0], g = size(c, n, n, 1), rnd = dice(5), q = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
        [[0, 0], [0.08, 0.2], [0.3, 0.17], [0.65, 0.07], [1, 0]].forEach(([k, a]) => q.addColorStop(k, `rgba(255, 232, 150, ${a})`));
        g.fillStyle = q;
        for (let i = 0; i < 12; i++) {   // (each of three, one on the other, so that its edges are soft)
            const a = (i + 0.5 * rnd()) / 12 * TAU, b = 0.07 + 0.07 * rnd();
            for (const k of [1, 0.72, 0.42]) { g.beginPath(); g.moveTo(n / 2, n / 2); g.lineTo(n / 2 + Math.cos(a - b * k) * n, n / 2 + Math.sin(a - b * k) * n); g.lineTo(n / 2 + Math.cos(a + b * k) * n, n / 2 + Math.sin(a + b * k) * n); g.fill(); }
        }
        size(rays[1], n, n, 1).drawImage(c, 0, 0);
        const at = (e, dx, dy) => Object.assign(e.style, { left: `${x - dx - far}px`, top: `${y - dy - far}px`, width: `${2 * far}px`, height: `${2 * far}px` });
        at(rays[0], 0, 0); at(rays[1], jar.x, jar.y);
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
        const s = 5, small = sheet((w + 2 * wall) / s, (h + 2 * foot) / s), sg = small.getContext('2d'), r = still.width / view.w, sharp = !!scene.coarse;   // (a place of big dots stays one)
        sg.imageSmoothingEnabled = !sharp; sg.imageSmoothingQuality = 'high';
        sg.drawImage(still, (jar.x - wall) * r, (jar.y - foot) * r, (w + 2 * wall) * r, (h + 2 * foot) * r, 0, 0, small.width, small.height);
        const seen = g => { g.save(); g.imageSmoothingEnabled = !sharp; if (FLOAT) { g.translate(0, h); g.scale(1, -1); } g.drawImage(small, -wall, -foot, w + 2 * wall, h + 2 * foot); g.restore(); };
        // ...darker, in the place's own colour, and with less contrast, so that the gems stand out
        const [deep, dark, over, under] = scene.dark, dk = tint ? mix(dark, tint.board, 0.6) : dark, dp = tint ? mix(deep, tint.top, 0.55) : deep;
        const inside = sheet(w * 0.75 + 16, h * 0.75 + 16), n = inside.getContext('2d'), pad = 10;
        n.scale(inside.width / (w + 2 * pad), inside.height / (h + 2 * pad)); n.translate(pad, pad);
        const all = c => { n.fillStyle = c; n.fillRect(-pad, -pad, w + 2 * pad, h + 2 * pad); };
        n.imageSmoothingQuality = 'high'; seen(n);
        n.globalCompositeOperation = 'multiply'; all(dp);
        n.globalCompositeOperation = 'source-over'; if (scene.air && !tint) { const [c1, c2, c3, k] = scene.air; all(lin(n, 0, 0, 0, h, [0, rgba(c1, k)], [0.5, rgba(c2, k)], [1, rgba(c3, k)])); }   // (the air in it has a clean colour of its own)
        all(lin(n, 0, 0, 0, h, [0, rgba(dk, over)], [1, rgba(dk, under)]));
        if (scene.through) { const q = brush(n, view, Math.random); n.save(); if (FLOAT) { n.translate(0, h); n.scale(1, -1); } n.translate(-jar.x, -jar.y); scene.through(q).forEach(([x, y, far, c, a]) => q.light(x, y, far, tint ? tint.edge : c, a)); n.restore(); }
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
        const hold = g => {   // what the jar holds: all that is inside its glass
            g.beginPath();
            if (bowl) { g.arc(cx, cy, R, -Math.PI / 2 + mouth, Math.PI * 1.5 - mouth); g.ellipse(cx, top, half - lip, ry, 0, Math.PI, TAU); }
            else { g.ellipse(cx, top, w / 2, ry, 0, Math.PI, TAU); g.lineTo(w, h - inner); g.arcTo(w, h, w - inner, h, inner); g.lineTo(inner, h); g.arcTo(0, h, 0, h - inner, inner); }
            g.closePath();
        };
        b.save(); hold(b); b.clip();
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

        // in Fever: the inside in gold, dark enough for every gem, light rising from its bottom; and the glass itself of gold
        goldJar = () => {
            const c = sheet(inside.width, inside.height), q = c.getContext('2d'), W2 = c.width, H2 = c.height, a = box(amber, 1);
            q.drawImage(inside, 0, 0);
            q.globalCompositeOperation = 'color'; q.fillStyle = '#c67f16'; q.fillRect(0, 0, W2, H2);
            q.globalCompositeOperation = 'source-over'; q.fillStyle = lin(q, 0, 0, 0, H2, [0, 'rgba(148, 74, 0, 0.78)'], [0.55, 'rgba(190, 104, 2, 0.78)'], [1, 'rgba(236, 148, 16, 0.8)']); q.fillRect(0, 0, W2, H2);
            const up = q.createRadialGradient(W2 / 2, H2 * 1.06, 0, W2 / 2, H2 * 1.06, H2 * 0.75); [[0, 0.5], [0.4, 0.22], [1, 0]].forEach(([k, v]) => up.addColorStop(k, `rgba(255, 190, 70, ${v})`)); q.fillStyle = up; q.fillRect(0, 0, W2, H2);
            for (const side of [0, W2]) { q.fillStyle = lin(q, side, 0, side ? W2 * 0.84 : W2 * 0.16, 0, [0, 'rgba(255, 206, 96, 0.5)'], [0.25, 'rgba(255, 190, 70, 0.18)'], [1, 'rgba(255, 190, 70, 0)']); q.fillRect(0, 0, W2, H2); }
            a.save(); hold(a); a.clip(); a.globalAlpha = 0.94; a.drawImage(c, -pad, -pad, w + 2 * pad, h + 2 * pad); a.restore();
            const o = box(gilt, Math.min(1.5, dpr)); o.setTransform(1, 0, 0, 1, 0, 0);
            const again = () => o.drawImage(front, 0, 0, gilt.width, gilt.height);
            again(); again(); o.globalCompositeOperation = 'source-atop';
            o.fillStyle = lin(o, 0, 0, gilt.width * 0.35, gilt.height, [0, '#fff2bc'], [0.2, '#ffc93e'], [0.45, '#f7a81e'], [0.6, '#ffe28a'], [0.8, '#f2a01c'], [1, '#ffe9a6']); o.globalAlpha = 0.86; o.fillRect(0, 0, gilt.width, gilt.height);
            o.globalCompositeOperation = 'lighter'; o.globalAlpha = 0.3; again();
        };

        // the light inside the jar when the place is alive
        const g = box(warm, 0.4), wc = tint ? tint.edge : scene.wave;
        g.beginPath(); if (bowl) g.arc(cx, cy, R, 0, TAU); else g.rect(0, 0, w, h); g.clip();
        for (const [x, y, rad, a] of bowl ? [[cx, cy + R * 0.4, R * 1.1, 0.5]] : [[w / 2, h, w * 0.95, 0.5], [0, h * 0.5, w * 0.3, 0.3], [w, h * 0.5, w * 0.3, 0.3]]) { const q = g.createRadialGradient(x, y, 0, x, y, rad); q.addColorStop(0, rgba(wc, a)); q.addColorStop(0.5, rgba(wc, a * 0.35)); q.addColorStop(1, rgba(wc, 0)); g.fillStyle = q; g.fillRect(0, 0, w, h); }
    }

    // ---------- what the place does with the game ----------
    // alive: how lively the place is now, 0 to 1 (a combo raises it, it fades); beat: the light of the last merges;
    // fear: how near the end is (danger); lights: 1 while a game is on, 0 once it is over; shine: a level-up or a new best;
    // rich: how golden everything is (Fever)
    let alive = 0, beat = 0, fear = 0, fearGoal = 0, lights = 1, lightsGoal = 1, shine = 0, rich = 0, bested = isNewBest, level = 0, rayed = false;
    const set = (e, o) => { if (e.shown === undefined || Math.abs(e.shown - o) > 0.004) { e.shown = o; e.style.opacity = o.toFixed(3); } };
    const sparks = Array.from({ length: 14 }, (_, i) => ({ x: Math.random(), y: Math.random(), s: 3 + 7 * Math.random(), v: 0.05 + 0.08 * Math.random(), a: 7 * Math.random(), star: i % 3 === 0 }));
    const spark = [dot('#ffd666', 0.3), glint('#fff0b4')];
    let t = 0, last = 0;
    function frame(now) {
        requestAnimationFrame(frame);
        if (!scene || document.hidden || now - last < 31) return;
        const dt = Math.min(0.1, (now - last) / 1000); last = now;
        const still = calmer.matches;
        alive *= Math.exp(-dt / 5); beat *= Math.exp(-dt / 0.45); shine *= Math.exp(-dt / 0.8);
        if (lightsGoal < 1 && !isGameOver) lightsGoal = 1;   // (the game goes on, however that came about)
        fear += (fearGoal - fear) * Math.min(1, dt * 5); lights += (lightsGoal - lights) * Math.min(1, dt * (lightsGoal > lights ? 7 : 1.8));
        // Fever: the gold comes up in half a second and in the last two it goes, evenly, as the time runs out
        const left = typeof feverLeft === 'function' ? feverLeft() : 0, richGoal = left > 0 ? smooth(left / 0.2) : 0;
        if (left > 0 && golden < 2) { gild(); gild(); }
        rich += (richGoal - rich) * Math.min(1, dt * (richGoal > rich ? 5 : 9)); if (rich < 0.004) rich = 0;
        // a new level, or the player's own best is beaten: the place shines
        const lv = typeof Meta !== 'undefined' && Meta.P ? Meta.P.level : 0; if (lv > level) { if (level) shineOn(); level = lv; }
        if (!bested && isNewBest && startBest > 0) { bested = true; shineOn(); }
        const e = still ? 0 : clamp(alive + shine + 0.35 * rich);
        const breath = still ? 0 : scene.breath ? scene.breath(now / 1000) : 0.03 * Math.sin(now / 900);
        set(glow, clamp((0.34 + 0.4 * e + (still ? 0 : beat * 0.4) + breath) * lights * (1 - 0.55 * fear)));
        set(warm, clamp((0.12 + 0.6 * e + (still ? 0 : beat * 0.45)) * lights * (1 - 0.7 * fear) * (1 - rich)));
        const gleam = still ? 0.94 : 0.93 + 0.07 * Math.sin(now / 420);
        set(gold, rich * gleam); set(amber, rich); set(gilt, rich * gleam); set(rays[0], rich); set(within, rich);
        if (rich > 0 !== rayed) root.classList.toggle('in-gold', rayed = rich > 0);
        set(dim, clamp(0.55 * fear + 0.62 * (1 - lights))); set(shade, clamp(0.4 * fear + 0.5 * (1 - lights)));
        if (still) return;
        t += dt;
        const g = life.getContext('2d');
        g.globalAlpha = 1; g.clearRect(0, 0, view.w, view.h);
        if (moves) moves(g, t, dt, e);
        if (rich) for (const b of sparks) {   // golden sparks go up all over the place
            b.y -= b.v * dt; if (b.y < -0.03) { b.y = 1.03; b.x = Math.random(); }
            const r = b.s * (0.7 + 0.5 * Math.sin(t * 3 + b.a)); g.globalAlpha = rich * 0.85; g.drawImage(spark[+b.star], b.x * view.w + 9 * Math.sin(t + b.a) - r, b.y * view.h - r, 2 * r, 2 * r);
        }
        g.globalAlpha = 1;
    }

    // a light goes out from (x, y), in the board's px: k 0 to 1, how great the merge was
    let nth = 0;
    function wave(x, y, k) {
        if (calmer.matches || !view) return;
        const e = waves[nth++ % waves.length], px = view.jar.x + x * view.u, py = view.jar.y + y * view.u, big = Math.max(view.w, view.h) * (0.5 + 1.3 * k) / 400;
        const look = waveLook[+(rich > 0.4)]; if (e.look !== look) e.style.background = e.look = look;
        e.animate([{ transform: `translate(${px}px, ${py}px) scale(${big * 0.12})`, opacity: 0.25 + 0.6 * k }, { transform: `translate(${px}px, ${py}px) scale(${big})`, opacity: 0 }], { duration: 650 + 650 * k, easing: 'cubic-bezier(0.15, 0.6, 0.4, 1)' });
    }
    function shineOn() {
        shine = 1;
        if (calmer.matches) return;
        wave(225, 320, 1);
        sheen.classList.remove('on'); void sheen.offsetWidth; sheen.classList.add('on');
    }
    onGame('merge', (tier, points, combo) => {
        const k = clamp(tier / (TIERS.length - 1));
        alive = Math.max(alive, Math.min(1, combo / 9)); beat = Math.min(1, beat * 0.5 + 0.25 + 0.75 * k);
        // (the two gems are still where they met)
        const two = Composite.allBodies(engine.world).filter(b => b.isMerging && b.tier === tier - 1), n = two.length;
        wave(n ? two.reduce((s, b) => s + b.position.x, 0) / n : 225, n ? two.reduce((s, b) => s + b.position.y, 0) / n : 400, k);
    });
    onGame('comboBreak', () => { alive *= 0.5; });
    onGame('danger', k => { fearGoal = clamp(k || 0); });
    onGame('saved', () => { fearGoal = 0; beat = 1; });
    // the end: the lights go down, less far when it is a new best; a stage that is won only shines
    onGame('gameOver', reason => { fearGoal = 0; if (reason === 'win') shineOn(); else lightsGoal = isNewBest && startBest > 0 ? 0.45 : 0; });
    onGame('revive', () => { fearGoal = 0; lightsGoal = 1; });
    onGame('restart', () => {
        alive = beat = shine = fearGoal = 0; lightsGoal = 1; bested = false;
        waves.forEach(e => e.getAnimations().forEach(a => a.cancel())); sheen.classList.remove('on');
        settle();
    });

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
    // painted again when the page changes its size, when the jar turns out to stand somewhere else, or in another colour
    let again = 0;
    const soon = fn => { clearTimeout(again); again = setTimeout(fn, 160); };
    const settle = () => soon(() => { const a = look(), b = view; if (['x', 'y', 'w', 'h'].some(k => Math.abs(a.jar[k] - b.jar[k]) > 1.5) || Math.abs(a.words - b.words) > 6 || a.w !== b.w || a.h !== b.h) paint(); });
    window.addEventListener('resize', () => soon(paint));
    window.addEventListener('load', settle);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(settle);
    if (window.ResizeObserver) new ResizeObserver(settle).observe(board);
    new MutationObserver(() => soon(paint)).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

    return { show, paint, wave, shine: shineOn, SCENES, set alive(v) { alive = v; }, get alive() { return alive; }, get id() { return id; },
        get now() { return { alive, beat, fear, lights, shine, rich, golden }; } };   // (for tests)
})();
