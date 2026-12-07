// The Spiral Atoms: the round jar and its seats, who circles whom, exact orbits, the laws, falling in, merging, the
// combo, the levels found, the small start, Undo and the saved game.
//   node tools/tests/atoms_test.js          (the game served at BASE, default http://localhost:8765; OUT=<folder> for pictures)
const { chromium, BASE, open, play, helpers, checker } = require('./lib.js');
const ok = checker();
const OUT = process.env.OUT || '';

(async () => {
    const browser = await chromium.launch();
    let p = await open(browser, 'atoms', { sound: true });
    const s = await p.evaluate(() => {
        Runner.stop(runner); clearJar();
        const out = {};
        let merges = 0, found = [];
        onGame('merge', () => merges++); onGame('discover', t => found.push(t));
        const limit = SWIRL.ring - SWIRL.edge;
        // the least room between two items, how far out the furthest reaches (x the wall) and the fastest, over n steps
        const watch = n => { let gap = Infinity, far0 = 0, fast = 0, bad = 0; for (let i = 0; i < n; i++) { run(1); const g = gems();
            for (let a = 0; a < g.length; a++) { far0 = Math.max(far0, (mid(g[a]) + g[a].currentRadius) / limit); fast = Math.max(fast, g[a].speed); if (!isFinite(g[a].position.x)) bad++;
                for (let c = a + 1; c < g.length; c++) gap = Math.min(gap, far(g[a], g[c]) - g[a].currentRadius - g[c].currentRadius); } } return { gap: +gap.toFixed(1), out: +far0.toFixed(3), fast: +fast.toFixed(1), bad }; };
        // how far round `about` item g goes in n steps, how steadily, and the least and most it is from it
        const round = (g, about, n) => { const c = () => about ? about.position : { x: SWIRL.x, y: SWIRL.y }; let sum = 0, abs = 0, lo = Infinity, hi = 0, prev = Math.atan2(g.position.y - c().y, g.position.x - c().x);
            for (let i = 0; i < n; i++) { run(1); const a = Math.atan2(g.position.y - c().y, g.position.x - c().x); let d = a - prev; d = Math.atan2(Math.sin(d), Math.cos(d)); sum += d; abs += Math.abs(d); prev = a;
                const r = Math.hypot(g.position.x - c().x, g.position.y - c().y); lo = Math.min(lo, r); hi = Math.max(hi, r); } return { steady: Math.abs(sum) / (abs || 1), lo, hi }; };
        const chip = () => document.getElementById('seat-chip'), clock = () => document.getElementById('seat-clock');
        const strip = () => [...document.getElementById('atom-strip').children].map(e => e.className).join('|');
        // an item let go at (x, just over the mouth): it falls in by the game's own rule
        const drop = (x, t) => spawnItem(x, spawnY(t), t, false);
        const settle = (n = 400) => { run(n); };

        // ---- the jar ----
        const css = getComputedStyle(board), ring = getComputedStyle(board, '::before');
        out.jar = { on: !!SWIRL, g: engine.gravity.scale, small: TIERS[0], big: TIERS[TIERS.length - 1], grows: TIERS.every((r, i) => !i || r > TIERS[i - 1]),
            fits: TIERS.every((r, i) => i < 1 || i === TIERS.length - 1 || r + SWIRL.gap + 2 * TIERS[i - 1] <= limit), cls: board.classList.contains('swirl'),
            line: getComputedStyle(document.querySelector('.danger-line')).display, round: ring.borderRadius, box: css.boxShadow, bg: css.backgroundImage,
            wide: Math.round(parseFloat(ring.width) / board.clientWidth * 450), held: spawnY(0), left: +clampX(0, 0).toFixed(1), right: +clampX(999, 0).toFixed(1), mask: put(100, 300, 0).collisionFilter.mask,
            hud: [!!chip(), !!clock(), document.getElementById('atom-strip').children.length, !!document.getElementById('atom-new')].join() };
        clearJar();
        out.start = { merges: swirlMerges, top: swirlTop, kinds: swirlDrops(), hand: [currentTier, nextTier].join(), draws: Array.from({ length: 30 }, randomDropTier).every(t => t === 0), seats: SWIRL.seats };
        out.stages = [0, 6, 11, 12, 13, 23, 24, 25].map(m => patternOf(m).map(v => +(+v).toFixed(2)).join('/'));

        // ---- who circles whom, and exactly ----
        swirlMerges = SWIRL.chaos; swirlTop = 5;   // (the first law: plain circles, a moon twice round for its planet's once; all five kinds are dropped)
        const sun = at(-90, 60, 5), planet = at(120, 0, 3), moon = at(172, 0, 0), other = at(-100, 40, 1); run(500);
        out.tree = { sunAt: +mid(sun).toFixed(2), lone: sun.orbit.lone, planet: planet.orbit.round === sun, moon: moon.orbit.round === planet, deep: [sun, planet, moon, other].map(g => g.orbit.deep).join(''), other: other.orbit.round === sun,
            bigger: gems().every(g => !g.orbit.round || g.orbit.round.tier > g.tier) };
        const a0 = [moon.orbit.at, planet.orbit.at], m1 = round(moon, planet, 300);
        out.times = +((moon.orbit.at - a0[0]) / (planet.orbit.at - a0[1])).toFixed(3);
        const p1 = round(planet, null, 300);
        out.exact = { moon: +(m1.hi - m1.lo).toFixed(3), moonNear: +Math.abs(m1.lo - moon.orbit.near).toFixed(3), planet: +(p1.hi - p1.lo).toFixed(3), planetNear: +Math.abs(p1.lo - planet.orbit.near).toFixed(3), steady: [m1.steady, p1.steady].map(v => +v.toFixed(3)) };
        out.calm = watch(300); out.spin = +sun.angularVelocity.toFixed(3);
        let lo = 9, hi = 0, off = 0;
        for (let i = 0; i < 200; i++) { run(1); const k = sun.render.sprite.xScale / spriteScale(sun.currentRadius); lo = Math.min(lo, k); hi = Math.max(hi, k); off = Math.max(off, Math.abs(planet.render.sprite.xScale / spriteScale(planet.currentRadius) - 1)); }
        out.breath = [+lo.toFixed(3), +hi.toFixed(3), off < 0.001];

        // ---- every merge another law; in every law all of it stays in the jar and nothing touches ----
        const sig = m => { const [, law, turned] = patternOf(m), L = LAWS[law]; return [L.way(0), L.way(1), L.times(2, 0), L.times(2, 1), L.shape ? L.shape(0.3, 100).toFixed(3) : 1, L.quick ? L.quick(1) : 1, turned].join(); };
        let same = 0; for (let m = SWIRL.chaos; m < SWIRL.chaos + 2 * LAWS.length; m++) if (sig(m) === sig(m + 1)) same++;
        out.sameNext = same; out.laws = LAWS.length; out.bulges = LAWS.map(L => +L.bulge.toFixed(2)).join(' ');
        let worst = { gap: Infinity, out: 0, fast: 0, bad: 0 }, deepest = 0;
        for (let k = 0; k < 2 * LAWS.length; k++) {
            clearJar(); swirlMerges = SWIRL.chaos + k; swirlTop = 6;
            at(0, 0, 6); at(115, 0, 4); at(-115, 10, 3); at(0, 125, 2); at(165, 20, 1); at(-160, 30, 0);
            run(400); const w = watch(300);
            worst = { gap: Math.min(worst.gap, w.gap), out: Math.max(worst.out, w.out), fast: Math.max(worst.fast, w.fast), bad: worst.bad + w.bad };
            deepest = Math.max(deepest, ...gems().map(g => g.orbit.deep));
        }
        out.worst = worst; out.deepest = deepest; out.overInLaws = isGameOver;
        clearJar(); swirlMerges = SWIRL.chaos + 4; swirlTop = 5; const s5 = at(0, 0, 5), t1 = at(90, 0, 1); run(400);
        const tre = round(t1, s5, 700); out.trefoil = { lo: +tre.lo.toFixed(1), hi: +tre.hi.toFixed(1), near: +t1.orbit.near.toFixed(1), loose: swirlLoose };

        // ---- the wild start: the items stray from their places, with room for it ----
        clearJar(); swirlMerges = 0; swirlTop = 0; merges = 0; const w1 = at(0, 0, 1), w2 = at(70, 0, 0), w3 = at(-70, 10, 0); run(300);
        const wr = round(w2, w1, 500), wAll = watch(400);
        out.wild = { stray: +swirlStray.toFixed(1), swing: +(wr.hi - wr.lo).toFixed(1), gap: wAll.gap, out: wAll.out, left: gems().filter(g => g.tier === 0).length, merges };

        // ---- nothing is drawn into anything: alike items of a kind that is dropped keep step; the others close up ----
        clearJar(); swirlMerges = SWIRL.chaos; swirlTop = 3; merges = 0; combo = 0; at(0, 0, 3); const q1 = at(-120, 0, 0), q2 = at(120, 0, 0); at(0, -85, 2); at(0, 85, 2);
        out.given = swirlDrops(); run(60); out.sameOrbit = q1.orbit.round === q2.orbit.round && q1.orbit.ring === q2.orbit.ring; const sep0 = far(q1, q2);
        let n = 0; while (n < 2500 && (merges < 2 || gems().some(g => g.isGrowing))) { run(1); n++; }
        out.rings = { quarks: gems().filter(g => g.tier === 0).length, bigMerged: !gems().some(g => g.tier === 2), merges, top: Math.max(...gems().map(g => g.tier)), count: swirlMerges, after: n, combo };
        run(900); out.apart = { quarks: gems().filter(g => g.tier === 0).length, sep: [Math.round(sep0), Math.round(far(q1, q2))], merges };

        // ---- falling in ----
        clearJar(); swirlMerges = SWIRL.chaos; swirlTop = 5; const s4 = at(0, 0, 4); run(30); currentTier = 0; nextTier = 0; dropX = SWIRL.x; updateUI(); window.snd.length = 0; dropFruit();
        let d = gems().find(g => g.tier === 0); run(3); out.fall = { x: d.position.x, vx: +d.velocity.x.toFixed(2), vy: +d.velocity.y.toFixed(2), dropping: d.isDropping };
        n = 0; while (n < 200 && d.isDropping) { run(1); n++; }
        out.fall.landedOn = +(far(d, s4) - d.currentRadius - s4.currentRadius).toFixed(1); out.fall.x2 = d.position.x; out.fall.thud = window.snd.includes('land');
        run(300); out.fall.circles = d.orbit.round === s4; out.fall.exact = +Math.abs(far(d, s4) - d.orbit.near).toFixed(2);
        clearJar(); const s4b = at(0, 0, 4); run(30); currentTier = 0; nextTier = 0; dropX = clampX(0, 0); updateUI(); dropFruit(); d = gems().find(g => g.tier === 0); n = 0; while (n < 200 && d.isDropping) { run(1); n++; }
        out.miss = { below: d.position.y - d.currentRadius > s4b.position.y + s4b.currentRadius - 12, inside: mid(d) + d.currentRadius < SWIRL.ring }; run(300); out.miss.circles = d.orbit.round === s4b;
        clearJar(); run(2); currentTier = 0; nextTier = 0; dropX = 300; updateUI(); dropFruit(); d = gems()[0]; n = 0; while (n < 200 && d.isDropping) { run(1); n++; }
        out.empty = { steps: n }; run(300); out.empty.mid = +mid(d).toFixed(1); out.empty.lone = d.orbit.lone;
        // onto its like: the two merge
        merges = 0; combo = 0; currentTier = 0; nextTier = 0; dropX = SWIRL.x; updateUI(); dropFruit(); run(80); out.hit = { n: gems().length, tier: gems()[0].tier, merges, combo };

        // ---- room: a moon when there is room round its planet; rings round the middle when there is not ----
        clearJar(); swirlMerges = SWIRL.chaos; swirlTop = 9; let big = at(0, 0, 5), pl = at(110, 0, 3), sm = at(156, 0, 0); run(5); out.roomy = { moon: sm.orbit.round === pl, deep: sm.orbit.deep };
        clearJar(); big = at(0, 0, 11); pl = at(150, 0, 3); sm = at(194, 0, 0); run(5); out.tight = { ring: sm.orbit.round === big, deep: sm.orbit.deep, same: sm.orbit.ring === pl.orbit.ring };

        // ---- THE SEATS ----
        const mg = mergeGems; mergeGems = () => {};   // (hand-placed likes would merge: here the count is what is looked at)
        const many = [8, 4, 3, 2, 1, 0, 4, 3, 2, 1, 0, 4, 3, 2, 1, 0];   // a level-9 item and 15 small ones
        const fill = k => { clearJar(); swirlMerges = SWIRL.chaos; swirlTop = 8; at(0, 0, many[0]); for (let i = 1; i < k; i++) at(150 * Math.cos(i * 2.4), 150 * Math.sin(i * 2.4), many[i]); run(3); };
        out.chips = [3, 9, 10, 11, 12, 13].map(k => { fill(k); return [swirlCount, chip().textContent, chip().className || '-', board.classList.contains('full') ? 'full' : '-', swirlClock()].join(' '); });
        // the orbits swell with the seats taken, to the wall when all are
        out.swell = [2, 6, 12].map(k => { fill(k); run(500); return +Math.max(...gems().map(g => (mid(g) + g.currentRadius) / limit)).toFixed(3); });
        // too many: the countdown, then the jar is full
        window.snd.length = 0; fill(13); const seen = [];
        for (let i = 0; i < SWIRL.grace + 5 && !isGameOver; i++) { run(1); const c = clock().classList.contains('show') ? clock().textContent : ''; if (c !== seen[seen.length - 1]) seen.push(c); }
        out.over = { clock: seen.filter(Boolean).join(''), over: isGameOver, beeps: window.snd.filter(x => x === 'count').length, timer: dangerTimer, title: document.getElementById('go-title').textContent,
            revive: document.getElementById('revive-text').textContent };
        // ...unless the number comes back down in time
        fill(13); run(100); window.snd.length = 0; Composite.remove(engine.world, gems().find(g => g.tier === 0)); run(3);
        out.saved = { count: swirlCount, clock: clock().classList.contains('show'), full: board.classList.contains('full'), said: window.snd.includes('saved') }; run(400); out.saved.over = isGameOver;
        // a full jar and one more seat taken: the words and sounds
        fill(10); window.snd.length = 0; at(0, 180, 4); run(2); at(60, 180, 3); run(2); out.words = { count: swirlCount, snd: window.snd.filter(x => ['seat', 'lastSeat'].includes(x)).join(' ') };
        // never an item outside the wall, however many: the orbits are drawn closer
        clearJar(); swirlMerges = SWIRL.chaos; swirlTop = 11; [11, 10, 9, 8, 7, 6, 5, 4, 4, 3, 3, 2, 2, 1, 1, 0].forEach((t, i) => at(i ? 140 * Math.cos(i * 2.4) : 0, i ? 140 * Math.sin(i * 2.4) : 0, t)); run(500);
        out.crowd = { n: gems().length, squeeze: +swirlSqueeze.toFixed(2), out: +Math.max(...gems().map(g => (mid(g) + g.currentRadius) / limit)).toFixed(3), finite: gems().every(g => isFinite(g.position.x)) };
        mergeGems = mg;
        // a merge the player's own drop makes while there are too many starts the countdown again
        clearJar(); swirlMerges = SWIRL.chaos; swirlTop = 8; merges = 0; at(0, 0, 8); [7, 6, 5, 4, 3, 2, 1, 0, 4, 3, 2, 1].forEach((t, i) => at(150 * Math.cos(i * 0.5236), 150 * Math.sin(i * 0.5236), t)); run(3);
        out.again = { count: swirlCount }; run(150); out.again.timer = dangerTimer;
        const target = gems().find(g => g.tier === 0), dd = spawnItem(target.position.x, target.position.y - 4, 0, false); run(2);
        out.again.merged = merges; out.again.timerAfter = dangerTimer; out.again.countAfter = swirlCount; run(100); out.again.alive = !isGameOver; run(120); out.again.overLater = isGameOver;
        // ...even on its very last step: the seats are counted after all that a step does (a Zap, a merge)
        mergeGems = () => {}; fill(13); for (let i = 0; i < 400 && dangerTimer < SWIRL.grace && !isGameOver; i++) run(1);
        out.last = { timer: dangerTimer, clock: clock().textContent }; Composite.remove(engine.world, gems().find(g => g.tier === 0)); run(1);
        out.last.over = isGameOver; out.last.count = swirlCount; out.last.after = dangerTimer;
        // Undo takes the countdown back with the drop: it goes on from where it was then
        fill(13); run(100); const t0 = dangerTimer; lastDrop = snapshot(); run(40); undoLastDrop(); run(1);
        out.undoClock = { then: t0, now: dangerTimer, count: swirlCount, clock: clock().textContent }; mergeGems = mg;
        // Keep Going: the smallest ones go, until 5 seats are free, however full the jar was
        out.revive = [13, 16].map(k => {
            fill(k); mergeGems = () => {}; run(SWIRL.grace + 5); const before = gems().map(g => g.tier).sort((a, b) => a - b), over = isGameOver;
            window.snd.length = 0; revive(); run(3);
            const r = { over, before: before.length, after: gems().length, kept: gems().map(g => g.tier).sort((a, b) => a - b).join('') === before.slice(before.length - (SWIRL.seats - SWIRL.free)).join(''),
                count: swirlCount, clock: clock().classList.contains('show'), quiet: !window.snd.some(x => ['seat', 'lastSeat', 'saved'].includes(x)) };
            run(400); r.alive = !isGameOver; revives = 0; return r; });
        mergeGems = mg;

        // ---- the points: a merge outside any combo counts x1, like any first merge ----
        clearJar(); combo = 0; let sc = score; mergeGems(at(-40, 0, 2), at(40, 0, 2)); out.points = [score - sc];
        combo = 2; sc = score; swirlDirect = true; mergeGems(at(-40, 100, 2), at(40, 100, 2)); swirlDirect = false; out.points.push(score - sc, combo);

        // ---- the combo counts the player's own drops ----
        clearJar(); swirlMerges = SWIRL.chaos; swirlTop = 8; merges = 0; combo = 0; const c8 = at(0, 0, 8), like0 = at(-130, 0, 0); at(130, 0, 1); run(200);
        drop(like0.position.x, 0); n = 0; while (n < 200 && merges < 1) { run(1); n++; } out.combo = { hit: combo };
        run(60); const made1 = gems().filter(g => g.tier === 1);   // (the pion it made, and the one that was there: alike, apart, they keep step)
        at(0, -150, 6); at(0, 150, 6); n = 0; const m0 = merges; while (n < 1500 && merges === m0) { run(1); n++; } out.combo.auto = combo; out.combo.autoMerged = merges > m0;
        drop(SWIRL.x, 1); n = 0; while (n < 200 && gems().some(g => g.isDropping)) { run(1); n++; } run(2); out.combo.miss = combo;   // (onto the one in the middle: its like was there, and it missed it)
        combo = 3; drop(SWIRL.x, 3); n = 0; while (n < 200 && gems().some(g => g.isDropping)) { run(1); n++; } run(2); out.combo.noLike = combo;   // (no like in the jar: nothing to miss)
        // right by its like on the orbit: they come together, take one seat between them, and it counts
        clearJar(); swirlMerges = SWIRL.chaos; swirlTop = 5; merges = 0; combo = 0; const s4c = at(0, 0, 4), k1 = at(60, 0, 0); run(200);
        const a1 = k1.orbit.at + (2 * TIERS[0] + 15) / k1.orbit.near, k2 = put(s4c.position.x + k1.orbit.near * Math.cos(a1), s4c.position.y + k1.orbit.near * Math.sin(a1), 0);
        k2.fell = swirlStep + 1; k2.hadLike = true; run(1);
        out.near = { meet: k2.orbit.meet === k1, meeting: k2.meeting === true, seats: swirlCount, gap: Math.round(far(k1, k2) - 2 * TIERS[0]) };
        n = 0; while (n < 600 && merges === 0) { run(1); n++; } out.near.merged = merges === 1; out.near.combo = combo; out.near.after = n;
        // a pair that cannot close up (here: they are held apart) shares a seat for SWIRL.meet steps at the most, then the new one has its own
        const pairUp = (sunTier, gap, close) => { clearJar(); swirlMerges = SWIRL.chaos; swirlTop = 5; merges = 0; combo = 0; SWIRL.close = close;
            const sun = at(0, 0, sunTier), one = at(60, 0, 0); run(200);
            const a = one.orbit.at + (2 * TIERS[0] + gap) / one.orbit.near, two = put(sun.position.x + one.orbit.near * Math.cos(a), sun.position.y + one.orbit.near * Math.sin(a), 0);
            two.fell = swirlStep + 1; two.hadLike = true; run(1); return [sun, one, two]; };
        const close0 = SWIRL.close, [, , j2] = pairUp(4, 15, 0);
        out.stuck = { meeting: j2.meeting === true, seats: swirlCount }; run(SWIRL.meet - 5); out.stuck.still = swirlCount; run(10);
        out.stuck.after = swirlCount; out.stuck.meetingAfter = !!j2.meeting; out.stuck.merges = merges;
        // a new one right by its like with another item between them: the other makes way, and the two come together
        // (a quark already circling the middle item is moved to just beside the proton, and a second proton lands just past it)
        SWIRL.close = close0; clearJar(); swirlMerges = SWIRL.chaos; swirlTop = 5; merges = 0; combo = 0;
        const sun6 = at(0, 0, 5), pro1 = at(90, 0, 2), between = at(-90, 0, 0); run(300);
        const along = d => { const a = pro1.orbit.at + d / pro1.orbit.near; return [sun6.position.x + pro1.orbit.near * Math.cos(a), sun6.position.y + pro1.orbit.near * Math.sin(a), a]; };
        const [bx, by, ba] = along(30); Body.setPosition(between, { x: bx, y: by }); between.orbit.at = ba;
        const [prx, pry] = along(46), pro2 = put(prx, pry, 2); pro2.fell = swirlStep + 1; pro2.hadLike = true; run(1);
        out.between = { ring: between.orbit.round === sun6 && pro2.orbit.round === sun6, meet: pro2.orbit.meet === pro1, meeting: pro2.meeting === true, made: norm(pro2.orbit.at - pro1.orbit.at) < norm(between.orbit.at - pro1.orbit.at) };
        n = 0; while (n < 600 && merges === 0) { run(1); n++; } out.between.merged = merges === 1; out.between.combo = combo; out.between.after = n; out.between.other = gems().includes(between);
        // Undo keeps a pair that is coming together as it was: the same seats taken, no sound for it, and they still meet, for the combo
        pairUp(4, 15, 0); const seats0 = swirlCount; lastDrop = snapshot(); drop(SWIRL.x, 3); n = 0; while (n < 200 && gems().some(g => g.isDropping)) { run(1); n++; } run(2);
        const seats1 = swirlCount; window.snd.length = 0; undoLastDrop(); run(3);
        out.undoPair = { seats0, seats1, after: swirlCount, meeting: gems().filter(g => g.meeting).length, quiet: !window.snd.some(x => ['seat', 'lastSeat', 'saved'].includes(x)) };
        SWIRL.close = close0; n = 0; while (n < 600 && merges === 0) { run(1); n++; } out.undoPair.merged = merges === 1; out.undoPair.combo = combo;

        // ---- a level made for the first time ever ----
        const card = document.getElementById('atom-new');
        out.found0 = { found: swirlFound, events: found.join(), key: FOUND_KEY, stored: localStorage.getItem(FOUND_KEY), card: card.textContent, shown: card.classList.contains('show') };
        clearJar(); swirlMerges = 0; swirlTop = 0; swirlFound = 0; found = []; localStorage.removeItem(FOUND_KEY); card.classList.remove('show'); window.snd.length = 0;
        at(0, 0, 0); run(5); drop(SWIRL.x, 0); run(80);
        out.found1 = { found: swirlFound, events: found.join(), stored: localStorage.getItem(FOUND_KEY), card: card.textContent, shown: card.classList.contains('show'), said: window.snd.includes('found'), strip: strip().split('|').slice(0, 4).join('|') };
        card.classList.remove('show'); found = []; at(100, 0, 0); run(30); const l0 = gems().find(g => g.tier === 0); drop(l0.position.x, 0); n = 0; const m1b = merges; while (n < 300 && merges === m1b) { run(1); n++; } run(5);
        out.found2 = { events: found.join(), shown: card.classList.contains('show'), found: swirlFound };
        gameOver('full'); out.goLine = document.getElementById('go-atoms').textContent; clearJar();
        out.goLines = [[3, 3, 0], [2, 6, 0], [5, 11, 0]].map(([top, best, news]) => { swirlTop = top; swirlFound = best; swirlNews = news; swirlSummary(); return document.getElementById('go-atoms').textContent; });
        swirlNews = 0;

        // ---- what is dropped grows with what has been made ----
        out.kinds = [0, 2, 3, 4, 5, 9].map(top => { swirlTop = top; return swirlDrops(); }).join('');
        clearJar(); swirlMerges = 0; swirlTop = 0; document.getElementById('toast').textContent = ''; at(-30, 0, 2); at(30, 0, 2); run(300);
        out.toast1 = [swirlTop, swirlDrops(), document.getElementById('toast').textContent].join('|');
        at(-120, -40, 4); at(120, 40, 4); n = 0; while (n < 900 && swirlTop < 5) { run(1); n++; }
        out.toast2 = [swirlTop, swirlDrops(), document.getElementById('toast').textContent].join('|');

        // ---- Undo takes the law back with the drop; the game is saved with it ----
        clearJar(); swirlMerges = 20; swirlTop = 3; at(0, 0, 3); run(5); lastDrop = null; currentTier = 0; nextTier = 0; dropX = clampX(0, 0); updateUI(); dropFruit(); run(3);
        at(-100, -60, 1); at(-100 + 2 * TIERS[1] - 2, -60, 1); run(20); out.undoBefore = swirlMerges; undoLastDrop(); run(2); out.undoAfter = swirlMerges;
        clearJar(); swirlMerges = 23; swirlTop = 5; swirlFound = 6; swirlNews = 2; localStorage.setItem(FOUND_KEY, 6); at(0, 0, 5); at(120, 0, 1); run(3); saving = true; saveGame();
        out.savedGame = JSON.parse(localStorage.getItem(SAVE_KEY)).swirl.join(); out.key = SAVE_KEY;
        return out;
    });
    const j = s.jar;
    ok('the jar is round: a ring as wide as the board in place of the box and the line, no gravity, and nothing pushes anything', j.on && j.g === 0 && j.cls && j.line === 'none' && j.round === '50%' && j.box === 'none' && j.bg === 'none' && j.wide === 444 && j.mask === 0, JSON.stringify(j));
    ok('its items go from 16 px to 86 px, each bigger than the one before, and two of a level fit beside the next level in the middle; the one in hand waits just over the mouth', j.small === 16 && j.big === 86 && j.fits && j.grows && j.held === 172 && j.left === 84 && j.right === 366, `sizes ${j.small}..${j.big}; held at y ${j.held}; x from ${j.left} to ${j.right}`);
    ok('on the board: the counter of the seats, the countdown, the strip of all 12 levels and the card for a new one', j.hud === 'true,true,12,true', j.hud);
    ok('a new game is wild, gives only level 1, and the jar holds 12', s.start.merges === 0 && s.start.kinds === 1 && s.start.hand === '0,0' && s.start.draws && s.start.seats === 12, JSON.stringify(s.start));
    ok('12 merges wild (less with each), then the 12 laws, then the same the other way round', s.stages.join(' ') === '0.25/0/1 0.63/0/1 0.94/0/1 1/0/1 1/1/1 1/11/1 1/0/-1 1/1/-1', s.stages.join(' '));
    ok('the biggest holds the middle; every other item circles a bigger one, a moon its planet', s.tree.sunAt < 0.5 && s.tree.lone && s.tree.planet && s.tree.moon && s.tree.other && s.tree.deep === '0121' && s.tree.bigger, JSON.stringify(s.tree));
    ok('each keeps exactly to its orbit and goes round steadily', s.exact.moon < 0.05 && s.exact.moonNear < 0.05 && s.exact.planet < 0.05 && s.exact.planetNear < 0.05 && s.exact.steady.every(v => v > 0.999), JSON.stringify(s.exact));
    ok('a moon goes twice round while its planet goes round once (the first law): a loop upon a loop', Math.abs(s.times - 2) < 0.01, `x ${s.times}`);
    ok('nothing touches, all of it is inside the wall; the one in the middle turns on the spot and breathes', s.calm.gap >= 5.5 && s.calm.out <= 1.001 && s.calm.bad === 0 && s.spin > 0 && s.breath[0] < 0.985 && s.breath[1] > 1.015 && s.breath[2], JSON.stringify([s.calm, s.spin, s.breath]));
    ok('every merge brings another law', s.laws === 12 && s.sameNext === 0, `${s.sameNext} of 24 the same as the one before; bulges ${s.bulges}`);
    ok('in every law, both ways round: all of it stays in the jar, nothing touches, nothing flies', s.worst.gap >= 5.5 && s.worst.out <= 1.001 && s.worst.fast < 8 && s.worst.bad === 0 && !s.overInLaws && s.deepest >= 2, JSON.stringify(s.worst) + ` moons: ${s.deepest}`);
    ok('a law with a shape bends the orbits where there is room (a trefoil: nearer and further in turn)', s.trefoil.loose > 0.9 && s.trefoil.hi - s.trefoil.lo > 12 && s.trefoil.lo >= s.trefoil.near - 0.5, JSON.stringify(s.trefoil));
    ok('the wild start: the items stray from their places, with room for it (they do not touch, nothing merges by itself)', s.wild.stray > 25 && s.wild.swing > 12 && s.wild.gap > 0 && s.wild.out <= 1.001 && s.wild.left === 2 && s.wild.merges === 0, JSON.stringify(s.wild));
    ok('alike items of a kind that is not dropped close up on their orbit and merge; two of the biggest kind meet in the middle; the combo stays as it is', s.given === 2 && s.rings.bigMerged && s.rings.merges === 2 && s.rings.top === 4 && s.rings.count === 14 && s.rings.combo === 0, JSON.stringify(s.rings));
    ok('nothing is drawn into anything: alike items of a kind that is dropped share an orbit, keep step and never meet', s.sameOrbit && s.rings.quarks === 2 && s.apart.quarks === 2 && s.apart.merges === 2 && s.apart.sep[1] > 60, JSON.stringify(s.apart));
    ok('an item let go falls straight in until it touches an item, stays there and circles it', s.fall.dropping && s.fall.vx === 0 && s.fall.vy === 10 && Math.abs(s.fall.x - s.fall.x2) < 5 && s.fall.landedOn <= 0 && s.fall.landedOn > -11 && s.fall.thud && s.fall.circles && s.fall.exact < 0.05, JSON.stringify(s.fall));
    ok('one that touches nothing stops when it has passed them all, and circles the nearest bigger one; in an empty jar it comes to the middle', s.miss.below && s.miss.inside && s.miss.circles && s.empty.mid < 0.5 && s.empty.lone && s.empty.steps < 40, JSON.stringify([s.miss, s.empty]));
    ok('let go onto its like: the two merge, and the combo counts it', s.hit.n === 1 && s.hit.tier === 1 && s.hit.merges === 1 && s.hit.combo === 1, JSON.stringify(s.hit));
    ok('room round a planet: a small one beside it is its moon; none (a big one in the middle): it circles the middle on the planet\'s orbit', s.roomy.moon && s.roomy.deep === 2 && s.tight.ring && s.tight.deep === 1 && s.tight.same, JSON.stringify([s.roomy, s.tight]));
    ok('THE SEATS: the counter says how many are in the jar of the 12 it holds: plain, amber with two or fewer free, red with none, and with more a countdown',
        s.chips.join('|') === '3 3/12 - - 0|9 9/12 - - 0|10 10/12 warn - 0|11 11/12 warn - 0|12 12/12 last - 0|13 13/12 over full 3', s.chips.join(' | '));
    ok('the orbits swell with the seats taken, and reach the wall when all are', s.swell[0] < s.swell[1] && s.swell[1] < s.swell[2] && s.swell[2] > 0.97 && s.swell[2] <= 1.001, s.swell.join(' < '));
    ok('more than it holds: 3, 2, 1, each with a beat, and the jar is full', s.over.clock === '321' && s.over.over && s.over.beeps === 3 && s.over.title.includes('full') && s.over.revive.includes('make room for 5 more'), JSON.stringify(s.over));
    ok('back down in time: the countdown stops and the game goes on', s.saved.count === 12 && !s.saved.clock && !s.saved.full && s.saved.said && !s.saved.over, JSON.stringify(s.saved));
    ok('a seat taken ticks, and the last one says so', s.words.count === 12 && s.words.snd === 'seat seat lastSeat', JSON.stringify(s.words));
    ok('never an item outside the wall, however many: the orbits are drawn closer', s.crowd.n === 16 && s.crowd.squeeze < 1 && s.crowd.out <= 1.001 && s.crowd.finite, JSON.stringify(s.crowd));
    ok('a merge the player\'s own drop makes while there are too many starts the countdown again', s.again.count === 13 && s.again.timer > 140 && s.again.merged === 1 && s.again.timerAfter < 5 && s.again.countAfter === 13 && s.again.alive && s.again.overLater, JSON.stringify(s.again));
    ok('...even on the last step of the countdown: a seat freed then (a Zap) still saves the game', s.last.timer === 180 && s.last.clock === '1' && !s.last.over && s.last.count === 12 && s.last.after === 0, JSON.stringify(s.last));
    ok('Undo takes the countdown back with the drop: it goes on from where it was, not from 3', s.undoClock.then > 100 && s.undoClock.now === s.undoClock.then + 1 && s.undoClock.count === 13 && s.undoClock.clock === '2', JSON.stringify(s.undoClock));
    ok('Keep Going takes the smallest out until 5 seats are free, however full the jar was, quietly, and the game goes on', s.revive.every((r, i) => r.over && r.before === [13, 16][i] && r.after === 7 && r.kept && r.count === 7 && !r.clock && r.quiet && r.alive), JSON.stringify(s.revive));
    ok('the combo counts the player\'s own drops: a hit adds one, merges that follow by themselves leave it, a miss ends it, a drop with no like in the jar leaves it', s.combo.hit === 1 && s.combo.autoMerged && s.combo.auto === 1 && s.combo.miss === 0 && s.combo.noLike === 3, JSON.stringify(s.combo));
    ok('one that takes its place right by its like on the orbit comes together with it: one seat between them, and it counts for the combo', s.near.meet && s.near.meeting && s.near.seats === 2 && s.near.gap > 5 && s.near.merged && s.near.combo === 1, JSON.stringify(s.near));
    ok('...for a while at the most: two that cannot close up share a seat no longer than that, then the new one takes its own', s.stuck.meeting && s.stuck.seats === 2 && s.stuck.still === 2 && s.stuck.after === 3 && !s.stuck.meetingAfter && s.stuck.merges === 0, JSON.stringify(s.stuck));
    ok('...and with another item between the two, that one makes way, and the two come together for the combo', s.between.ring && s.between.meet && s.between.meeting && s.between.made && s.between.merged && s.between.combo === 1 && s.between.after < 200 && s.between.other, JSON.stringify(s.between));
    ok('Undo keeps a pair that is coming together: the seats as they were, no sound for it, and they still meet for the combo', s.undoPair.seats0 === 2 && s.undoPair.seats1 === 3 && s.undoPair.after === 2 && s.undoPair.meeting === 1 && s.undoPair.quiet && s.undoPair.merged && s.undoPair.combo === 1, JSON.stringify(s.undoPair));
    ok('a merge outside any combo scores x1, like a first merge; a hit in a combo of 2 makes 3 and scores x1.4', s.points.join() === '60,84,3', s.points.join());
    ok('a level made for the first time ever: its card, with its name and a line about it, a fanfare, and it is kept', s.found1.found === 1 && s.found1.events === '1' && s.found1.stored === '1' && s.found1.card.includes('NEW! Pion') && s.found1.card.includes('antiquark') && s.found1.shown && s.found1.said, JSON.stringify(s.found1));
    ok('the strip: made in this game, the highest marked, the next one ringed, the rest unknown', s.found1.strip === 'made|made top|unknown next|unknown', s.found1.strip);
    ok('made again: no card', s.found2.events === '' && !s.found2.shown && s.found2.found === 1, JSON.stringify(s.found2));
    ok('the game over card says what the game came to, and that something new was found', s.goLine.includes('You made Pion') && s.goLine.includes('New! 2 of 12 found'), s.goLine);
    ok('...or that the best was matched, or how far the best is', s.goLines[0].includes('Your best again') && s.goLines[1].includes('7 of 12 found') && s.goLines[1].includes('your best: Glucose') && s.goLines[2].includes('All 12 found'), s.goLines.join(' | '));
    ok('only level 1 until a level 4 is made, then 1 and 2 until a level 6, then all five; a word says so each time', s.kinds === '112255' && s.toast1.startsWith('3|2|Bigger ones') && s.toast2.startsWith('5|5|Now any'), s.kinds + ' ' + s.toast1 + ' ' + s.toast2);
    ok('Undo takes the law back with the drop, and the game is saved with it, apart from the other sets', s.undoBefore === 21 && s.undoAfter === 20 && s.savedGame === '23,5,2,0' && s.key.endsWith('.swirl'), JSON.stringify([s.undoBefore, s.undoAfter, s.savedGame, s.key]));
    ok('no errors', p.errs.length === 0 && p.bad.length === 0, p.errs.concat(p.bad).join('|'));

    // a saved game comes back, in real time, with its trails, its seats and what was found
    await p.goto(BASE + '/gems/'); await p.waitForTimeout(1000); await play(p); await helpers(p); await p.waitForTimeout(2400);
    const back = await p.evaluate(() => { const g = gems(), small = g.find(x => x.tier === 1), c = document.querySelector('.trail-layer');
        let ink = 0, rim = 0;
        if (c) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, w = c.width, k = w / 450;
            for (let i = 3; i < d.length; i += 4) if (d[i] > 20) { ink++; const px = (i >> 2) % w, py = Math.floor((i >> 2) / w); if (Math.abs(Math.hypot(px / k - SWIRL.x, py / k - SWIRL.y) - SWIRL.ring) < 5) rim++; } }
        return { merges: swirlMerges, top: swirlTop, kinds: swirlDrops(), gems: g.length, circles: !!small && !!small.orbit && !!small.orbit.round && small.orbit.round.tier === 5, moved: small ? Math.round(Math.hypot(small.position.x - 345, small.position.y - 416)) : -1,
            ink, rim, under: c ? getComputedStyle(c).zIndex : '', chip: document.getElementById('seat-chip').textContent, found: swirlFound, news: swirlNews, strip: [...document.getElementById('atom-strip').children].map(e => e.className.split(' ')[0][0]).join('') }; });
    ok('a saved game comes back with its law and its kinds, and goes on turning', back.merges === 23 && back.top === 5 && back.kinds === 5 && back.gems === 2 && back.circles && back.moved > 20, JSON.stringify(back));
    ok('...with its seats counted, and the levels found before shown pale in the strip', back.chip === '2/12' && back.found === 6 && back.strip === 'mmmmmmkuuuuu', `${back.chip}, found ${back.found}, strip ${back.strip}`);
    ok('...and the levels this game found first are still its own (the game over card says New!)', back.news === 2, `news ${back.news}`);
    ok('every item leaves a faint trail, under the items, and the wall of the jar shows the seats', back.ink > 150 && back.rim > 100 && back.under === '-1', `${back.ink} px drawn, ${back.rim} of them on the wall`);
    if (OUT) await p.screenshot({ path: `${OUT}/atoms_saved.png` });
    // the first drop of a game says what there is to beat (after the first three games, which say the rule)
    await p.evaluate(() => { document.getElementById('toast').textContent = ''; dropFruit(); });
    const goal = await p.evaluate(() => document.getElementById('toast').textContent);
    ok('the first drop of a game says what there is to beat', goal === 'Your best: Glucose. Can you beat it?', goal);
    await p.evaluate(() => { saving = false; localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, score: 500, current: 2, next: 1, combo: 0, dropsWithoutMerge: 0, revived: 0, items: [[4, 225, 416, 0], [1, 330, 420, 0]], float: false })); });
    await p.goto(BASE + '/gems/?old'); await p.waitForTimeout(1000);
    const old = await p.evaluate(() => ({ merges: swirlMerges, top: swirlTop, kinds: swirlDrops(), chaos: SWIRL.chaos }));
    ok('a game saved before the swirl kept count goes on in the laws, with all the kinds', old.merges === old.chaos + 2 && old.top === 5 && old.kinds === 5, JSON.stringify(old));
    // a reload, with the game held still as soon as it is there (in a test the menu does not come again, and the game would run on)
    const reload = async q => { await p.goto(BASE + '/gems/' + q, { waitUntil: 'commit' });
        await p.waitForFunction(() => typeof runner !== 'undefined' && typeof engine !== 'undefined', null, { polling: 'raf', timeout: 20000 }); await p.evaluate(() => Runner.stop(runner)); await helpers(p); };
    // a game saved before the jar had seats, with more items than that: the smallest go until two seats are free, it says so, and it goes on
    await p.evaluate(() => { saving = false; const items = [8, 4, 3, 2, 1, 0, 4, 3, 2, 1, 0, 4, 3, 2, 1, 0].map((t, i) => [t, +(225 + (i ? 150 * Math.cos(i * 2.4) : 0)).toFixed(1), +(416 + (i ? 150 * Math.sin(i * 2.4) : 0)).toFixed(1), 0]);
        localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, score: 900, current: 0, next: 0, combo: 0, dropsWithoutMerge: 0, revived: 0, items, float: false, swirl: [20, 8] })); });
    await reload('?older');
    const older = await p.evaluate(() => { const r = { n: gems().length }; run(1); r.count = swirlCount; r.toast = document.getElementById('toast').textContent; r.clock = document.getElementById('seat-clock').classList.contains('show');
        run(400); r.alive = !isGameOver; saveGame(); r.kept = !!localStorage.getItem(SAVE_KEY); return r; });
    ok('a game saved before the jar had seats, with 16 in it: the 6 smallest go, it says so, and the game goes on (and is kept)', older.n === 10 && older.count <= 10 && older.toast.includes('6 smallest') && !older.clock && older.alive && older.kept, JSON.stringify(older));
    // a game saved while two were coming together comes back as it was: the same seats, and they still meet, for the combo
    await p.evaluate(() => { clearJar(); swirlMerges = SWIRL.chaos; swirlTop = 5; combo = 0; SWIRL.close = 0; const sun = at(0, 0, 4), one = at(60, 0, 0); run(200);
        const a = one.orbit.at + (2 * TIERS[0] + 15) / one.orbit.near, two = put(sun.position.x + one.orbit.near * Math.cos(a), sun.position.y + one.orbit.near * Math.sin(a), 0);
        two.fell = swirlStep + 1; two.hadLike = true; run(1); sessionStorage.setItem('_pair', JSON.stringify([swirlCount, gems().filter(g => g.meeting).length])); saving = true; saveGame(); });
    await reload('?pair');
    const pair = await p.evaluate(() => { let merges = 0; onGame('merge', () => merges++); run(1);
        const r = { before: JSON.parse(sessionStorage.getItem('_pair')), count: swirlCount, meeting: gems().filter(g => g.meeting).length };
        let n = 0; while (n < 600 && !merges) { run(1); n++; } r.merged = merges === 1; r.combo = combo; return r; });
    ok('a game saved while two were coming together comes back as it was: the same seats, and they still meet, for the combo', pair.before.join() === '2,1' && pair.count === 2 && pair.meeting === 1 && pair.merged && pair.combo === 1, JSON.stringify(pair));
    // a game saved in the middle of the countdown comes back with the countdown where it was: a reload is no way out of it
    // (loaded here by the game's own loadGame, with merging held off: a real reload runs a few steps before it can be held)
    const late = await p.evaluate(() => { clearJar(); swirlMerges = SWIRL.chaos; swirlTop = 8; const grace = SWIRL.grace, mg = mergeGems; SWIRL.grace = 1e9; mergeGems = () => {};
        [8, 4, 3, 2, 1, 0, 4, 3, 2, 1, 0, 4, 3].forEach((t, i) => at(i ? 150 * Math.cos(i * 2.4) : 0, i ? 150 * Math.sin(i * 2.4) : 0, t)); run(400);
        SWIRL.grace = grace; dangerTimer = 150; saving = true; saveGame(); const kept = JSON.parse(localStorage.getItem(SAVE_KEY)).swirl[3];
        clearJar(); run(1); loadGame(); run(1); const r = { kept, count: swirlCount, timer: dangerTimer, clock: document.getElementById('seat-clock').textContent }; run(40); r.over = isGameOver; mergeGems = mg; return r; });
    ok('a game saved in the middle of the countdown comes back with it where it was', late.kept === 150 && late.count === 13 && late.timer === 151 && late.clock === '1' && late.over, JSON.stringify(late));
    await p.evaluate(() => { saving = false; localStorage.removeItem(SAVE_KEY); }); await p.goto(BASE + '/gems/?rush'); await p.waitForTimeout(1000);
    const rush = await p.evaluate(() => ({ rush: RUSH, swirl: !!SWIRL, kinds: swirlDrops(), draws: new Set(Array.from({ length: 60 }, randomDropTier)).size, strip: [...document.getElementById('atom-strip').children].filter(e => e.className.startsWith('made')).length }));
    ok('Gem Rush in Spiral Atoms: the usual five kinds from the start, and the strip shows them', rush.rush && rush.swirl && rush.kinds === 5 && rush.draws === 5 && rush.strip === 5, JSON.stringify(rush));
    const rushEnd = await p.evaluate(() => { gameOver('time'); return document.getElementById('go-atoms').textContent; });
    ok('...and a run that made nothing says so (not that it made an atom)', rushEnd.includes('No merge this time') && !rushEnd.includes('You made'), rushEnd);
    ok('no errors (saved, rush)', p.errs.length === 0 && p.bad.length === 0, p.errs.concat(p.bad).join('|'));
    await p.context().close();

    // the first games say the rule at the first drop
    p = await open(browser, 'atoms', { storage: { 'told.seats': null } });
    const hint = await p.evaluate(() => { dropFruit(); return document.getElementById('toast').textContent; });
    ok('the first drop says the rule: the jar holds 12', hint === 'The jar holds 12. Merge to make room!', hint);
    await p.context().close();

    // the Collection says it too, and the Gem Mine has none of it
    p = await open(browser, 'atoms');
    const note = await p.evaluate(() => { renderSets(); const card = [...document.querySelectorAll('.set-card')].find(c => c.querySelector('b').textContent === 'Spiral Atoms'); return (card.querySelector('.set-note') || {}).textContent || ''; });
    ok('the Collection says what the set does', note.includes('holds 12') && note.includes('circling'), note);
    await p.context().close();
    p = await open(browser, 'atoms', { query: '?mine=3' });
    const mine = await p.evaluate(() => ({ swirl: !!SWIRL, small: TIERS[0], g: engine.gravity.scale > 0, skin: SKIN.id, hud: !!document.getElementById('seat-chip') }));
    ok('Gem Mine with Spiral Atoms: plain gems, full size, gravity, no seats', !mine.swirl && mine.small === 20 && mine.g && mine.skin === 'atoms' && !mine.hud, JSON.stringify(mine));
    ok('no errors (mine)', p.errs.length === 0, p.errs.join('|'));
    await p.context().close();
    p = await open(browser, 'atoms', { query: '?size=reverse' });
    const rev = await p.evaluate(() => ({ swirl: !!SWIRL, reverse: REVERSE, first: TIERS[0], last: TIERS[TIERS.length - 1], g: engine.gravity.scale > 0, hud: !!document.getElementById('seat-chip'), key: SAVE_KEY }));
    ok('reversed sizes with Spiral Atoms: a plain jar with a pile (the round jar is not for those), saved apart', !rev.swirl && rev.reverse && rev.first === 80 && rev.last === 18 && rev.g && !rev.hud && rev.key.endsWith('.reverse'), JSON.stringify(rev));
    ok('no errors (reverse)', p.errs.length === 0, p.errs.join('|'));
    await p.context().close();

    // real touches: three taps on the board let three items go, and each takes its seat
    p = await open(browser, 'atoms');
    const box = await p.locator('#board').boundingBox(), cdp = await p.context().newCDPSession(p);
    for (const fx of [0.5, 0.3, 0.7]) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width * fx, y: box.y + box.height * 0.5, id: 1 }] });
        await p.waitForTimeout(40);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await p.waitForTimeout(900);
    }
    await p.waitForTimeout(1200);
    const touch = await p.evaluate(() => ({ n: gems().length, falling: gems().filter(g => g.isDropping).length, count: swirlCount, chip: document.getElementById('seat-chip').textContent, over: isGameOver,
        inside: gems().every(g => mid(g) + g.currentRadius <= SWIRL.ring), size: getComputedStyle(board).getPropertyValue('--u') }));
    ok('touch play: three taps, three items let go, each in the jar with its seat counted', touch.n >= 1 && touch.n <= 3 && touch.falling === 0 && touch.count === touch.n && touch.chip === `${touch.n}/12` && touch.inside && !touch.over && parseFloat(touch.size) > 0.3, JSON.stringify(touch));
    ok('no errors (touch)', p.errs.length === 0 && p.bad.length === 0, p.errs.concat(p.bad).join('|'));
    await p.context().close();

    // a real game for a while, in real time
    p = await open(browser, 'atoms', { scale: OUT ? 2 : 1 });
    await p.evaluate(() => { clearJar(); swirlMerges = 16; swirlTop = 6; for (const [t, x, y] of [[6, 0, 0], [4, 120, 0], [3, -120, 10], [3, 0, 125], [2, 10, -120], [0, 160, 20], [1, -160, 30], [0, -20, 165], [1, 30, -160]]) at(x, y, t);
        currentTier = 1; nextTier = 0; dropX = 225; updateUI(); Runner.run(runner, engine); });
    await p.waitForTimeout(7000);
    if (OUT) await p.screenshot({ path: `${OUT}/atoms_play.png` });
    const live = await p.evaluate(() => ({ n: gems().length, over: isGameOver, deep: Math.max(...gems().map(g => g.orbit.deep)), count: swirlCount, inside: gems().every(g => mid(g) + g.currentRadius <= SWIRL.ring) }));
    ok('in real time: orbits within orbits, all inside the wall, the game goes on', live.n >= 7 && !live.over && live.deep >= 2 && live.inside && live.count === live.n, JSON.stringify(live));
    ok('no errors (real time)', p.errs.length === 0 && p.bad.length === 0, p.errs.concat(p.bad).join('|'));
    await p.context().close();
    await browser.close();
    process.exit(ok.done() ? 1 : 0);
})();
