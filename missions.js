// MISSIONS: three small goals in every normal game of Gem Jar, with a reward for all three and new ones at once.
//
// One mission is about points or combos, one about making gems, one about skill. One that is done is ticked off at once,
// in the middle of the game. When all three are done there is XP (and with every fifth three a Zap), and three new ones
// come at once. What is not done stays for the next game. Not in Gem Rush, the Daily Challenge or the Gem Mine, which
// have goals of their own, nor in the fruit game: there nothing of this shows or counts.
//
// They are picked with Math.random from what the step of the ladder holds, by the same rules for everyone; nothing looks
// at how well or badly a game is going. The ladder goes one step up with every three that are done, and stops.
//
// Others use: Missions.list(), .next(), .set, .open() and the events mission(i) and missions(n) (see the end).
const Missions = window.Missions = (() => {
    if (!GAME.missions || RUSH || DAILY || MINE) return { list: () => [], next: () => null, set: 0, open() {} };

    const KEY = `${GAME.id}.missions`;
    const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
    const fmt = n => n.toLocaleString();
    const short = n => n >= 1000 ? `${+(n / 1000).toFixed(1)}k` : String(n);
    const calm = () => !!(calmMotion && calmMotion.matches);

    // ---------- the ladder ----------
    // REACH: what about half of the games of an average player get to in each set, measured with a bot of middling skill
    // (tools/bench.js, 16 to 24 games of each set): the score, the best combo, the most merges from one drop, the most
    // drops in a row that each merge, the fewest gems in the jar after 20 drops, the Fevers. The last step of the ladder
    // asks for that and no more, so that nothing is out of reach for long, and the steps before it for less.
    const TOP = 11;
    const REACH = {
        rocks:   { score: 15000, combo: 16, chain: 5, row: 5, empty: 6, fevers: 2 },
        crystal: { score: 22000, combo: 18, chain: 4, row: 6, empty: 6, fevers: 2 },
        ocean:   { score: 20000, combo: 16, chain: 5, row: 6, empty: 7, fevers: 2 },
        royal:   { score: 28000, combo: 48, chain: 6, row: 9, empty: 11, fevers: 2 },
        cosmic:  { score: 18000, combo: 16, chain: 5, row: 5, empty: 6, fevers: 2 },
        volcano: { score: 3000, combo: 8, chain: 3, row: 3, empty: 7, fevers: 0, make: 0.3, most: 6 },
        pixel:   { score: 16000, combo: 16, chain: 5, row: 5, empty: 5, fevers: 2 },
        odd:     { score: 17000, combo: 15, chain: 4, row: 4, empty: 6, fevers: 2 },
        cyber:   { score: 28000, combo: 24, chain: 4, row: 7, empty: 5, fevers: 2 },
        neon:    { score: 22000, combo: 16, chain: 5, row: 5, empty: 7, fevers: 2 },
        pets:    { score: 15000, combo: 16, chain: 4, row: 6, empty: 6, fevers: 2 },
        atoms:   { score: 11000, combo: 16, chain: 4, row: 7, empty: 3, fevers: 2, make: 0.8 }
    };
    const HERE = REACH[SKIN ? SKIN.id : ''] || REACH.rocks;
    // Gems made in a game on average, in every set nearly the same: 13 each of levels 4 and 5, 15 of level 6, 7 of level
    // 7, 3 of level 8 and 1 of level 9 (in the Volcano, where games are short, about 3 in 10 of that: `make`, and
    // nothing above level 7: `most`). By step: [level (0 is level 1), how many], one of them is picked.
    const MAKE = [
        [[3, 1]], [[3, 5], [4, 4]], [[4, 7], [5, 5]], [[5, 8], [6, 3]], [[5, 11], [6, 5]], [[6, 6], [7, 2]],
        [[6, 8], [7, 3]], [[6, 9], [7, 3]], [[6, 10], [7, 4], [8, 1]], [[6, 12], [7, 5]], [[6, 13], [7, 5], [8, 2]], [[6, 14], [7, 6], [8, 2]]
    ];
    const climb = (s, from, to) => from + (to - from) * (s / TOP) ** 0.75;   // (a little quicker at first)
    const nice = n => n < 10000 ? Math.round(n / 500) * 500 : Math.round(n / 1000) * 1000;
    // XP for all three: 1,500 at first, 4,000 at the top; and a Zap with every ZAP_EVERY-th three
    const xpOf = s => Math.round((1500 + 2500 * s / TOP) / 100) * 100;
    const ZAP_EVERY = 5;

    // ---------- the kinds of missions ----------
    // at: its count in this game, which starts again with every game (a score, a combo ...); without it, it is counted
    // across games. A mission that comes in the middle of a game counts from there: m.from is where its count stood then.
    // ask(s): what the ladder asks for at step s (null: not there yet, or not in this set).
    // most: no set asks for more of it; a saved number above it is wrong.
    // fits(m): whether it can be done in the set that is played now, for one that was given in another set.
    let sawSaved = false;   // the event `saved` (hud.js) has come in this page, so there is such a thing
    const KINDS = {
        score:   { most: 60000, group: 0, at: () => score, ask: s => s ? { n: Math.max(1500, nice(climb(s, 1000, HERE.score))) } : { n: 500 }, fits: m => m.n <= HERE.score * 1.25,
            words: m => `Score ${fmt(m.n)}${midway(m) ? ' more' : ''}`, tag: m => (midway(m) ? '+' : '') + short(m.n) },
        combo:   { most: 80, group: 0, at: () => combo, ask: s => ({ n: Math.round(climb(s, 3, HERE.combo)) }), fits: m => m.n <= HERE.combo + 3,
            words: m => `Get a ×${m.n} combo` },
        make:    { most: 14, group: 1, ask: s => { const [t, n] = one(MAKE[s].filter(([t], i) => !i || t <= (HERE.most || 99))); return { t, n: Math.max(1, Math.round(n * (HERE.make || 1))) }; }, fits: m => m.t <= (HERE.most || TIERS.length - 1),
            words: m => m.n > 1 ? `Make ${m.n} of these` : 'Make this gem', tag: m => m.n > 1 ? m.n - m.have : '' },
        chain:   { most: 9, group: 2, at: () => G.chain, ask: s => ({ n: Math.max(2, Math.round(climb(s, 1.8, HERE.chain))) }), fits: m => m.n <= HERE.chain,
            words: m => `${m.n} merges from one drop`, tag: m => m.n, more: () => 'One gem sets off the next' },
        row:     { most: 12, group: 2, at: () => G.row, ask: s => ({ n: Math.max(2, Math.round(climb(s, 1.8, HERE.row))) }), fits: m => m.n <= HERE.row,
            words: m => `Merge ${m.n} drops in a row`, tag: m => m.n },
        fever:   { most: 2, group: 2, at: () => G.fevers, ask: s => !FEVER || !HERE.fevers || s < 3 ? null : { n: s < 8 ? 1 : HERE.fevers }, fits: m => !!FEVER && m.n <= HERE.fevers,
            words: m => m.n > 1 ? `${m.n} Fevers in one game` : 'Start a Fever', tag: m => m.n > 1 ? `${m.n}×` : '', more: () => `${FEVER.every} merges in one combo` },
        rainbow: { most: 3, group: 2, ask: s => !RAINBOW || s < 2 ? null : { n: s < 5 ? 1 : s < 9 ? 2 : 3 }, fits: () => !!RAINBOW,
            words: m => m.n > 1 ? `Use ${m.n} Rainbow gems` : 'Use a Rainbow gem', tag: m => m.n > 1 ? m.n - m.have : '' },
        // (n: the gems that may be left; it is done or not: 0 of 1 or 1 of 1)
        empty:   { most: 20, group: 2, at: () => G.drops, ask: s => s < 3 ? null : { n: Math.round(climb(s, HERE.empty + 4, HERE.empty)) }, fits: m => m.n >= HERE.empty,
            words: m => `Clear down to ${m.n} gems`, tag: m => m.n, more: () => 'After 20 drops', once: true, after: 20 },
        saved:   { most: 1, group: 2, ask: s => sawSaved && s > 2 ? { n: 1 } : null, fits: () => true,
            words: () => 'Save a jar that is nearly full' }
    };
    // (points for a mission that came in the middle of a game count from there: "Score 5,000 more", or a player who has 9,000 already
    // wonders why it is not done. When the game is over it stands for the next one, where it begins at nothing)
    const midway = m => m.k === 'score' && m.from > 0 && !isGameOver;
    const need = m => KINDS[m.k].once ? 1 : m.n;
    const one = a => a[Math.floor(Math.random() * a.length)];
    // a new mission of a group for step s, unlike those in `not` (as far as there is a choice)
    function pick(group, s, not = []) {
        const all = Object.keys(KINDS).filter(k => KINDS[k].group === group && KINDS[k].ask(s));
        const other = all.filter(k => !not.some(m => m.k === k));
        const k = one(group && other.length ? other : all);   // (points or a combo: either, every time)
        let ask = KINDS[k].ask(s);
        for (let i = 0; i < 6 && not.some(m => m.k === k && m.n === ask.n && m.t === ask.t); i++) ask = KINDS[k].ask(s);
        return { k, ...ask, have: 0, from: 0, done: false };
    }
    // the very first three are the same for everyone, and teach: a better gem, a combo, points
    const firstThree = () => ['make', 'combo', 'score'].map(k => ({ k, ...KINDS[k].ask(0), have: 0, from: 0, done: false }));
    const threeFor = (s, not) => s ? [0, 1, 2].map(g => pick(g, s, not)) : firstThree();

    // ---------- the game that is being played ----------
    // A merge belongs to the drop whose gem was the last to land: one that is still in the air has done nothing yet.
    const nothing = () => ({ drops: 0, chain: 0, row: 0, fevers: 0, left: 0 });
    let G = nothing();   // drops that have landed, merges from the last of them, drops in a row that each merged, Fevers, gems in the jar
    let air = [];        // the drops still in the air: the gems of each, and for how many steps
    let fresh = false;   // a gem has just been let go: it is in the jar at the next step
    let back = null;     // everything as it was before the last drop, for Undo
    const jar = () => Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.isMerging);
    const counted = m => { const c = KINDS[m.k].at(); if (c < m.from) m.from = 0; return c - m.from; };   // its count in this game
    const fromHere = m => { m.have = 0; m.from = KINDS[m.k].at ? KINDS[m.k].at() : 0; };

    function landings() {
        if (fresh) {
            fresh = false;
            const gems = jar().filter(b => b.isDropping && !air.some(d => d.gems.includes(b)));
            if (gems.length) air.push({ gems, steps: 0 });
        }
        if (!air.length) return;
        const down = air.filter(d => ++d.steps > 600 || d.gems.some(b => !b.isDropping || b.isMerging));
        if (!down.length) return;
        air = air.filter(d => !down.includes(d));
        for (const d of down) {
            G.drops++;
            if (!G.chain) G.row = 0;   // (the drop before it merged nothing)
            G.chain = 0;
        }
        G.left = jar().filter(b => !b.isDropping).length;
        check();
    }

    // Look at every mission: how far it is, and whether it is done. Then new ones, if that was the last of the three.
    function check() {
        if (lesson()) return;
        const ticked = [];
        list.forEach((m, i) => {
            if (m.done) return;
            const kind = KINDS[m.k];
            if (kind.at) {
                const c = counted(m);
                m.now = kind.once ? +(c >= kind.after && G.left <= m.n) : c;
                m.have = Math.max(m.have, m.now);   // (the best of this game)
            }
            if (m.have < need(m)) return;
            m.have = m.now = need(m);
            m.done = true;
            ticked.push(i);
        });
        if (ticked.length) {
            const was = list, all = list.every(m => m.done), won = all && nextThree(), at = place();
            save();
            ticked.forEach(i => { Show.tick(was[i], at); emitGame('mission', i); });
            if (all) { Show.allDone(won); emitGame('missions', sets); }
        }
        Show.rings();
    }
    // where in the jar it happened: at the two gems that are merging (or nowhere: null)
    function place() {
        const two = Composite.allBodies(engine.world).filter(b => b.tier !== undefined && b.isMerging).slice(-2);
        return two.length ? { x: (two[0].position.x + two[two.length - 1].position.x) / 2, y: flipY((two[0].position.y + two[two.length - 1].position.y) / 2) } : null;
    }
    function nextThree() {
        sets++;
        const won = { xp: xpOf(step), zaps: sets % ZAP_EVERY ? 0 : 1, sets };
        due = { xp: (due ? due.xp : 0) + won.xp, zaps: (due ? due.zaps : 0) + won.zaps };
        step = Math.min(TOP, step + 1);
        list = threeFor(step, list);
        list.forEach(fromHere);
        return won;
    }
    // The reward is kept (and saved) until it is paid: when its picture has reached the level at the top, or at once
    // when the game ends or the page is left before that. So it is paid once, whatever happens.
    let due = null;
    function pay() {
        if (!due) return;
        const { xp, zaps: z } = due;
        due = null;
        save();
        if (window.Meta) Meta.addXP(xp);
        if (z) addZaps(z);
    }

    // ---------- saving ----------
    // Kept: how many threes are done, the step, the three with how far they are, a reward that is not paid yet, and the
    // counts of the game in progress, with which game that is (the Spiral Atoms keep a game of their own).
    // Anything in it that cannot be right is left out; with nothing left, or no storage, it starts as for a new player.
    let sets = 0, step = 0, list = [], seen = null, unsaved = 0;
    function save() {
        unsaved = 0;
        try { localStorage.setItem(KEY, JSON.stringify({ v: 1, sets, step, due, seen, game: { key: SAVE_KEY, ...G }, list: list.map(({ k, n, t, have, from, done }) => ({ k, n, t, have, from, done })) })); } catch (e) {}
    }
    (function load() {
        let d = null;
        try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
        const whole = (n, most) => Number.isInteger(n) && n >= 0 && n <= most;
        const good = m => m && Object.hasOwn(KINDS, m.k) && whole(m.n, KINDS[m.k].most) && m.n > 0 && whole(m.have, m.n + 1e7) && (m.k !== 'make' || whole(m.t, TIERS.length - 1));
        d = d && typeof d === 'object' && d.v === 1 ? d : {};
        sets = whole(d.sets, 1e6) ? d.sets : 0;
        // a player who comes with a level (one who played before there were missions) starts further up the ladder: at
        // level 12 (an hour or so of play) or more at the top
        step = whole(d.step, TOP) ? d.step : Math.min(TOP, Math.max(1, playerLevel()) - 1);
        due = d.due && whole(d.due.xp, 1e5) && whole(d.due.zaps, 99) ? { xp: d.due.xp, zaps: d.due.zaps } : null;
        seen = d.seen && typeof d.seen.what === 'string' && Number.isFinite(d.seen.at) ? { what: d.seen.what, at: d.seen.at } : null;
        const old = Array.isArray(d.list) && d.list.length === 3 && d.list.every(good) && !d.list.every(m => m.done);
        list = old ? d.list.map(m => ({ k: m.k, n: m.n, t: m.t, have: Math.max(0, m.have), was: Math.max(0, m.have), from: whole(m.from, 1e9) ? m.from : 0, done: !!m.done })) : threeFor(step, []);
        // one that cannot be done in the set that is played now makes room for one that can
        const fresh = old ? list.map((m, i) => !m.done && !KINDS[m.k].fits(m) && !!(list[i] = pick(KINDS[m.k].group, step, list))) : [true, true, true];
        // The game in progress came back with its counts: it goes on. Another game in progress (the other save), or a
        // mission that is new: they count from where the game stands. A new game: from nothing.
        const going = score > 0 || jar().length > 0, same = going && !!d.game && d.game.key === SAVE_KEY;
        if (same) for (const k in G) if (whole(d.game[k], 1e6)) G[k] = d.game[k];
        list.forEach((m, i) => { if (!m.done && KINDS[m.k].at && !(same && !fresh[i])) { if (going) fromHere(m); else m.have = m.from = 0; } });
        save();
    })();
    window.addEventListener('pagehide', () => { pay(); save(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

    // ---------- listening to the game ----------
    // the first game's lesson (meta.js): nothing counts yet, and when it is over the missions begin from there
    let taught = false;
    const lesson = () => !!window.Meta && Meta.tutorialStep > 0;
    onGame('drop', () => {
        if (lesson()) { taught = true; return; }
        back = { G: { ...G }, list: list.map(m => [m, m.have, m.from]) };
        fresh = true;
    });
    onGame('merge', tier => {
        if (lesson()) return;
        landings();
        if (!G.chain++) G.row++;
        for (const m of list) {
            if (m.k === 'make' && m.t === tier && !m.done) m.have++;
            if (m.k === 'empty') G.left = jar().filter(b => !b.isDropping).length + 1;   // (the gem that is being made comes in a moment)
        }
        unsaved = unsaved || 1;
        check();
    });
    // (a Fever that comes back with a saved game or a drop taken back is not a new one: only a new one is whole)
    onGame('fever', on => { if (on && fever === FEVER.steps && !lesson()) { G.fevers++; check(); } });
    onGame('rainbow', what => { if (what === 'merge') { count('rainbow'); } });
    // (hud.js sends it with how far the time over the line had run, 0 to 1: a gem that only trembles there is no save)
    onGame('saved', (k = 1) => { if (k < 0.5) return; sawSaved = true; count('saved'); });
    function count(kind) { for (const m of list) if (m.k === kind && !m.done) m.have++; check(); save(); }
    // Undo: a drop that is taken back has not happened, so what it counted is taken back too and nothing can count
    // twice. But what it finished stays finished, as the XP of an undone drop stays: a tick that was given is never
    // taken away, nor given again. Missions that came after that drop start from the game as it is now.
    onGame('booster', kind => {
        if (kind === 'undo' && back) {
            G = { ...back.G };
            for (const m of list) {
                if (m.done) continue;
                const was = back.list.find(b => b[0] === m);
                if (was) [, m.have, m.from] = was; else fromHere(m);
            }
            air = []; fresh = true; back = null;   // (a gem that was in the air before it is in the air again)
        }
        G.left = jar().filter(b => !b.isDropping).length;
        check();
        save();
    });
    onGame('restart', () => {
        pay();
        G = nothing(); air = []; fresh = false; back = null;
        for (const m of list) { if (!m.done && KINDS[m.k].at) m.have = m.from = m.now = 0; m.was = m.have; }
        save();
        Show.restart();
    });
    onGame('gameOver', () => { pay(); save(); Show.settle(); });
    Events.on(engine, 'beforeUpdate', () => {
        if (fresh || air.length) landings();
        if (unsaved && ++unsaved > 60) save();   // (at most once a second)
        Show.beat();
    });

    // ---------- on the screen ----------
    // Pictures: a gem of the set, the Rainbow gem, or one drawn here. A combo is its number, as the game writes it.
    const svg = inside => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${inside}</svg>`);
    const ball = (x, y, r, c, light) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x - r * 0.32}" cy="${y - r * 0.36}" r="${r * 0.3}" fill="${light}"/>`;
    const arrow = (x, y, c) => `<path d="M${x - 2} ${y}h4v9h3.4L${x} ${y + 15}l-5.4-6h3.4z" fill="${c}"/>`;
    const PICTURE = {
        score: svg('<path d="M9.5 7H4.6c-.2 6 2.6 9 7 9M22.500 7h4.900c.2 6-2.600 9-7 9" fill="none" stroke="#e79a17" stroke-width="2.600" stroke-linecap="round"/><path d="M8 4h16v8.500a8 8 0 0 1-16 0z" fill="#ffd25e"/><path d="M11 6h3v10.500c-2-.8-3-2.400-3-4.500z" fill="#fff3c4"/><path d="M14 20h4v4h-4z" fill="#e79a17"/><path d="M10 23.500h12a1.500 1.500 0 0 1 1.500 1.500v3h-15v-3a1.500 1.500 0 0 1 1.500-1.500z" fill="#ffd25e"/>'),
        combo: svg('<path d="M8 8l16 16M24 8L8 24" stroke="#ffd25e" stroke-width="6.500" stroke-linecap="round"/>'),
        chain: svg(ball(6, 25, 4, '#7dd3ff', '#fff') + ball(14, 18.5, 5.5, '#ff8ac4', '#fff') + ball(23, 10, 7.5, '#ffd25e', '#fff')),
        row: svg(arrow(6.500, 4, '#ffd25e') + arrow(16, 8.500, '#ff8ac4') + arrow(25.500, 13, '#7dd3ff')),
        fever: svg('<path d="M16.500 2c1 5 8.500 8 8.500 16.500A9 9.500 0 0 1 16 29a9 9.500 0 0 1-9-10c0-4 2-6 3.500-8.500.4 2.500 1.200 3.500 2.500 4C12.500 9.500 14 5 16.500 2z" fill="#ff7a1f"/><path d="M16.500 14c.6 3 4 4.500 4 9a4.600 5 0 0 1-9.200 0c0-2.500 1.200-3.600 2-5 .4 1.200 1 1.600 1.600 1.800-.2-2 .4-4 1.600-5.800z" fill="#ffe06a"/>'),
        empty: svg('<path d="M9 4h14" stroke="#e6dcff" stroke-width="3" stroke-linecap="round"/><path d="M10 7h12c0 3 4 4 4 9v7a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5v-7c0-5 4-6 4-9z" fill="rgba(255,255,255,.18)" stroke="#e6dcff" stroke-width="2.200"/>' + ball(12, 23.500, 3.400, '#7dd3ff', '#fff') + ball(19.500, 23, 3.800, '#ffd25e', '#fff')),
        saved: svg('<circle cx="16" cy="16" r="9.500" fill="none" stroke="#fff" stroke-width="7"/><circle cx="16" cy="16" r="9.500" fill="none" stroke="#ff5a6e" stroke-width="7" stroke-dasharray="7.460 7.460" transform="rotate(22)" transform-origin="16 16"/>')
    };
    const icon = m => m.k === 'make' ? (BLOCKS && blockUrl[m.t]) || SPRITES[m.t] : m.k === 'rainbow' ? RAINBOW.url : PICTURE[m.k];
    const face = m => m.k === 'combo' ? `<b${m.n > 9 ? ' class="long"' : ''}>×${m.n}</b>` : `<img src="${icon(m)}" alt="">`;
    const TICK = '<svg class="mi-tick" viewBox="0 0 32 32"><path d="M8 17l5.500 5.500L24.500 11" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const BOLT = '<img src="assets/ui/icon_bolt.webp" alt="">', STAR = '<img src="assets/ui/icon_star.webp" alt="">';
    // the ring of a token, 0 to 1: how near it is right now
    function part(m) {
        const k = m.k;
        if (m.done) return 1;
        if (k === 'empty') return counted(m) < KINDS.empty.after ? 0 : Math.min(0.96, m.n / Math.max(1, G.left));
        if (k === 'fever') return Math.min(0.98, ((m.now | 0) + (typeof feverFill === 'function' ? (fever > 0 ? 0 : feverFill()) : combo % FEVER.every / FEVER.every)) / m.n);
        return Math.min(1, (KINDS[k].at ? m.now | 0 : m.have) / need(m));
    }

    const Show = (() => {
        const home = document.getElementById('row-right');
        const box = el('button', 'no-drop'), line = el('span'), card = el('div'), prize = el('span');
        box.id = 'missions'; box.setAttribute('aria-label', 'Missions');
        line.id = 'mission-say'; card.id = 'mission-card'; prize.id = 'mission-prize';
        home.append(box);
        board.append(card);
        let tokens = [], jobs = [], busy = false, timers = [], flying = [], ready = false, steps = 0;
        const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
        const again = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };   // (starts its movement anew)

        // ---- the tokens ----
        function token(m) {
            const e = el('span', 'mi', `<svg class="mi-ring" viewBox="0 0 40 40"><circle cx="20" cy="20" r="17.5"/><circle class="now" cx="20" cy="20" r="17.5" pathLength="100"/></svg><i class="mi-face">${face(m)}</i>${TICK}<b class="mi-tag"></b>`);
            const t = { m, e, ring: e.querySelector('.now'), tag: e.querySelector('.mi-tag'), at: -1, says: null };
            look(t);
            return t;
        }
        function look(t) {   // its ring and its number, where they have changed
            const { m } = t, at = Math.round(part(m) * 100), says = m.done || !KINDS[m.k].tag ? '' : String(KINDS[m.k].tag(m));
            if (at !== t.at) { t.at = at; t.ring.style.strokeDasharray = `${at} 100`; t.ring.style.opacity = at ? 1 : 0; }
            if (says !== t.says) { t.says = says; t.tag.textContent = says; }
        }
        function put(hidden) {   // the tokens as the missions are now
            tokens = list.map(token);
            tokens.forEach(t => { t.e.classList.toggle('mi-done', t.m.done); t.e.classList.toggle('mi-out', !!hidden); });
            box.replaceChildren(...tokens.map(t => t.e), line, prize);
        }
        const rings = () => { for (const t of tokens) if (!t.m.done) look(t); };

        // a short line under the tokens: what was done, or what is new
        function say(html, cls, ms) {
            line.innerHTML = html;
            line.className = cls;
            again(line, 'mi-on');
            clearTimeout(say.timer);
            say.timer = setTimeout(() => line.classList.remove('mi-on'), ms);
        }

        // A picture flies from one place on the page to another (the places are looked up once, before it starts), in a
        // bow; then `there` is called. Without movement (as the player asked of the phone) it is there at once.
        const middle = e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; };
        function fly(html, from, to, ms, there, { size = 30, end = 0.6, bow = 50, wait = 0 } = {}) {
            if (calm() || !Element.prototype.animate || document.hidden) { later(there, wait); return; }
            const e = el('div', 'mi-fly', html), at = (x, y, k) => `translate(${x - size / 2}px, ${y - size / 2}px) scale(${k})`;
            e.style.width = e.style.height = `${size}px`;
            document.body.append(e);
            flying.push(e);
            const mx = (from.x + to.x) / 2 + (to.y > from.y ? -bow : bow) * 0.4, my = (from.y + to.y) / 2 - bow * 0.3;
            e.animate([{ transform: at(from.x, from.y, 0.4), opacity: 0 }, { transform: at(from.x, from.y - 12, 1.25), opacity: 1, offset: 0.22 }, { transform: at(mx, my, 1.1), offset: 0.6 }, { transform: at(to.x, to.y, end) }], { duration: ms, delay: wait, easing: 'ease-in-out', fill: 'both' });
            later(() => { e.remove(); there(); }, ms + wait);
        }

        // ---- what there is to show comes one after the other ----
        function add(job) { jobs.push(job); if (!busy) later(run, 0); }
        function run() {
            if (busy || !jobs.length || !ready) return;
            busy = true;
            jobs.shift()(() => { busy = false; run(); });
        }

        // The start of a game: the three in words in the empty middle of the jar for a moment, then each goes to its place
        // at the top. Was the same seen a short while ago, the tokens only say hello.
        const what = () => `${sets}:${list.map(m => m.k + m.n + (m.t || '') + (m.done ? '+' : '')).join()}`;
        function hello() {
            const now = Date.now(), same = seen && seen.what === what() && Math.abs(now - seen.at) < 10 * 60000;
            seen = { what: what(), at: now };
            save();
            let waited = 0;
            add(function show(done) {
                if (same) {
                    put();
                    tokens.forEach((t, i) => { t.e.style.setProperty('--i', i); t.e.classList.add('mi-hop'); });
                    later(done, 700);
                    return;
                }
                if (hintToCome() || (toastUp() && waited++ < 16)) { later(() => show(done), 300); return; }   // (first the set's own rule, at the first drop; and never beside another message)
                put(true);
                card.innerHTML = `<b>Missions</b>${list.map((m, i) => `<p style="--i:${i}"${m.done ? ' class="mi-done"' : ''}><i class="mi"><i class="mi-face">${face(m)}</i>${TICK}</i><span>${KINDS[m.k].words(m)}</span></p>`).join('')}`;
                card.className = 'mi-on';
                let gone = false;
                const go = () => {
                    if (gone) return;
                    gone = true;
                    hello.go = null;
                    const from = [...card.querySelectorAll('.mi')].map(middle), to = tokens.map(t => middle(t.e));
                    card.className = '';
                    tokens.forEach((t, i) => fly(t.e.outerHTML.replace('mi-out', ''), from[i], to[i], 480, () => { t.e.classList.remove('mi-out'); again(t.e, 'mi-in'); }, { size: to[i].w, end: 1, bow: 20, wait: i * 90 }));
                    later(done, 850);
                };
                later(go, 2600);
                if (jar().length > 2) later(() => { hello.go = go; }, 1500);   // (over gems that lie there already: time to read it, then only until the next one is picked up)
            });
        }
        const toastUp = () => !!toastEl.getAnimations && toastEl.getAnimations().some(a => a.playState === 'running');

        // One is done: a star flies from the gem that did it to the token, which turns green with a tick; and its words
        function tick(m, at) {
            add(done => {
                const t = tokens.find(t => t.m === m);
                if (!t) { done(); return; }
                const pop = () => {
                    look(t);
                    t.e.classList.add('mi-done');
                    again(t.e, 'mi-pop');
                    say(`${TICK}${KINDS[m.k].words(m)}`, 'good', 1700);
                    Sound.play('mission');
                    Haptics.play('mission');
                    later(done, 700);
                };
                if (!at || calm()) { pop(); return; }
                const r = board.getBoundingClientRect(), k = r.width / GAME_WIDTH;
                fly(STAR, { x: r.left + at.x * k, y: r.top + at.y * k }, middle(t.e), 520, pop, { size: 34 });
            });
        }

        // All three are done: they come together and merge, like the gems; what they are worth, with the five steps to a
        // Zap; it flies to the level at the top (that is when it is paid) and the new three come in one after the other.
        const pips = n => Array.from({ length: ZAP_EVERY }, (_, i) => `<i${i < n ? ' class="on"' : ''}>${i === ZAP_EVERY - 1 ? BOLT : ''}</i>`).join('');
        function allDone(won) {
            add(done => {
                tokens.forEach(t => t.e.classList.add('mi-merge'));
                later(() => {
                    tokens.forEach(t => t.e.classList.add('mi-out'));
                    line.classList.remove('mi-on');
                    prize.innerHTML = `<b>+${fmt(won.xp)}</b><span>XP</span><em class="mi-steps">${pips((won.sets - 1) % ZAP_EVERY + 1)}</em>`;
                    again(prize, 'mi-on');
                    Sound.play('missionSet');
                    Haptics.play('missionSet');
                    if (!calm() && holding === null) FX.confetti(44);
                }, calm() ? 100 : 420);
                later(() => {
                    const from = middle(prize), chip = document.getElementById('lvl-chip'), zap = document.getElementById('btn-zap');
                    prize.classList.remove('mi-on');
                    const to = chip.offsetParent ? middle(chip.querySelector('.lvl-star') || chip) : from;
                    [0, 1, 2].forEach(i => fly(STAR, from, to, 560, () => {
                        if (i) return;
                        pay();
                        again(chip, 'bump');
                    }, { size: 28, wait: i * 90, bow: 30 + i * 14 }));
                    if (won.zaps && zap && zap.offsetParent) fly(BOLT, from, middle(zap), 750, () => {}, { size: 40, end: 0.9, bow: 60 });
                }, 1900);
                later(() => {
                    put(true);
                    const next = i => {
                        const t = tokens[i];
                        if (!t) { seen = { what: what(), at: Date.now() }; save(); done(); return; }
                        t.e.classList.remove('mi-out');
                        again(t.e, 'mi-in');
                        say(KINDS[t.m.k].words(t.m), 'new', 1250);
                        later(() => next(i + 1), 1100);
                    };
                    next(0);
                }, 2500);
            });
        }

        function settle() {   // whatever was still to be shown is over: the tokens as the missions are
            timers.forEach(clearTimeout);
            flying.forEach(e => e.remove());
            timers = []; flying = []; jobs = []; busy = false; hello.go = null;
            for (const e of [line, prize]) e.classList.remove('mi-on');
            card.className = '';
            put(!ready);
        }
        // a game begins once it has run for a moment, and after the first game's lesson
        function beat() {
            if (hello.go && holding !== null) hello.go();
            if (ready || ++steps < 40 || lesson() || (window.Meta && Meta.loud)) return;
            if (taught) { taught = false; list.forEach(m => { if (!m.done) fromHere(m); }); }
            ready = true;
            const waiting = jobs;   // (done before the hello: shown after it)
            jobs = [];
            hello();
            jobs.push(...waiting);
        }
        function restart() { ready = false; steps = 0; settle(); }

        // ---- the three in words, on a tap; the game stands still behind it ----
        let panel = null;
        function open() {
            if (!panel) {
                panel = el('div', 'overlay', '<div class="panel"><button class="btn-close" aria-label="Close"></button><h2>Missions</h2><div class="mi-rows"></div><div class="mi-worth"></div></div>');
                panel.id = 'mission-panel';
                document.body.append(panel);
                const close = () => { panel.classList.remove('show'); if (!isGameOver && !(window.Meta && Meta.menuOpen) && !document.querySelector('.overlay.show')) Runner.run(runner, engine); };
                panel.querySelector('.btn-close').onclick = close;
                panel.addEventListener('click', e => { if (e.target === panel) close(); });
            }
            panel.querySelector('.mi-rows').innerHTML = list.map(m => {
                const kind = KINDS[m.k], n = need(m), more = !m.done && kind.more ? kind.more(m) : '';
                return `<div class="mi-row${m.done ? ' mi-done' : ''}"><i class="mi"><i class="mi-face">${face(m)}</i>${TICK}</i><div><b>${kind.words(m)}</b>${more ? `<small>${more}</small>` : ''}<span class="xp-bar"><i style="width: ${Math.round(Math.min(1, m.have / n) * 100)}%"></i></span></div>${n > 1 ? `<em>${short(Math.min(n, m.have))}<br>/ ${short(n)}</em>` : ''}</div>`;
            }).join('');
            panel.querySelector('.mi-worth').innerHTML = `<span>All three:</span> <b>+${fmt(xpOf(step))} XP</b><em class="mi-steps">${pips(sets % ZAP_EVERY)}</em>`;
            panel.classList.add('show');
            Runner.stop(runner);
        }
        box.addEventListener('click', () => { if (isGameOver || !ready) return; Sound.play('tap'); open(); });

        put(true);
        return { tick, allDone, rings, settle, beat, restart, open, get ready() { return ready; }, get busy() { return busy || jobs.length > 0; } };
    })();
    pay();   // (a reward that was not paid when the page was left)

    // ---------- for the other parts ----------
    // list(): the three, [{ text, icon (a picture's address), have, need, done, part (0 to 1) }]; have is the best of this
    // game for a mission that starts again with every game, was what it was when this game began. next(): the open one that is nearest to done, or null.
    const tell = m => {
        const next = isGameOver && m.k === 'score' && m.from > 0 && !m.done;   // (from its start in the next game)
        return { text: KINDS[m.k].words(m), icon: icon(m), have: next ? 0 : m.have, was: next ? 0 : m.was | 0, need: need(m), done: m.done, part: m.done ? 1 : next ? 0 : Math.max(part(m), m.have / need(m)) };
    };
    return {
        list: () => list.map(tell),
        next: () => list.filter(m => !m.done).map(tell).sort((a, b) => b.part - a.part)[0] || null,
        get set() { return sets + 1; },
        open: () => Show.open(),
        _: { get list() { return list; }, set list(v) { list = v; }, get step() { return step; }, set step(v) { step = v; }, get sets() { return sets; }, set sets(v) { sets = v; }, get game() { return G; },
            KINDS, TOP, REACH, HERE, threeFor, pick, check, pay, xpOf, Show, get due() { return due; }, set saw(v) { sawSaved = v; } }   // (for tests)
    };
})();
