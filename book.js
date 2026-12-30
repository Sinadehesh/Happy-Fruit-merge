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

    // ---------- this game ----------
    let news = Array.isArray(savedNews) ? savedNews.filter(t => Number.isInteger(t) && t > 0 && t <= here.top) : [];   // the levels made for the first time ever in it
    let since = [];    // the levels made since the last drop, which an Undo takes back out of the counts
    onGame('drop', () => { since = []; });
    onGame('booster', kind => {
        if (kind !== 'undo') return;
        since.forEach(t => { here.n[t] = Math.max(0, here.n[t] - 1); });
        since = [];
        keepSoon();
    });
    onGame('restart', () => { news = []; since = []; moment = null; sign = null; });
    onGame('merge', (tier, points, combo, seeded) => {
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
            if (isGameOver || moment.wait > PATIENCE) moment = null;
            else if (moment.wait > 0.26 && !sign && !hushed()) say();
        }
        if (moment || sign) requestAnimationFrame(tick); else awake = false;
    }
    const covered = () => !!document.querySelector('.overlay.show') || !!(window.Meta && Meta.menuOpen);
    const toastUp = () => !!toastEl.getAnimations && toastEl.getAnimations().some(a => a.playState === 'running');
    const hushed = () => FX.speaks() || toastUp() || !!document.querySelector('#mission-card.mi-on, .mi-fly') || $('tut-bubble').style.display === 'block';
    const inJar = b => !b.isMerging && engine.world.bodies.includes(b);
    function say() {
        const { tier, wait } = moment, body = jar().filter(b => b.tier === tier && !b.rainbow).sort((a, b) => b.id - a.id)[0];
        if (!body) { moment = null; return; }
        const e = newSign(body, tier);
        place(e, 0);
        if (wait < 1.1 && FX.texts().some(t => e.boxes.some(b => over(t, b)))) return;   // (its points still hang there)
        moment = null;
        sign = FX.sign(e);
        const big = tier >= 6;   // (from level 7 up it is a greater moment)
        Gems.shineOut(body, big ? 1.5 : 1.2, big ? 2.5 : 2.1);
        Sound.play(big ? 'discover' : 'claim');
        Haptics.play(big ? 'praise' : 'mission', 2);
        if (big && !Gems.calm()) FX.confetti(tier >= 9 ? 44 : 24);
    }
    const over = (a, b) => Math.abs(a[0] - b[0]) < a[2] + b[2] && Math.abs(a[1] - b[1]) < a[3] + b[3];
    // (a long name goes in two lines, cut at the space nearest the middle)
    function inLines(text) {
        const cut = [...text].map((c, i) => c === ' ' ? i : -1).filter(i => i > 0).sort((p, q) => Math.abs(p - text.length / 2) - Math.abs(q - text.length / 2))[0];
        return text.length > 12 && cut ? [text.slice(0, cut), text.slice(cut + 1)] : [text];
    }
    function newSign(body, tier) {
        const cols = Gems.coloursOf(SPRITES[tier]), hue = /hsl\((-?\d+)/.exec(cols[0]), look = `new${tier}`;
        Letters.look(look, ['#ffffff', cols[1], cols[0]], hue ? `hsl(${hue[1]}, 70%, 13%)` : '#22133f');
        const lines = tier >= 9 ? [] : inLines(FX.gemName(tier));   // (from level 10 up the effects write the name in big letters: fx.js title)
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
        e.boxes[0] = [clamp(e.x - Math.min(18, e.r * 0.3), 52, GAME_WIDTH - 52), top, 52, 18];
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
        record
    };
})();
