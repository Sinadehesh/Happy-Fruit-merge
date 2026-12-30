// --- COMBO EFFECTS ---
// Draws merge bursts, flying candy pieces, "COMBO xN" labels and praise words on a transparent
// canvas layered over the board. All art is from assets/fx (cut from the combo sheets).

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
        const glow = ctx.createLinearGradient(0, sea.y - 4, 0, sea.y + 30);
        glow.addColorStop(0, 'rgba(170, 228, 255, 0.34)');
        glow.addColorStop(1, 'rgba(170, 228, 255, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.moveTo(0, surfaceAt(0, t));
        for (let x = 6; x <= W + 6; x += 6) ctx.lineTo(x, surfaceAt(x, t));
        ctx.lineTo(W, sea.y + 30); ctx.lineTo(0, sea.y + 30);
        ctx.closePath(); ctx.fill();
        // the surface itself
        ctx.beginPath();
        ctx.moveTo(0, surfaceAt(0, t));
        for (let x = 6; x <= W + 6; x += 6) ctx.lineTo(x, surfaceAt(x, t));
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
            const side = Math.random() < 0.5 ? -1 : 1, a = rand(0.15, 1.1);   // (angle from straight up)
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
    function quake(amp, dur) {
        if (!boardEl || (lessMotion && lessMotion.matches)) return;
        const left = shake ? shake.amp * (1 - shake.t / shake.dur) : 0;
        if (amp > left) shake = { amp, t: 0, dur };
    }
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
        effects.push({ kind: 'word', text: 'BOOM!', t: 0, dur: 1.1 });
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
            c.shadowColor = lit ? colour : 'transparent'; c.shadowBlur = lit ? 9 : 0;
            c.stroke();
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
            ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255, 240, 170, 0.95)'; ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 10;
            ctx.stroke();
            // a bubble now and then, more the hotter it is
            if (Math.random() < 0.015 + 0.05 * s.hot) effects.push({ kind: 'lava', x: rand(10, W - 10), y: s.y + 2, vx: rand(-25, 25), vy: -rand(90, 190 + 140 * s.hot), size: rand(2.5, 5), t: 0, dur: rand(0.4, 0.7) });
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
                const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r * 1.12);
                g.addColorStop(0, `rgba(255, 236, 150, ${0.5 * hot * hot})`);
                g.addColorStop(0.6, `rgba(255, 96, 24, ${0.62 * hot})`);
                g.addColorStop(1, 'rgba(255, 50, 10, 0)');
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(x, y, r * 1.12, 0, Math.PI * 2); ctx.fill();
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
        effects.push({ kind: 'word', text: 'CALM', cool: true, t: 0, dur: 1.1 });
    }
    function erupt(y) {
        effects.push({ kind: 'flash', x: W / 2, y, r: W * 0.75, t: 0, dur: 0.5 });
        for (let i = 0; i < 70; i++) {
            const x = rand(8, W - 8), a = rand(-0.5, 0.5);
            effects.push({ kind: 'lava', x, y: y + rand(-4, 6), vx: Math.sin(a) * rand(120, 380), vy: -rand(380, 900), size: rand(3.5, 10), t: 0, dur: rand(0.8, 1.4) });
        }
        for (let i = 0; i < 4; i++) effects.push({ kind: 'smoke', x: W * (i + 0.5) / 4, y: y - 10, r: 70, t: -i * 0.05, dur: 1.1 });
        effects = effects.filter(e => e.kind !== 'praise' && e.kind !== 'word');
        effects.push({ kind: 'word', text: 'ERUPTION!', t: 0, dur: 1.3 });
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
        effects.push({ kind: 'flash', x, y, r: reach * 0.55, t: 0, dur: 0.32, cold: true });
        effects.push({ kind: 'wavering', x, y, r: reach, t: 0, dur: 0.5, w: 7 + tier * 1.1, glow: true });
        effects.push({ kind: 'wavering', x, y, r: reach * 0.82, t: -0.07, dur: 0.5, w: 3.5 + tier * 0.5 });
        effects.push({ kind: 'wavering', x, y, r: reach * 0.6, t: -0.15, dur: 0.5, w: 2 + tier * 0.3 });
        const n = Math.min(34, 12 + tier * 3);
        for (let i = 0; i < n; i++) {
            const a = rand(0, Math.PI * 2), sp = rand(0.9, 1.9) * reach * 2;
            effects.push({ kind: 'shard', x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: a, vr: rand(-9, 9),
                len: rand(8, 14) + tier * 1.3, t: 0, dur: rand(0.35, 0.6) });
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
        if (Math.random() < 0.3) {
            effects.push({ kind: 'piece', name: 'heart', x, y: y - down * (2 * r + 6), vx: rand(-14, 14), vy: -230, rot: rand(-0.3, 0.3), vr: 0, size: rand(13, 17), t: 0, dur: 0.7 });
        }
    }

    const NAMES = ['burst_yellow', 'burst_pink', 'ring', 'sparkle', 'star', 'heart', 'drop_orange', 'drop_red',
        'sprinkle_blue', 'sprinkle_purple', 'jellybean', 'lollipop',
        'word_combo', 'word_congratulations', 'word_levelup', 'word_timesup', ...GAME.praise.map(w => `word_${w}`),
        ...(GAME.mine ? ['word_stageclear', 'word_outofdrops'] : [])];
    const img = {};
    NAMES.forEach(n => { img[n] = new Image(); img[n].src = `assets/fx/${n}.png`; });
    const digit = {};
    ['x', ...'0123456789'].forEach(d => { digit[d] = new Image(); digit[d].src = `assets/fx/digit_${d}.png`; });
    const ready = i => i && i.complete && i.naturalWidth > 0;

    // Pieces that fly out of a merge, with how often each shows up
    const PIECES = [['sparkle', 3], ['star', 3], ['heart', 2], ['drop_orange', 2], ['drop_red', 2],
        ['sprinkle_blue', 2], ['sprinkle_purple', 2], ['jellybean', 1], ['lollipop', 0.4]];
    const pieceTotal = PIECES.reduce((s, p) => s + p[1], 0);
    function randomPiece() {
        let r = Math.random() * pieceTotal;
        return (PIECES.find(p => (r -= p[1]) < 0) || PIECES[0])[0];
    }

    // the combo ladder (config.js), matching the narrator: SWEET! JUICY! DELICIOUS! AMAZING! INCREDIBLE!
    const PRAISE = GAME.praise.map(w => `word_${w}`);

    let canvas, ctx, effects = [], last = performance.now();
    const rand = (a, b) => a + Math.random() * (b - a);
    const easeOutBack = t => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2);
    // springy pop: overshoots, wobbles and settles at 1
    const elastic = t => t >= 1 ? 1 : 1 - Math.pow(2, -9 * t) * Math.cos(t * 16);

    let boardEl = null;
    function init(board) {
        boardEl = board;
        canvas = document.createElement('canvas');
        canvas.className = 'fx-layer';
        board.appendChild(canvas);
        ctx = canvas.getContext('2d');
        resize();
        window.addEventListener('resize', resize);
        requestAnimationFrame(loop);
        // a new game in the same page (game.js newGame): nothing of the one before is left in the air
        onGame('restart', () => { effects = []; if (shake) { shake = null; boardEl.style.transform = ''; } if (sea) sea.ripples = []; trailsBy.clear(); trailTick = seatsWas = seatFlash = 0; });
    }

    function resize() {
        const dpr = window.devicePixelRatio || 1;
        const r = canvas.getBoundingClientRect();
        canvas.width = Math.round(r.width * dpr);
        canvas.height = Math.round(r.height * dpr);
        ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
        ctx.imageSmoothingQuality = 'high';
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

    // ---------- what the game calls ----------

    // Two items merged at (x, y); r = size of the new item, combo = merges in a row so far
    function merge(x, y, r, combo) {
        const big = Math.min(1, r / 120);
        effects.push({ kind: 'burst', x, y, size: r * 2.6, t: 0, dur: 0.45, name: Math.random() < 0.5 ? 'burst_yellow' : 'burst_pink', rot: rand(0, 6.3) });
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
        if (combo >= 2) {
            // one COMBO label at a time: the one before fades out fast
            effects.forEach(e => { if (e.kind === 'combo') e.t = Math.max(e.t, e.dur * 0.88); });
            const ly = down > 0 ? Math.max(70, y - r - 28) : Math.min(H - 70, y + r + 28);
            effects.push({ kind: 'combo', x: Math.max(120, Math.min(W - 120, x)), y: ly, count: combo, t: 0, dur: 1.1, off: 0 });
        }
    }

    // Praise word for a long combo: 0 = the first word of the ladder (SWEET!) and up; bigger words for
    // higher steps. big = CONGRATULATIONS! for the biggest item
    function praise(level, big = false) {
        const name = big ? 'word_congratulations' : PRAISE[Math.min(level, PRAISE.length - 1)];
        effects = effects.filter(e => e.kind !== 'praise');   // one at a time
        const y = wordY();
        effects.push({ kind: 'praise', name, x: W / 2, y, size: big ? W - 40 : 200 + GAME.strength(level) * 45, big, t: 0, dur: big ? 2.2 : 1.5 });
        for (let i = 0; i < (big ? 40 : 18); i++) {
            const a = rand(0, Math.PI * 2), sp = rand(160, 300);
            effects.push({ kind: 'piece', name: ['sparkle', 'star', 'heart'][i % 3], x: W / 2, y,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, rot: rand(0, 6.3), vr: rand(-6, 6), size: rand(18, 30), t: 0, dur: rand(0.8, 1.2) });
        }
    }

    // Any word art from assets/fx (LEVEL UP!, TIME'S UP!), popped in the middle like the biggest praise
    function banner(name) {
        if (!img[name]) { img[name] = new Image(); img[name].src = `assets/fx/${name}.png`; }
        effects = effects.filter(e => e.kind !== 'praise');
        const y = wordY();
        effects.push({ kind: 'praise', name, x: W / 2, y, size: W - 60, big: true, t: 0, dur: 2.0 });
        for (let i = 0; i < 30; i++) {
            const a = rand(0, Math.PI * 2), sp = rand(160, 320);
            effects.push({ kind: 'piece', name: ['sparkle', 'star', 'heart'][i % 3], x: W / 2, y,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, rot: rand(0, 6.3), vr: rand(-6, 6), size: rand(18, 30), t: 0, dur: rand(0.8, 1.3) });
        }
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
        effects.push({ kind: 'ring', x, y, size: r * 3, t: 0, dur: 0.5 });
        merge(x, y, r, 0);
    }

    // Gem Mine: wood splinters flying off a crate at (x, y) (assets/mine/splinter_*.png, or plain chips until they
    // load); broke = it broke apart, otherwise it only cracked
    const WOOD = ['#f3b65f', '#d9893a', '#a85a22', '#ecaa52'];
    const SPLINTERS = GAME.mine ? [1, 2, 3, 4, 5, 6].map(k => { const i = new Image(); i.src = `assets/mine/splinter_${k}.png`; return i; }) : [];
    function splinters(x, y, size, broke) {
        const n = broke ? 14 : 6;
        for (let i = 0; i < n; i++) {
            const a = rand(0, Math.PI * 2), sp = rand(120, broke ? 360 : 210);
            effects.push({ kind: 'chip', x: x + rand(-size / 3, size / 3), y: y + rand(-size / 3, size / 3),
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 170, rot: rand(0, 6.3), vr: rand(-12, 12),
                w: rand(6, broke ? 16 : 10), h: rand(3, 6), color: WOOD[i % WOOD.length], t: 0, dur: rand(0.6, 1.05),
                im: SPLINTERS[i % (SPLINTERS.length || 1)], size: broke ? rand(18, 30) : rand(12, 19) });
        }
        if (broke) {
            effects.push({ kind: 'ring', x, y, size: size * 2.2, t: 0, dur: 0.45 });
            effects.push({ kind: 'burst', x, y, size: size * 1.7, t: 0, dur: 0.35, name: 'burst_yellow', rot: rand(0, 6.3) });
            for (let i = 0; i < 5; i++) {
                const a = rand(0, Math.PI * 2), sp = rand(100, 220);
                effects.push({ kind: 'piece', name: i % 2 ? 'sparkle' : 'star', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
                    rot: rand(0, 6.3), vr: rand(-6, 6), size: rand(14, 22), t: 0, dur: rand(0.6, 0.9) });
            }
        }
    }
    function drawChip(e, dt, k) {
        e.vy += 900 * dt; e.vx *= 1 - 1.5 * dt;
        e.x += e.vx * dt; e.y += e.vy * dt; e.rot += e.vr * dt;
        const alpha = k > 0.6 ? Math.max(0, 1 - (k - 0.6) / 0.4) : 1;
        if (ready(e.im)) { draw(e.im, e.x, e.y, e.size * Math.min(1, e.t / 0.08), e.rot, alpha); return; }
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(e.x, e.y); ctx.rotate(e.rot);
        ctx.fillStyle = e.color;
        ctx.strokeStyle = '#4a210f';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.rect(-e.w / 2, -e.h / 2, e.w, e.h);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    function drawBolt(e) {
        const k = e.t / e.dur;
        const alpha = k < 0.55 ? (Math.sin(e.t * 95) > -0.3 ? 1 : 0.45) : 1 - (k - 0.55) / 0.45;
        ctx.save();
        ctx.lineJoin = ctx.lineCap = 'round';
        ctx.shadowColor = 'rgba(255, 225, 110, 0.95)';
        ctx.shadowBlur = 22;
        for (const [width, color] of [[12, `rgba(255, 214, 79, ${alpha * 0.85})`], [5, `rgba(255, 255, 255, ${alpha})`]]) {
            ctx.beginPath();
            e.pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
            ctx.lineWidth = width;
            ctx.strokeStyle = color;
            ctx.stroke();
        }
        ctx.restore();
    }

    // A gem landing (game.js): a puff of dust each side of where it touched, bigger for a heavier gem and a
    // harder landing, and for the heavy ones a short shake of the jar (not when the phone asks for less motion).
    // (x, y) is the bottom of the gem, r its size.
    const lessMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let shake = null;
    function thud(x, y, r, tier, impact) {
        const k = Math.min(1, impact);
        if (k < 0.25) return;
        if (tier >= 1) {
            const n = Math.round(2 + tier * 0.7 * k);
            for (let i = 0; i < n; i++) {
                const side = i % 2 ? 1 : -1;
                effects.push({ kind: 'dust', x: x + side * rand(0.1, 0.45) * r, y: y - down * rand(0, 8),
                    vx: side * rand(40, 120) * (0.6 + 0.6 * k), vy: -down * rand(10, 50) * k, g: 40 * down,
                    size: rand(5, 9) + tier * 1.4, t: 0, dur: rand(0.35, 0.6) });
            }
        }
        if (tier >= 3 && boardEl && !(lessMotion && lessMotion.matches)) {
            const amp = Math.min(7, (tier - 2) * 1.2 * k);
            const left = shake ? shake.amp * (1 - shake.t / shake.dur) : 0;
            if (amp > left) shake = { amp, t: 0, dur: 0.14 + tier * 0.014 };
        }
    }
    function shakeStep(dt) {
        if (!shake) return;
        shake.t += dt;
        if (shake.t >= shake.dur) { shake = null; boardEl.style.transform = ''; return; }
        const fade = 1 - shake.t / shake.dur, a = shake.amp * fade * fade;
        boardEl.style.transform = `translate(${(Math.sin(shake.t * 63) * a * 0.35).toFixed(2)}px, ${(Math.sin(shake.t * 89) * a).toFixed(2)}px)`;
    }

    // For every part of the game: a kick of the jar (k: 0 to 1), any short word in the middle of it (cool: ice blue,
    // else fire), and a rain of confetti
    function punch(k = 0.5) {
        if (!boardEl || (lessMotion && lessMotion.matches)) return;
        const amp = 2 + 8 * Math.max(0, Math.min(1, k));
        const left = shake ? shake.amp * (1 - shake.t / shake.dur) : 0;
        if (amp > left) shake = { amp, t: 0, dur: 0.18 + 0.22 * k };
    }
    function word(text, cool = false, dur = 1.1) {
        effects = effects.filter(e => e.kind !== 'word');   // one at a time
        effects.push({ kind: 'word', text, cool, t: 0, dur });
    }
    function confetti(n = 40) {
        for (let i = 0; i < n; i++) effects.push({ kind: 'piece', name: randomPiece(), x: rand(0, W), y: rand(-60, -10),
            vx: rand(-60, 60), vy: rand(40, 220), rot: rand(0, 6.3), vr: rand(-8, 8), size: rand(16, 28), t: 0, dur: rand(1.2, 2) });
    }

    // ---------- animation ----------

    function drawCombo(e, dt) {
        const k = e.t / e.dur;
        const s = elastic(Math.min(1, e.t / 0.45));
        const alpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
        // slide out of the way of a praise word in the middle, so the two never overlap
        const pr = effects.find(p => p.kind === 'praise');
        const base = e.y - k * 30;
        let goal = 0;
        if (pr && Math.abs(base - pr.y) < 78) goal = (base < pr.y ? pr.y - 78 : pr.y + 78) - base;
        e.off += (goal - e.off) * Math.min(1, dt * 14);
        const y = base + e.off;
        // "COMBO" word, then "x" and the digits, side by side
        const wordH = 34, digH = 40;
        const word = img.word_combo;
        const wordW = ready(word) ? word.naturalWidth * wordH / word.naturalHeight : 0;
        const chars = ['x', ...String(e.count)];
        const charW = chars.map(c => ready(digit[c]) ? digit[c].naturalWidth * digH / digit[c].naturalHeight * 0.92 : 0);
        const total = wordW - 4 + charW.reduce((a, b) => a + b, 0);
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.translate(e.x, y); ctx.scale(s, s); ctx.rotate(-0.06);
        let cx = -total / 2;
        if (ready(word)) ctx.drawImage(word, cx, -wordH / 2, wordW, wordH);
        cx += wordW - 4;
        chars.forEach((c, i) => {
            const im = digit[c];
            if (ready(im)) {
                const w = im.naturalWidth * digH / im.naturalHeight;
                ctx.drawImage(im, cx - (w - charW[i]) / 2, -digH / 2 - 2, w, digH);
            }
            cx += charW[i];
        });
        ctx.restore();
    }

    function loop(now) {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        ctx.clearRect(0, 0, W, H);
        shakeStep(dt);
        if ((trailsOf || seatsOf) && boardEl) {
            if (!trailCanvas) trailLayer();
            trailCtx.clearRect(0, 0, W, H);
            if (trailsOf) drawTrails();
            if (seatsOf) drawSeats(now, dt);
        }
        if (threadsOf) drawThreads(now / 1000);
        if (glowsOf) {   // the gems let go on the beat: a neon ring that breathes
            let list = [];
            try { list = glowsOf(); } catch (e) {}
            ctx.save();
            ctx.shadowColor = '#ff4fd8'; ctx.shadowBlur = 14;
            ctx.strokeStyle = `rgba(125, 251, 255, ${0.65 + 0.3 * Math.sin(now / 90)})`;
            ctx.lineWidth = 3;
            for (const [x, y, r] of list) { ctx.beginPath(); ctx.arc(x, y, r + 5, 0, Math.PI * 2); ctx.stroke(); }
            ctx.restore();
        }
        if (dangerOf) {   // the gems the one in hand would burn: a red ring that throbs
            let list = [];
            try { list = dangerOf(); } catch (e) {}
            ctx.save();
            ctx.shadowColor = '#ff3b1f'; ctx.shadowBlur = 16;
            ctx.strokeStyle = `rgba(255, 96, 48, ${0.55 + 0.35 * Math.sin(now / 140)})`;
            ctx.lineWidth = 3.5;
            ctx.setLineDash([10, 7]); ctx.lineDashOffset = -now / 40;
            for (const [x, y, r] of list) { ctx.beginPath(); ctx.arc(x, y, r + 4, 0, Math.PI * 2); ctx.stroke(); }
            ctx.restore();
        }
        if (sea) drawWater(now / 1000);
        if (heatOf) drawHeat(now / 1000);
        if (lavaOf) drawLava(now / 1000);
        for (const e of effects) {
            e.t += dt;
            const k = e.t / e.dur;
            if (e.kind === 'burst') {
                draw(img[e.name], e.x, e.y, e.size * (0.35 + 0.75 * easeOutBack(Math.min(1, k * 1.6))), e.rot + k * 0.6, 1 - k * k);
            } else if (e.kind === 'ring') {
                draw(img.ring, e.x, e.y, e.size * (0.5 + 1.2 * Math.sqrt(k)), 0, 0.9 * (1 - k));
            } else if (e.kind === 'piece') {
                e.vy += 700 * dt; e.vx *= 1 - 1.2 * dt;
                e.x += e.vx * dt; e.y += e.vy * dt; e.rot += e.vr * dt;
                const pop = Math.min(1, e.t / 0.12);
                draw(img[e.name], e.x, e.y, e.size * pop * (k > 0.6 ? 1 - (k - 0.6) / 0.4 * 0.6 : 1), e.rot, k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1);
            } else if (e.kind === 'combo') {
                drawCombo(e, dt);
            } else if (e.kind === 'bolt') {
                drawBolt(e);
            } else if (e.kind === 'chip') {
                drawChip(e, dt, k);
            } else if (e.kind === 'dust') {
                e.vx *= 1 - 3 * dt; e.vy += e.g * dt;
                e.x += e.vx * dt; e.y += e.vy * dt;
                ctx.save();
                ctx.globalAlpha = 0.34 * (1 - k);
                ctx.fillStyle = '#efe6ff';
                ctx.beginPath(); ctx.arc(e.x, e.y, e.size * (0.6 + 0.9 * k), 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            } else if (e.kind === 'wavering') {
                if (e.t >= 0) {
                    const rr = Math.max(1, e.r * Math.sqrt(k));
                    ctx.save();
                    if (e.glow) {   // the air inside the wave lights up for a moment
                        const g = ctx.createRadialGradient(e.x, e.y, rr * 0.5, e.x, e.y, rr);
                        g.addColorStop(0, 'rgba(170, 236, 255, 0)');
                        g.addColorStop(1, `rgba(170, 236, 255, ${0.3 * (1 - k)})`);
                        ctx.fillStyle = g;
                        ctx.beginPath(); ctx.arc(e.x, e.y, rr, 0, Math.PI * 2); ctx.fill();
                    }
                    ctx.globalAlpha = (1 - k) * (1.6 - k) / 1.6;
                    ctx.lineWidth = e.w * (1 - 0.5 * k) + 1.5;
                    ctx.strokeStyle = '#f2fdff';
                    ctx.shadowColor = '#6fe0ff'; ctx.shadowBlur = 14;
                    ctx.beginPath(); ctx.arc(e.x, e.y, rr, 0, Math.PI * 2); ctx.stroke();
                    ctx.restore();
                }
            } else if (e.kind === 'shard') {
                e.vx *= 1 - 3.2 * dt; e.vy *= 1 - 3.2 * dt;
                e.x += e.vx * dt; e.y += e.vy * dt; e.rot += e.vr * dt;
                ctx.save();
                ctx.globalAlpha = Math.max(0, 1 - k * k);
                ctx.translate(e.x, e.y); ctx.rotate(e.rot);
                ctx.fillStyle = '#f4fdff'; ctx.strokeStyle = 'rgba(120, 220, 255, 0.9)'; ctx.lineWidth = 1;
                ctx.beginPath(); ctx.moveTo(e.len, 0); ctx.lineTo(0, e.len * 0.28); ctx.lineTo(-e.len * 0.6, 0); ctx.lineTo(0, -e.len * 0.28); ctx.closePath();
                ctx.fill(); ctx.stroke();
                ctx.restore();
            } else if (e.kind === 'pixel') {
                e.x += e.vx * dt; e.y += e.vy * dt;
                ctx.save();
                ctx.globalAlpha = Math.max(0, 1 - k * k);
                ctx.fillStyle = e.col;
                ctx.fillRect(Math.round(e.x - e.size / 2), Math.round(e.y - e.size / 2), e.size, e.size);   // (on whole pixels, like an old screen)
                ctx.restore();
            } else if (e.kind === 'frame') {
                const s = e.r * (e.together ? 2.4 - 1.3 * k : 1.1 + 1.3 * k);
                ctx.save();
                ctx.globalAlpha = 0.85 * (1 - k);
                ctx.strokeStyle = e.together ? '#7dfbff' : '#ff4fd8';
                ctx.lineWidth = 3;
                ctx.strokeRect(Math.round(e.x - s), Math.round(e.y - s), Math.round(2 * s), Math.round(2 * s));
                ctx.restore();
            } else if (e.kind === 'sparkline') {
                const run = Math.min(1, e.t / e.run), fade = e.t <= e.run ? 1 : Math.max(0, 1 - (e.t - e.run) / (e.dur - e.run));
                const upTo = run * (e.pts.length - 1), whole = Math.floor(upTo), part = upTo - whole;
                ctx.save();
                ctx.lineJoin = ctx.lineCap = 'round';
                ctx.shadowColor = 'rgba(80, 230, 255, 0.95)'; ctx.shadowBlur = 16;
                let hx = e.pts[0][0], hy = e.pts[0][1];
                for (const [width, color] of [[9, `rgba(70, 210, 255, ${0.75 * fade})`], [3.2, `rgba(255, 255, 255, ${fade * (Math.sin(e.t * 90) > -0.4 ? 1 : 0.6)})`]]) {
                    ctx.beginPath(); ctx.moveTo(e.pts[0][0], e.pts[0][1]);
                    for (let i = 1; i <= whole; i++) ctx.lineTo(e.pts[i][0], e.pts[i][1]);
                    if (whole < e.pts.length - 1) {
                        hx = e.pts[whole][0] + (e.pts[whole + 1][0] - e.pts[whole][0]) * part; hy = e.pts[whole][1] + (e.pts[whole + 1][1] - e.pts[whole][1]) * part;
                        ctx.lineTo(hx, hy);
                    } else { hx = e.pts[whole][0]; hy = e.pts[whole][1]; }
                    ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke();
                }
                ctx.fillStyle = `rgba(255, 255, 255, ${fade})`;
                ctx.beginPath(); ctx.arc(hx, hy, 6 + 2 * Math.sin(e.t * 60), 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            } else if (e.kind === 'tag') {
                const s = elastic(Math.min(1, e.t / 0.35)), fade = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
                ctx.save();
                ctx.globalAlpha = fade;
                ctx.translate(e.x, e.y - 26 * k);
                ctx.scale(s, s); ctx.rotate(-0.07);
                ctx.font = "800 26px Poppins, 'Arial Black', sans-serif";
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
                ctx.lineWidth = 7; ctx.strokeStyle = '#2a0b4a';
                ctx.strokeText(e.text, 0, 0);
                ctx.shadowColor = e.sour ? '#ff5a1f' : '#ff4fd8'; ctx.shadowBlur = 12;
                ctx.fillStyle = e.sour ? '#ffb27a' : '#7dfbff';
                ctx.fillText(e.text, 0, 0);
                ctx.restore();
            } else if (e.kind === 'callring') {
                ctx.save();
                ctx.globalAlpha = 0.7 * (1 - k);
                ctx.lineWidth = 3 * (1 - k) + 1;
                ctx.strokeStyle = '#ffd9ec';
                ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 1.1 + 44 * k, 0, Math.PI * 2); ctx.stroke();
                ctx.restore();
            } else if (e.kind === 'lava') {
                e.vy += 1000 * dt;
                e.x += e.vx * dt; e.y += e.vy * dt;
                ctx.save();
                ctx.globalAlpha = Math.max(0, 1 - k * k);
                ctx.fillStyle = k < 0.25 ? '#fff3a6' : k < 0.6 ? '#ffb02e' : '#f0501c';
                ctx.beginPath(); ctx.arc(e.x, e.y, e.size * (1 - 0.4 * k), 0, Math.PI * 2); ctx.fill();
                ctx.globalAlpha *= 0.3;
                ctx.fillStyle = '#ff7a1a';
                ctx.beginPath(); ctx.arc(e.x, e.y, e.size * 1.9, 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            } else if (e.kind === 'flash') {
                ctx.save();
                const rr = e.r * (0.5 + 0.7 * k), g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, rr);
                // (cold: the white and ice blue of a crystal's blast; else a lava bomb's fire)
                g.addColorStop(0, e.cold ? `rgba(250, 254, 255, ${0.95 * (1 - k)})` : `rgba(255, 250, 210, ${0.95 * (1 - k)})`);
                g.addColorStop(0.5, e.cold ? `rgba(130, 222, 255, ${0.6 * (1 - k)})` : `rgba(255, 170, 50, ${0.7 * (1 - k)})`);
                g.addColorStop(1, e.cold ? 'rgba(90, 170, 255, 0)' : 'rgba(255, 90, 20, 0)');
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(e.x, e.y, rr, 0, Math.PI * 2); ctx.fill();
                ctx.globalAlpha = 0.9 * (1 - k);
                ctx.lineWidth = 5 * (1 - k) + 1;
                ctx.strokeStyle = e.cold ? '#d6f6ff' : '#ffd27a';
                ctx.beginPath(); ctx.arc(e.x, e.y, e.r * Math.min(1, 0.3 + 1.2 * k), 0, Math.PI * 2); ctx.stroke();
                ctx.restore();
            } else if (e.kind === 'steam') {
                if (e.t >= 0) {
                    ctx.save();
                    ctx.globalAlpha = 0.5 * (1 - k);
                    ctx.fillStyle = '#eef3ff';
                    ctx.beginPath(); ctx.arc(e.x + 10 * Math.sin(e.t * 3 + e.r), e.y - 150 * k, e.r * (0.6 + 1.1 * k), 0, Math.PI * 2); ctx.fill();
                    ctx.restore();
                }
            } else if (e.kind === 'smoke') {
                ctx.save();
                ctx.globalAlpha = 0.42 * (1 - k);
                ctx.fillStyle = '#4a3340';
                ctx.beginPath(); ctx.arc(e.x, e.y - 34 * k, e.r * (0.7 + 0.9 * k), 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            } else if (e.kind === 'word') {
                // a word drawn here (no word art for it): fiery letters that pop in and fade out
                const s = elastic(Math.min(1, e.t / 0.55)), fade = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
                ctx.save();
                ctx.globalAlpha = fade;
                ctx.translate(W / 2, wordY() - Math.max(0, k - 0.75) * 110);
                ctx.rotate(Math.sin(e.t * 5) * 0.03);
                ctx.scale(s, s);
                ctx.font = "800 58px Poppins, 'Arial Black', sans-serif";
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.lineJoin = 'round';
                ctx.lineWidth = 12; ctx.strokeStyle = e.cool ? '#0c2a4d' : '#4a1206';   // (cool: the volcano calmed; else fire)
                ctx.strokeText(e.text, 0, 0);
                const fill = ctx.createLinearGradient(0, -30, 0, 30);
                if (e.cool) { fill.addColorStop(0, '#f4fdff'); fill.addColorStop(0.5, '#a6e9ff'); fill.addColorStop(1, '#4aa6ee'); }
                else { fill.addColorStop(0, '#fff3a6'); fill.addColorStop(0.5, '#ffb02e'); fill.addColorStop(1, '#f0401c'); }
                ctx.fillStyle = fill;
                ctx.fillText(e.text, 0, 0);
                ctx.restore();
            } else if (e.kind === 'spray') {
                e.vy += 900 * dt;
                e.x += e.vx * dt; e.y += e.vy * dt;
                if (e.y > sea.y + 2 && e.vy > 0) { e.t = e.dur; continue; }   // (back in the water)
                ctx.save();
                ctx.globalAlpha = 0.9 * (1 - k * k);
                ctx.fillStyle = '#e3f6ff';
                ctx.beginPath(); ctx.ellipse(e.x, e.y, e.size * 0.8, e.size * 1.15, Math.atan2(e.vx, -e.vy), 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            } else if (e.kind === 'bubble') {
                e.y -= e.v * dt; e.x += Math.sin(e.t * 5 + e.ph) * 14 * dt;
                if (e.y < sea.y + e.size + 3) { e.t = e.dur; continue; }      // (it pops at the surface)
                ctx.save();
                ctx.globalAlpha = Math.min(1, e.t / 0.15) * 0.75;
                ctx.lineWidth = 1.1;
                ctx.strokeStyle = '#e6f8ff'; ctx.fillStyle = 'rgba(200, 238, 255, 0.22)';
                ctx.beginPath(); ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
                ctx.fillStyle = '#ffffff';
                ctx.beginPath(); ctx.arc(e.x - e.size * 0.35, e.y - e.size * 0.35, Math.max(0.5, e.size * 0.22), 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            } else if (e.kind === 'praise') {
                // the long CONGRATULATIONS! pops with a smaller overshoot so it stays inside the board
                const s = e.big ? easeOutBack(Math.min(1, e.t / 0.5)) : elastic(Math.min(1, e.t / 0.6));
                const fade = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
                const im = img[e.name];
                const size = Math.min(e.size, W - 30);
                draw(im, e.x, e.y - Math.max(0, k - 0.75) * 120, size * s, Math.sin(e.t * 5) * 0.03, fade);
            }
        }
        effects = effects.filter(e => e.t < e.dur);
        requestAnimationFrame(loop);
    }

    return { init, flip, threads, water, splash, bubble, rumble, blast, burn, trails, seats, lava, calm, erupt, heatGlow, melt, clash, dangerGlow, crumble, pixels, wave, spark, onBeat, beatGlow, calling, hop, merge, praise, zap, banner, splinters, thud, punch, word, confetti };
})();
