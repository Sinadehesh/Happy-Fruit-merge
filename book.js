// --- GEM BOOK ---
// Every set has twelve gems, and the great ones many players have never seen. This part makes them wish to: a short NEW!
// on a gem that is made for the first time ever, the ladder of the twelve gems by the jar, and the gem book in the
// Collection, where every gem that was found has its name, a line about it and how often it was made.
//
// What is kept, for each set on its own (and it all works without it, when the browser keeps nothing):
//   gemJar.found.<set>  the highest level ever made in it, a number (0 is level 1). Every level below it counts as found.
//   gemJar.made.<set>   { n: how often each level was made, old: the highest level that was known before these were
//                       counted, paid: the reward for all twelve has been given }
// Only a merge makes a gem, as for the gem sets and the missions: not the Star, and not what a Gem Mine stage starts with
// (nor what is made of it). The kinds that are dropped are nothing to find, they are there from the first minute.
//
// Others use: Book.found, Book.news, Book.next(), Book.madeNow(); game.js saves Book.news with the game.
const Book = window.Book = (() => {
    if (!SKIN) return { on: false, found: -1, news: [], next: () => null, madeNow: () => [] };   // (the fruit game has no sets)

    const $ = id => document.getElementById(id);
    const ALL = TIERS.length, TOP = ALL - 1;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const read = key => { try { return localStorage.getItem(key); } catch (e) { return null; } };
    const write = (key, v) => { try { localStorage.setItem(key, v); } catch (e) {} };
    const jar = () => Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.isMerging);

    // ---------- the record ----------
    // Players who have played for weeks made most of these gems long before anything was written down. So the first time
    // this part runs, what they must have made is worked out from what is saved, and counts as found without a word.
    // SEEN: the score at which half of the games of a set have come to its level 6, 7 ... 12 (its last ones: in the Atoms
    // the list begins at level 2). Measured with a bot, 24 to 220 games of each set (tools/bench.js), without the double
    // points of Fever, which those old scores did not have.
    const SEEN = {
        rocks:   [500, 1500, 4000, 9000, 18000, 28000, 50000],
        crystal: [500, 1500, 4500, 9500, 18000, 30000, 50000],
        ocean:   [500, 1500, 4500, 11500, 19000, 30000, 50000],
        royal:   [800, 2500, 7900, 16000, 28000, 42000, 70000],
        cosmic:  [500, 1500, 4000, 7000, 17500, 33000, 50000],
        volcano: [150, 700, 3800, 7800, 18000, 28000, 45000],
        pixel:   [500, 1500, 4500, 9500, 17000, 26000, 45000],
        odd:     [500, 1500, 4500, 10000, 23000, 35000, 55000],
        cyber:   [800, 2500, 6000, 12000, 21000, 32000, 55000],
        neon:    [500, 1500, 5000, 12500, 27000, 40000, 65000],
        pets:    [500, 1500, 4500, 9500, 16500, 29000, 48000],
        atoms:   [30, 120, 300, 700, 1200, 2000, 3600, 7900, 15000, 32000, 60000]
    };
    const FOUND = `${GAME.id}.found.`, MADE = `${GAME.id}.made.`;
    const given = sk => sk.swirl ? 0 : ((sk.blocks && sk.blocks.drops) || DROP_TIERS) - 1;   // (the highest level that is there without a merge)
    const bestIn = i => Math.max(...['', '.reverse'].map(end => +read(`${GAME.id}.best${i ? `.set.${SKINS[i].id}` : ''}${end}`) || 0));
    function guess(i) {
        const list = SEEN[SKINS[i].id] || SEEN.rocks, best = bestIn(i);
        let top = given(SKINS[i]);
        list.forEach((score, k) => { if (best >= score) top = Math.max(top, ALL - list.length + k); });
        // (the second set opens with gems of the first one: they were made)
        if (!i && UNLOCK.opened > 0 && GAME.unlocks) top = Math.max(top, ...GAME.unlocks[0].map(([tier]) => tier));
        return top;
    }
    const records = {};
    function record(id) {
        if (records[id]) return records[id];
        const i = SKINS.findIndex(sk => sk.id === id), raw = read(FOUND + id), known = raw !== null && raw !== '' && Number.isFinite(+raw);
        let top = known ? clamp(Math.floor(+raw), 0, TOP) : guess(i), d = null;
        // (a game that was saved before the book: what is in its jar was made in it)
        if (!known && SKINS[i] === SKIN && !MINE) top = Math.max(top, ...jar().filter(b => !b.rainbow).map(b => b.tier));
        const played = known ? top > 0 : top > given(SKINS[i]) || bestIn(i) > 0;
        top = clamp(Math.max(top, given(SKINS[i])), 0, TOP);
        if (!known) write(FOUND + id, top);
        try { d = JSON.parse(read(MADE + id)); } catch (e) {}
        const counted = !!d && Array.isArray(d.n);
        return records[id] = { id, top, paid: !!(d && d.paid),
            n: SPRITES.map((_, t) => counted && d.n[t] > 0 ? Math.min(1e9, Math.floor(d.n[t])) : 0),
            old: counted && Number.isInteger(d.old) ? clamp(d.old, -1, TOP) : played ? top : -1 };
    }
    const keep = r => write(MADE + r.id, JSON.stringify({ n: r.n, old: r.old, paid: r.paid }));
    SKINS.forEach(sk => record(sk.id));
    const here = record(SKIN.id);
    let keeping = 0;   // (a chain of merges writes the counts once, a second later at the latest; what is new is written at once)
    function keepSoon() { if (!keeping) keeping = setTimeout(keepNow, 900); }
    function keepNow() { if (!keeping) return; clearTimeout(keeping); keeping = 0; keep(here); }
    document.addEventListener('visibilitychange', () => { if (document.hidden) keepNow(); });
    window.addEventListener('pagehide', keepNow);

    // ---------- the ladder ----------
    // The twelve gems of the set, small to great, beside the jar all the time: in colour the ones this game has come to
    // (the greatest of them with a light behind it), pale the ones made in an earlier game, and a dark shape with a
    // question mark for each one never made. A ring calls for the next one after the greatest. It stands under the jar,
    // where there was nothing; on a low screen beside it, and where there is no room there either, on the foot of the glass.
    const Ladder = (() => {
        const el = document.createElement('div'), tray = document.querySelector('.tray'), SIZE = 72;
        el.id = 'ladder'; el.setAttribute('role', 'img');
        const rungs = SPRITES.map((src, t) => {
            const rung = document.createElement('i'), shape = document.createElement('canvas'), gem = document.createElement('canvas'), pic = new Image();
            for (const [c, name] of [[shape, 'shape'], [gem, 'gem']]) { c.width = c.height = SIZE; c.className = name; rung.append(c); }
            pic.onload = () => { draw(gem, pic); shadow(shape, pic); };
            pic.src = src;
            el.append(rung);
            return rung;
        });
        tray.before(el);
        let best = -1, hold = ALL, said = '';   // best: the greatest gem of this game; hold: from this level up it still keeps to itself what was made (NEW! comes first)
        function show() {
            const known = here.top, top = Math.min(best, hold - 1), now = [known, best, hold].join();
            if (now === said) return;
            said = now;
            rungs.forEach((r, t) => { r.className = (t >= hold ? 'unknown' : t <= best ? 'made' : t <= known ? 'known' : 'unknown') + (t === top ? ' top' : '') + (top >= 0 && t === top + 1 ? ' next' : ''); });
            el.setAttribute('aria-label', `${known + 1} of ${ALL} gems found`);
        }
        // the light goes on at a level: a hop, and a ring of light. (turn: it was a dark shape, and turns over)
        function pop(t, turn) {
            const r = rungs[t];
            if (!r.animate || Gems.calm()) return;
            r.querySelector('.gem').animate(turn ? [{ transform: 'scale(0.2, 1.5)', opacity: 0.2 }, { transform: 'scale(2.1)', opacity: 1, offset: 0.4 }, { transform: 'scale(1.15)', offset: 0.75 }, { transform: 'scale(1.32)' }]
                : [{ transform: 'scale(0.8)' }, { transform: 'scale(1.75)', offset: 0.35 }, { transform: 'scale(1.2)', offset: 0.7 }, { transform: 'scale(1.32)' }], { duration: turn ? 520 : 380, easing: 'ease-out' });
            still();
            r.append(ring);
            glow = ring.animate([{ transform: 'scale(0.5)', opacity: 1 }, { transform: `scale(${turn ? 2.6 : 1.9})`, opacity: 0 }], { duration: turn ? 560 : 420, easing: 'ease-out' });
            glow.onfinish = still;
        }
        const ring = document.createElement('b');
        let glow = null;
        function still() { if (glow) { glow.onfinish = null; glow.cancel(); glow = null; } ring.remove(); }
        // where it stands
        function fit() {
            const low = window.innerHeight <= 620, side = low && board.getBoundingClientRect().left >= 41;
            el.className = !low ? 'under' : side ? 'side' : 'foot';
            if (low && el.parentNode !== board) board.append(el);
            else if (!low && el.parentNode === board) tray.before(el);
            tray.classList.toggle('lower', low && !side);
        }
        fit(); show();
        window.addEventListener('resize', fit);
        window.addEventListener('load', fit);
        return {
            show, pop, still, el, rungs,
            get best() { return best; }, set best(t) { best = t; },
            get hold() { return hold; }, set hold(t) { hold = t; },
            // a gem of level t is in the jar now
            reach(t) { if (t <= best) return false; best = t; return true; },
            spot(t) { const q = rungs[t].getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; }
        };
    })();
    function draw(c, pic) { const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, c.width, c.height); g.drawImage(pic, 3, 3, c.width - 6, c.height - 6); }
    // the dark shape of a gem never made, with light on its edge and a question mark
    function shadow(c, pic, mark = 0.56) {
        const S = c.width, g = c.getContext('2d'), one = document.createElement('canvas'), o = one.getContext('2d');
        one.width = one.height = S;
        const cut = colour => { o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, S, S); o.imageSmoothingQuality = 'high'; o.drawImage(pic, 4, 4, S - 8, S - 8); o.globalCompositeOperation = 'source-in'; o.fillStyle = colour; o.fillRect(0, 0, S, S); };
        g.clearRect(0, 0, S, S);
        cut('rgba(196, 180, 255, 0.5)');
        const w = S / 34;
        for (let i = 0; i < 8; i++) g.drawImage(one, Math.cos(i * Math.PI / 4) * w, Math.sin(i * Math.PI / 4) * w);
        cut('#1a0f42');
        g.drawImage(one, 0, 0);
        if (!mark) return;
        g.font = `800 ${Math.round(S * mark)}px Poppins, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = 'rgba(232, 224, 255, 0.92)'; g.fillText('?', S / 2, S * 0.54);
    }

    // ---------- this game ----------
    let news = Array.isArray(savedNews) ? savedNews.filter(t => Number.isInteger(t) && t > 0 && t <= here.top) : [];   // the levels made for the first time ever in it
    let since = [];    // the levels made since the last drop, which an Undo takes back out of the counts
    let before = -1;   // the greatest gem of this game before the last drop
    const greatest = () => Math.max(-1, SWIRL ? (RUSH ? DROPS - 1 : swirlTop > 0 || jar().length ? swirlTop : -1) : -1, ...jar().filter(b => !b.rainbow && !b.seeded).map(b => b.tier));
    Ladder.best = greatest(); Ladder.show();
    onGame('drop', tier => {
        since = []; before = Ladder.best;
        if (!rainbow.now && Ladder.reach(TWINS ? Math.max(tier, currentMate) : tier)) Ladder.show();
    });
    onGame('booster', kind => {
        if (kind === 'star' && Ladder.reach(greatest())) { Ladder.show(); Ladder.pop(Ladder.best); }   // (a gem that was lifted is in the jar all the same)
        if (kind !== 'undo') return;
        since.forEach(t => { here.n[t] = Math.max(0, here.n[t] - 1); });
        since = [];
        keepSoon();
        Ladder.best = Math.min(Ladder.best, before); Ladder.show();
    });
    onGame('restart', () => {
        news = []; since = []; moment = null; sign = null; prize = false; before = -1;
        if (flying) flying.remove();
        Ladder.still(); Ladder.best = greatest(); Ladder.hold = ALL; Ladder.show();
    });
    onGame('merge', (tier, points, combo, seeded) => {
        const fresh = !seeded && tier > here.top;
        if (fresh) Ladder.hold = Math.min(Ladder.hold, tier);
        if (Ladder.reach(tier)) { Ladder.show(); if (!fresh && tier < Ladder.hold) Ladder.pop(tier); }
        if (seeded) return;
        here.n[tier]++; since.push(tier);
        if (tier <= here.top) { keepSoon(); return; }
        here.top = tier;
        write(FOUND + here.id, tier);
        keep(here);
        news.push(tier);
        moment = { tier, wait: 0 };   // (one that was still waiting is part of this one now, or soon will be: only the greater is shown)
        wake();
        emitGame('discover', tier);   // (the XP for it: meta.js)
        if (pay(here)) prize = true;
    });

    // ---------- the first time ever: NEW! ----------
    // It is said on the gem itself: NEW! at its upper edge, its name at its lower edge, light behind it, for 1.2 seconds,
    // and it goes along with the gem. So it covers no more than the gem, never the gem in hand, and nothing stops for it.
    // It waits until the jar is quiet: no praise word or FEVER!, no message, no missions' card, and no points on its place.
    // A gem that has merged on by then has nothing to say any more, and the greater one is new as well.
    const SAY = 1.2, PATIENCE = 5;   // (seconds; after that much waiting it goes without a word)
    const HAND = Math.max(...TIERS.slice(0, DROPS)) * 2 * SPRITE_FIT + 14;
    const ROOM = SWIRL ? [SWIRL.y - SWIRL.ring + 4, GAME_HEIGHT] : FLOAT ? [2, GAME_HEIGHT - HAND] : [HAND, GAME_HEIGHT];   // (from where to where it may stand)
    let moment = null, sign = null, awake = false, last = 0;
    function wake() { if (!awake) { awake = true; last = performance.now(); requestAnimationFrame(tick); } }
    function tick(now) {
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        if (sign && (sign.t >= sign.dur || (sign.age += dt) > SAY + 0.6)) sign = null;   // (age: were the effects cleared, it would not end by itself)
        if (moment && !covered()) {
            moment.wait += dt;
            if (isGameOver || moment.wait > PATIENCE) quiet();
            else if (moment.wait > 0.26 && !sign && !hushed()) say();
        }
        // the last of the twelve: when its own moment is over
        if (prize && !moment && !sign && !covered() && (isGameOver || !hushed())) { prize = false; if (!isGameOver) showToast(`All ${ALL} gems found: +${num(PRIZE)} XP`); }
        if (moment || sign || prize) requestAnimationFrame(tick); else awake = false;
    }
    const covered = () => !!document.querySelector('.overlay.show') || !!(window.Meta && Meta.menuOpen);
    const toastUp = () => !!toastEl.getAnimations && toastEl.getAnimations().some(a => a.playState === 'running');
    const hushed = () => FX.speaks() || toastUp() || !!document.querySelector('#mission-card.mi-on, .mi-fly, #lesson.on') || $('tut-bubble').style.display === 'block';
    const inJar = b => !b.isMerging && engine.world.bodies.includes(b);
    function say() {
        const { tier, wait } = moment, body = jar().filter(b => b.tier === tier && !b.rainbow).sort((a, b) => b.id - a.id)[0];
        if (!body) { quiet(); return; }
        const e = newSign(body, tier);
        place(e, 0);
        if (wait < 1.1 && FX.texts().some(t => !t[4] && e.boxes.some(b => over(t, b)))) return;   // (its points still hang there)
        moment = null;
        sign = FX.sign(e);
        fly(e);
        const big = tier >= 6;   // (from level 7 up it is a greater moment)
        Gems.shineOut(body, big ? 1.5 : 1.2, big ? 2.5 : 2.1);
        Sound.play(big ? 'discover' : 'claim');
        Haptics.play(big ? 'praise' : 'mission', 2);
        if (big && !Gems.calm()) FX.confetti(tier >= 9 ? 44 : 24);
    }
    // no word for it (it has merged on, or it was never quiet): the ladder shows it all the same
    function quiet() { moment = null; reveal(); }
    function reveal() {
        const from = Ladder.hold;
        if (from >= ALL) return;
        Ladder.hold = moment ? Math.min(moment.tier, ALL) : ALL;
        Ladder.show();
        const t = Math.min(Ladder.best, here.top);
        if (t >= from && t < Ladder.hold) Ladder.pop(t, true);
    }
    // a star goes from the gem to its place on the ladder, where the question mark turns over
    let flying = null;
    function fly(e) {
        const go = () => {
            const calm = Gems.calm() || !Element.prototype.animate || document.hidden || !inJar(e.body);
            if (calm) { reveal(); return; }
            const b = board.getBoundingClientRect(), k = board.clientWidth / GAME_WIDTH, from = { x: b.left + board.clientLeft + e.x * k, y: b.top + board.clientTop + e.y * k }, to = Ladder.spot(e.tier);
            const s = document.createElement('div'), size = 34, bow = (from.x < to.x ? -1 : 1) * 46, steps = [];
            s.className = 'book-star';
            for (let i = 0; i <= 8; i++) {   // (a curve, quicker and quicker)
                const q = (i / 8) ** 1.5, u = 1 - q, mx = (from.x + to.x) / 2 + bow, my = Math.min(from.y, to.y) + Math.abs(from.y - to.y) * 0.3;
                steps.push({ transform: `translate(${(u * u * from.x + 2 * u * q * mx + q * q * to.x - size / 2).toFixed(1)}px, ${(u * u * from.y + 2 * u * q * my + q * q * to.y - size / 2).toFixed(1)}px) rotate(${Math.round(i * 45)}deg) scale(${(i ? 1.25 - 0.7 * q : 0.3).toFixed(2)})`, opacity: i ? 1 : 0 });
            }
            document.body.append(s);
            flying = s;
            const land = () => { if (s.isConnected) { s.remove(); reveal(); } };   // (a new game has taken it away)
            s.animate(steps, { duration: 460, fill: 'both' }).onfinish = land;
            setTimeout(land, 900);   // (were the page hidden meanwhile, it lands all the same)
        };
        const game = gameNo;
        setTimeout(() => { if (game === gameNo) go(); }, 260);
    }
    const over = (a, b) => Math.abs(a[0] - b[0]) < a[2] + b[2] && Math.abs(a[1] - b[1]) < a[3] + b[3];
    // (a long name goes in two lines, cut at the space nearest the middle)
    function inLines(text) {
        const cut = [...text].map((c, i) => c === ' ' ? i : -1).filter(i => i > 0).sort((p, q) => Math.abs(p - text.length / 2) - Math.abs(q - text.length / 2))[0];
        return text.length > 12 && cut ? [text.slice(0, cut), text.slice(cut + 1)] : [text];
    }
    const titled = but => FX.texts(but).find(t => t[4]);   // (from level 10 up the effects write the name in big letters: fx.js title)
    function newSign(body, tier) {
        const cols = Gems.coloursOf(SPRITES[tier]), hue = /hsl\((-?\d+)/.exec(cols[0]), look = `new${tier}`;
        Letters.look(look, ['#ffffff', cols[1], cols[0]], hue ? `hsl(${hue[1]}, 70%, 13%)` : '#22133f');
        const lines = titled() ? [] : inLines(FX.gemName(tier));
        const size = lines.length > 1 ? 25 : 29, half = Math.max(0, ...lines.map(l => Letters.width(l, size, look) / 2));
        return { dur: SAY, body, tier, look, lines, size, half, x: body.position.x, y: body.position.y, r: TIERS[tier], age: 0, draw: drawNew, boxes: [] };
    }
    // where NEW! and the name stand just now: at the edges of a great gem, just outside a small one, never in the hand's place
    function place(e, dt) {
        if (inJar(e.body)) {
            const go = dt && !Gems.calm() ? Math.min(1, dt * 22) : 1;
            e.x += (e.body.position.x - e.x) * go; e.y += (e.body.position.y - e.y) * go;
        } else e.dur = Math.min(e.dur, e.t + 0.16);   // (it has merged on, or is gone)
        const out = e.r < 46 ? e.r + 12 : e.r * 0.9, tall = e.lines.length * e.size * 0.46;
        const top = clamp(e.y - out, ROOM[0] + 18, ROOM[1] - 40 - tall * 2), low = clamp(e.y + out + tall * 0.4, top + 20 + tall, ROOM[1] - tall - 4);
        const name = e.lines.length ? null : titled(e);
        if (name) {   // (at the upper left corner of the big letters, or under them when they stand by the gem in hand)
            const up = name[1] - name[3] - 7;
            e.spot = [Math.max(56, GAME_WIDTH / 2 - name[4] + 30), up - 18 >= ROOM[0] ? up : name[1] + name[3] + 14];
        }
        e.boxes[0] = e.spot ? [...e.spot, 52, 18] : [clamp(e.x - Math.min(18, e.r * 0.3), 52, GAME_WIDTH - 52), top, 52, 18];
        if (e.lines.length) e.boxes[1] = [clamp(e.x, e.half + 6, GAME_WIDTH - e.half - 6), low, e.half, tall];
    }
    const spring = q => q <= 0 ? 0 : q >= 1 ? 1 : 1 - Math.pow(2, -9 * q) * Math.cos(q * 15);
    function drawNew(ctx, K, e, k, dt) {
        place(e, dt);
        // a big word that comes up where it stands has the word
        if (e.t < e.dur - 0.16 && FX.speaks() && FX.texts(e).some(t => t[2] > 60 && e.boxes.some(b => over(t, b)))) e.dur = e.t + 0.16;
        const calm = Gems.calm(), fade = Math.min(1, (e.dur - e.t) / 0.16), [nx, ny] = e.boxes[0];
        // a ring that opens round the gem, and stars that wink at its edge
        if (!calm) {
            const q = e.t / 0.4;
            if (q < 1) {
                ctx.globalAlpha = 0.9 * (1 - q); ctx.lineWidth = 5 * (1 - q) + 1; ctx.strokeStyle = '#fff3b8';
                ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (1 + 0.12 * q) + 26 * q, 0, Math.PI * 2); ctx.stroke();
            }
            for (let i = 0; i < 6; i++) {
                const w = (e.t - 0.06 - i * 0.11) / 0.46, a = i * 2.4 + 0.5;
                if (w > 0 && w < 1) wink(ctx, e.x + Math.cos(a) * e.r * 1.04, e.y + Math.sin(a) * e.r * 1.04, (i % 2 ? 34 : 24) * Math.sin(w * Math.PI), w * 0.7, fade);
            }
        }
        ctx.globalAlpha = calm ? fade * Math.min(1, e.t / 0.15) : fade;
        e.lines.forEach((l, j) => {
            const [x, y] = e.boxes[1], n = l.length;
            Letters.draw(ctx, K, l, x, y + (j * 2 - (e.lines.length - 1)) * e.size * 0.46, e.size, e.look, calm ? null : i => [spring((e.t - 0.1 - j * 0.05 - i * 0.16 / n) / 0.32), 0, 0]);
        });
        ctx.save();
        ctx.translate(nx, ny); ctx.rotate(calm ? 0 : -0.12 + 0.05 * Math.sin(e.t * 9) * Math.max(0, 1 - e.t));
        Letters.draw(ctx, K, 'NEW!', 0, 0, e.tier >= 6 ? 37 : 32, 'gold', calm ? null : i => [spring((e.t - i * 0.035) / 0.34), 0, 0]);
        ctx.restore();
    }
    let star = null;
    function wink(ctx, x, y, size, turn, alpha) {   // a small star of light (drawn once)
        if (!star) {
            star = document.createElement('canvas'); star.width = star.height = 72;
            const c = star.getContext('2d'), g = c.createRadialGradient(36, 36, 0, 36, 36, 26);
            g.addColorStop(0, 'rgba(255, 255, 255, 0.95)'); g.addColorStop(0.3, 'rgba(255, 240, 170, 0.5)'); g.addColorStop(1, 'rgba(255, 225, 130, 0)');
            c.fillStyle = g; c.fillRect(0, 0, 72, 72);
            c.fillStyle = '#ffffff';
            for (const [w, h] of [[35, 3], [3, 35]]) { c.beginPath(); c.ellipse(36, 36, w, h, 0, 0, Math.PI * 2); c.fill(); }
        }
        ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.rotate(turn);
        ctx.drawImage(star, -size / 2, -size / 2, size, size);
        ctx.restore();
    }

    // ---------- the gem book ----------
    // A line about every gem, from level 1 to 12: true where the gem is a real thing, short, and nice to find. (The Atoms
    // have theirs in game.js, MODES facts.)
    const LINES = {
        rocks: ['Rolled smooth by a river, for ages', 'Sand that held hands and became stone', 'A forest, buried millions of years ago', 'Its green stripes grew one by one',
            'The stone people give for love', 'Plain outside, a purple cave inside', 'Named after Turkey, but not from there', 'It never rusts. Not in a thousand years',
            'A ruby is a sapphire that is red', 'Tiny balls inside make its rainbow', 'Shine a light: a star moves on it', 'Only a diamond can scratch a diamond'],
        crystal: ['Like a window on a winter morning', 'It helps watches keep the time', 'Named after the lemon', 'Some glow blue under a black light',
            'Named after the sky, for its blue', 'For centuries, people called it ruby', 'Painters once made their blue from it', 'It looks like embers that never go out',
            'A metal that builds rainbow stairs', 'Green outside, pink inside. No seeds!', 'Half amethyst, half citrine, one stone', 'The cave had a heart all along'],
        ocean: ['Once a bottle, smoothed by the waves', 'An oyster made it, layer by layer', 'Tiny animals built it, branch by branch', 'A sea snail lives in this rainbow',
            'It dripped down a tree, ages ago', 'Found in just one place on Earth', 'No bones, no heart, no brain. No worry', 'Not black at all. Look closer!',
            'It swam when dinosaurs walked', 'It seems to glow, even in the shade', 'A pink pearl from a big sea snail', 'A drop of the deep sea, made to last'],
        royal: ['In old China it was worth more than gold', 'Romans pressed their seals with it', 'A little sunlight to wear', 'Its name means water of the sea',
            'Purple was once only for kings', 'Every colour but red is a sapphire', 'Its little flaws are called a garden', 'Found only near one mountain in Africa',
            'Once it was the king of all gems', 'A night sky with a rainbow in it', 'It fell off a crown. Or off the sky', 'Not for sale. Not even to kings'],
        cosmic: ['Small, but it has been very far away', 'A rock that never joined a planet', 'A dirty snowball with a long tail', 'Footprints up there stay for ages',
            'Red because it is rusty', 'You are here', 'So big, and nowhere to stand', 'Its rings are mostly ice',
            'A million Earths would fit inside', 'Not even light gets out. Careful!', 'More stars than you could ever count', 'Everything there is, in one gem'],
        volcano: ['A stone so full of air that it floats', 'Glass made by a volcano', 'The yellow stone that burns blue', 'Named after the seeds of a pomegranate',
            'Blue flames are hotter than red ones', 'Green gems that volcanoes throw out', 'A little sunset, caught in stone', 'Still warm. Do not put it in a pocket',
            'Vikings may have found the sun with it', 'Gold melts at over 1,000 degrees', 'Handle with care: it may hatch', 'It saw you first'],
        pixel: ['Every hero starts small', 'It is not much, but it is yours', 'It bounces. It is not sorry', 'Shake well. Then run',
            'One more life, just in case', 'Shiny side up. Both sides are shiny', 'It knows your score already', 'Cut from green squares, one by one',
            'Every pixel polished by hand', 'Something rattles inside', 'Too many corners for a real head', 'Sharp on every single edge'],
        odd: ['It looks soft. Do not try it', 'Six sides, and every one a floor', 'Tip it over: it is still a pyramid', 'A cloud you can drop on your foot',
            'Not a plant, not an animal: a mushroom', 'Raindrops look like buns, not like this', 'Snails grow it one turn at a time', 'Three leaves. The lucky ones have four',
            'It stands up only while it spins', 'Do not ring it. The gems are asleep', 'Walk along it and you never arrive', 'A whole world, small enough to hold'],
        cyber: ['A stone that learned to count', 'Made from sand, good with numbers', 'Charged all night, ready all day', 'It turns, so its neighbour turns back',
            'A light that hardly gets warm', 'A whole library fits inside', 'It hums when nobody listens', 'Try to touch it. Your hand goes through',
            'Beep. Beep. It likes you', 'Smile: you can see yourself in it', 'It can count to a billion in a second', 'It is here, and there, and here again'],
        neon: ['Someone left the light on inside', 'It beats when the music plays', 'It goes ting in the orchestra', 'Bees have loved this shape for ages',
            'Real neon is a gas. This one drips', 'The night light of the whole world', 'Far away stars are suns too', 'A square that leaned over',
            'It rains light', 'It sees you in the dark', 'For whoever dances last', 'All the colours. It could not choose'],
        pets: ['When it is happy, it jumps and twists', 'It peeped before it hatched', 'It follows the first one it sees', 'Clever enough to know its own name',
            'It drinks with its skin', 'It carries its lunch in its cheeks', 'It hears a mouse under the snow', 'It sleeps most of the day. Shhh',
            'It sings, and others hear it far away', 'Born with spots, and no roar yet', "Scotland's national animal. Really", 'Its first fire was only a hiccup']
    };
    const setOf = i => MODES[SKINS[i].id];
    const lineOf = (i, t) => (setOf(i).facts || LINES[SKINS[i].id] || [])[t] || '';
    const num = n => Math.round(n).toLocaleString('en-US');
    const make = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
    const CROWN = '<svg viewBox="0 0 24 18" aria-hidden="true"><path fill="currentColor" d="M2 15.5 .6 4.2l6 4.4L12 .8l5.4 7.8 6-4.4L22 15.5z"/></svg>';
    const XP_FOR = t => 250 * (t + 1);   // (what the first time pays: meta.js, 'discover')

    // All twelve gems of a set are worth 10,000 XP, about two minutes of play. Paid once for each set, and written down
    // before it is given: at the moment the last one is made, or, when that was before there was a book, on its page.
    const PRIZE = 10000;
    let prize = false;   // it was just won in this game, and is still to be said
    const complete = r => r.top >= TOP;
    function pay(r) {
        if (r.paid || !complete(r)) return false;
        r.paid = true;
        keep(r);
        if (window.Meta) Meta.addXP(PRIZE);
        return true;
    }

    // the picture of gem t of set i: itself, or its dark shape
    function pictureOf(i, t, known, mark) {
        const src = setOf(i).sprites[t];
        if (known) { const im = make('img'); im.src = src; im.alt = ''; return im; }
        const c = make('canvas'), pic = new Image();
        c.width = c.height = 96;
        pic.src = src;
        (pic.decode ? pic.decode() : new Promise(done => { pic.onload = done; })).then(() => shadow(c, pic, mark)).catch(() => {});
        return c;
    }

    // The shelves of the Collection (game.js renderSets has just put the cards there): on each how many of the twelve were
    // found, the others as shapes; a tap on the gems opens the set's page. Choosing a set is the button under it, as ever.
    const heading = make('div'); heading.id = 'sets-found';
    function shelves(list) {
        let found = 0, full = 0, open = 0;
        [...list.children].forEach((card, i) => {
            const r = record(SKINS[i].id), mine = skinOpen(i), gems = card.querySelector('.set-gems'), head = card.querySelector('.set-head');
            [...gems.children].forEach((im, t) => { if (t > (mine ? r.top : given(SKINS[i]))) im.replaceWith(pictureOf(i, t, false)); });
            if (!mine) return;
            open++; found += r.top + 1; if (complete(r)) full++;
            const chip = make('button', `gb-chip${complete(r) ? ' full' : ''}`, `${complete(r) ? CROWN : ''}<b>${r.top + 1}/${ALL}</b><i></i>`);
            chip.setAttribute('aria-label', `${SKINS[i].name}: ${r.top + 1} of ${ALL} gems found. Open their page`);
            head.append(chip);
            card.classList.toggle('complete', complete(r));
            for (const part of [head, gems]) { part.classList.add('gb-door'); part.addEventListener('click', () => { Sound.play('tap'); turnTo(i, 0); }); }
        });
        if (!heading.isConnected) list.before(heading);
        heading.innerHTML = `<span>${found} of ${SKINS.length * ALL} gems found</span><span class="${full ? 'some' : ''}">${CROWN}${full} of ${SKINS.length} sets complete</span>`;
    }

    // The page of a set: its twelve gems in a case, and a plaque for the one that is touched
    let book = null, at = -1, picked = -1;
    function build() {
        book = make('div', 'overlay', `<div class="panel"><button class="btn-close" aria-label="Close"></button>
            <div class="gb-head"><button class="gb-turn back" aria-label="The set before"></button><div><h2></h2><div class="gb-bar"><i></i></div><div class="gb-state"></div></div><button class="gb-turn" aria-label="The next set"></button></div>
            <div class="gb-case"></div><div class="gb-plaque" aria-live="polite"></div><div class="gb-foot"><button class="pill small green">Use</button></div></div>`);
        book.id = 'gem-book';
        collection.after(book);
        const part = q => book.querySelector(q), step = way => { const all = SKINS.map((_, i) => i).filter(i => skinOpen(i)); Sound.play('tap'); turnTo(all[(all.indexOf(at) + way + all.length) % all.length], way); };
        part('.btn-close').onclick = () => { book.classList.remove('show'); collection.classList.add('show'); shelf.scrollTop = book.from || 0; };
        part('.gb-turn.back').onclick = () => step(-1);
        part('.gb-turn:not(.back)').onclick = () => step(1);
        part('.gb-foot .pill').onclick = () => { const use = document.querySelectorAll('#sets > *')[at].querySelector('.pill.green'); if (use) use.click(); };   // (what the button on its card does)
    }
    const shelf = document.querySelector('#collection .scroll');
    function turnTo(i, way) {
        if (!book) build();
        const r = record(SKINS[i].id), part = q => book.querySelector(q), box = part('.gb-case'), won = pay(r), full = complete(r);
        at = i;
        part('h2').textContent = SKINS[i].name;
        part('.gb-bar i').style.transform = `scaleX(${(r.top + 1) / ALL})`;
        part('.gb-state').className = `gb-state${full ? ' full' : ''}${won ? ' won' : ''}`;
        part('.gb-state').innerHTML = full ? `${CROWN}<b>Complete</b><span>${won ? `+${num(PRIZE)} XP` : `${num(PRIZE)} XP earned`}</span>` : `<b>${r.top + 1} of ${ALL} found</b><span>All ${ALL}: ${num(PRIZE)} XP</span>`;
        box.className = `gb-case${full ? ' full' : ''}`;
        box.innerHTML = '';
        for (let t = 0; t < ALL; t++) {
            const known = t <= r.top, cell = make('button', `gb-gem${known ? '' : ' dark'}${t === r.top + 1 ? ' next' : ''}`), n = r.n[t];
            cell.style.setProperty('--k', t);
            cell.append(pictureOf(i, t, known));
            if (known && n) cell.append(make('em', '', `×${short(n)}`));
            cell.setAttribute('aria-label', known ? nameIn(setOf(i), t) : 'Not found yet');
            cell.onclick = () => { if (t <= r.top) Sound.play('pop', t); else Sound.play('tap'); pick(t); };
            box.append(cell);
        }
        part('.gb-turn').style.visibility = part('.gb-turn:not(.back)').style.visibility = SKINS.filter((_, k) => skinOpen(k)).length > 1 ? '' : 'hidden';
        part('.gb-foot').style.display = SKINS[i] === SKIN ? 'none' : '';
        pick(SKINS[i] === SKIN && news.length ? news[news.length - 1] : r.top);
        if (!book.classList.contains('show')) { book.from = shelf.scrollTop; collection.classList.remove('show'); book.classList.add('show'); }
        if (!Gems.calm() && box.animate) box.animate([{ transform: way ? `translateX(${way * 26}px)` : 'scale(0.96)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' });
        if (won) Sound.play('missionSet');
    }
    function pick(t) {
        const i = at, r = record(SKINS[i].id), set = setOf(i), known = t <= r.top, n = r.n[t], box = book.querySelector('.gb-plaque'), old = t <= r.old;
        picked = t;
        [...book.querySelectorAll('.gb-gem')].forEach((c, k) => c.classList.toggle('on', k === t));
        const big = make('div', 'gb-big'), text = make('div', 'gb-text');
        big.append(pictureOf(i, t, known, 0.5));
        if (known) {
            // (how often: a merge makes a gem. The smallest are dropped as well; what was made before there was a book is not counted)
            const often = n ? `Made ${n === 1 ? 'once' : `${num(n)} times`}${old ? ' since this book began' : ''}` : t <= given(SKINS[i]) ? (t ? 'One of the gems you drop' : 'The smallest one you drop') : 'Made before this book began';
            text.append(make('b'), make('p'), make('small', '', often));
            text.children[0].textContent = nameIn(set, t); text.children[1].textContent = lineOf(i, t);
        } else {
            const how = make('p', 'gb-how', 'Two of these make it:');
            how.append(pictureOf(i, t - 1, t - 1 <= r.top), pictureOf(i, t - 1, t - 1 <= r.top));
            text.append(make('b', '', 'Not found yet'), how, make('small', '', `The first time: ${num(XP_FOR(t))} XP`));
        }
        box.replaceChildren(big, text);
        if (!Gems.calm() && big.animate) big.animate([{ transform: 'scale(0.6)', opacity: 0.3 }, { transform: 'scale(1.1)', opacity: 1, offset: 0.6 }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
    }

    // ---------- for the other parts ----------
    // The next gem nobody has seen here yet: { tier, name, img, found: how many of the twelve are found, of: 12 }, or null
    // when all of them are. And the gems this game has made for the first time ever: [{ tier, name, img }]
    const gem = t => ({ tier: t, name: tierName(t), img: SPRITES[t] });
    return {
        on: true,
        get found() { return here.top; },     // the highest level ever made in this set (0: level 1)
        get news() { return news; },          // the levels this game has made for the first time ever
        next: () => here.top >= TOP ? null : { ...gem(here.top + 1), found: here.top + 1, of: ALL },
        madeNow: () => news.map(gem),
        get saying() { return sign && sign.t < sign.dur ? { tier: sign.tier, boxes: sign.boxes, t: sign.t } : null; },   // (for tests)
        get waiting() { return moment ? moment.tier : null; },
        ladder: Ladder, shelves, turnTo, pick, record,
        get page() { return { at, picked }; }
    };
})();
