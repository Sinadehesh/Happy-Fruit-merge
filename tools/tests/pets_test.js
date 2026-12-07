// The Gem Pets: a called pet hops to the finger with real jumps (a push, then nothing but gravity: up, over, down,
// and again), as far and as high as its own jump allows, less with a load on its back; it goes through nothing.
//   node tools/tests/pets_test.js          (the game served at BASE, default http://localhost:8765)
const { chromium, open, checker } = require('./lib.js');
const ok = checker();

(async () => {
    const browser = await chromium.launch();
    let p = await open(browser, 'pets');
    const s = await p.evaluate(() => {
        Runner.stop(runner); clearJar();
        const out = {};
        const g = engine.gravity.y * engine.gravity.scale * (1000 / 60) ** 2;
        const floor = t => 640 - TIERS[t] - 1;
        let merges = 0; onGame('merge', () => merges++);
        const hold = (x, t) => { currentTier = t; nextTier = 0; dropX = x; updateUI(); setHeld(true); };
        const letGo = () => { setHeld(false); for (let i = 0; i < 400 && call; i++) run(1); };
        // a pet of level t on the floor at x is called to `to`: what its way there is like
        const journey = (t, x, to, steps = 900) => {
            clearJar(); const pet = put(x, floor(t), t); run(60); hold(to, t);
            const y0 = pet.position.y, x0 = pet.position.x;
            let hops = 0, was = false, top = Infinity, from = 0, air = [], flight = [], run0 = 0, longestLevel = 0, strides = [], apexes = [], worst = 0, free = 0, arrived = -1;
            let prev = { vy: pet.velocity.y, touch: true }, pending = null;
            for (let i = 0; i < steps; i++) {
                run(1);
                const leap = !!pet.leap, touch = pet.touched === callStep;
                if (leap && !was) { hops++; top = Infinity; from = pet.position.x; }
                if (leap) top = Math.min(top, pet.position.y);
                // (a hop is over: the last step before it touched something already has the knock in it, and is left out)
                if (!leap && was) { apexes.push(Math.round(y0 - top)); strides.push(Math.round(Math.abs(pet.position.x - from))); flight = flight.concat(air.slice(1, -1)); air = []; }
                // in the air and touching nothing: gravity alone must be what changes its speed. (That it touches
                // something shows a step late, so a step is counted only once the next one is known to be free too.)
                if (touch) pending = null;
                if (pending !== null) air.push(pending);
                pending = leap && !touch && !prev.touch && prev.leap ? pet.velocity.y - prev.vy : null;
                if (leap && !touch) { if (Math.abs(pet.velocity.y) < 0.4) { run0++; longestLevel = Math.max(longestLevel, run0); } else run0 = 0; } else run0 = 0;
                prev = { vy: pet.velocity.y, touch, leap }; was = leap;
                if (arrived < 0 && !leap && pet.sitAt !== undefined) { arrived = i; break; }
            }
            for (const a of flight) { worst = Math.max(worst, Math.abs(a - g)); free++; }
            const end = { x: pet.position.x, y: pet.position.y };
            setHeld(false); call = null;
            return { hops, apexes, strides, freeSteps: free, worstPull: +worst.toFixed(4), longestLevel, arrived, endOff: Math.round(Math.abs(end.x - to)), back: Math.round(Math.abs(end.y - y0)), reach: Math.round(TIERS[t] * 0.6), jump: CALL.pets[t].jump };
        };
        out.on = { call: !!CALL, pets: CALL.pets.length, g: +g.toFixed(4) };
        out.bunny = journey(0, 60, 380);
        out.frog = journey(4, 80, 380);
        out.piglet = journey(3, 60, 380);
        out.duckling = journey(2, 60, 380);
        out.hamster = journey(5, 90, 380);

        // ---- a load on its back: it shares the push (a lower hop) and is thrown off; too heavy, and the pet stays ----
        const withLoad = (t, loadTier) => {   // (the load is put right on it and the call comes at once, before it can roll off; what the first 45 steps bring)
            clearJar(); const pet = put(120, floor(t), t); run(40);
            const load = loadTier === null ? null : put(pet.position.x, pet.position.y - TIERS[t] - TIERS[loadTier] + 1, loadTier); run(4);
            const y0 = pet.position.y, lx = load ? load.position.x : 0; hold(400, t);
            let top = Infinity, leapt = false, first = true, onIt = !!load;
            for (let i = 0; i < 45; i++) { run(1); if (pet.leap) { leapt = true; if (first) top = Math.min(top, pet.position.y); } else if (leapt) first = false;
                if (load && !leapt && Math.abs(load.position.x - pet.position.x) > (TIERS[t] + TIERS[loadTier]) * 0.55) onIt = false; }
            const r = { leapt, apex: leapt ? Math.round(y0 - top) : 0, moved: Math.round(pet.position.x - 120), thrown: load ? Math.round(Math.abs(load.position.x - lx)) : 0, onIt,
                loadMass: load ? +load.mass.toFixed(1) : 0, mass: +pet.mass.toFixed(1), strength: +strengthOf(pet).toFixed(1) };
            setHeld(false); call = null; return r;
        };
        out.alone = withLoad(2, null); out.light = withLoad(2, 0); out.more = withLoad(2, 3); out.heavy = withLoad(2, 8);

        // ---- it goes through nothing: a wall too high for it stops it; one it can clear, it clears ----
        const wall = (t, wallTier) => {
            clearJar(); const pet = put(70, floor(t), t), w = put(225, floor(wallTier), wallTier); Matter.Body.setStatic(w, true); run(60); hold(390, t);
            let least = Infinity, most = 0, top = Infinity;
            for (let i = 0; i < 700; i++) { run(1); most = Math.max(most, pet.position.x); top = Math.min(top, pet.position.y);
                least = Math.min(least, Math.hypot(pet.position.x - w.position.x, pet.position.y - w.position.y) - pet.currentRadius - w.currentRadius); }
            const r = { got: Math.round(most), over: most > 225 + TIERS[wallTier], gap: +least.toFixed(1), apex: Math.round(floor(t) - top), wallTop: 2 * TIERS[wallTier], jump: CALL.pets[t].jump, stuck: pet.stuck || 0 };
            setHeld(false); call = null; return r;
        };
        out.lowWall = wall(0, 3);      // a bunny (jump 260) and a piglet-sized wall, 96 px high: over it
        out.highWall = wall(3, 6);     // a piglet (jump 100) and a fox-sized wall, 174 px high: it stays on its side

        // ---- called pets meet at the finger and merge; a quick tap calls them too ----
        clearJar(); merges = 0; put(70, floor(0), 0); put(380, floor(0), 0); run(60); hold(225, 0);
        let n = 0; while (n < 600 && merges === 0) { run(1); n++; }
        out.meet = { merged: merges, after: n, made: gems().filter(x => x.tier === 1).length, at: gems().filter(x => x.tier === 1).map(x => Math.round(x.position.x)).join() };
        setHeld(false); call = null;
        clearJar(); merges = 0; put(80, floor(0), 0); run(60); currentTier = 0; nextTier = 2; dropX = 330; updateUI(); dropFruit();
        n = 0; while (n < 500 && merges === 0) { run(1); n++; }
        out.tap = { merged: merges, after: n, at: gems().filter(x => x.tier === 1).map(x => Math.round(x.position.x)).join() };
        // ---- no call, no hops; and when the call is over they stay where they are ----
        clearJar(); const lone = put(80, floor(1), 1); run(200); out.quiet = { leapt: !!lone.leap, moved: Math.round(Math.abs(lone.position.x - 80)), call: !!call };
        hold(400, 1); run(40); setHeld(false); for (let i = 0; i < 700; i++) run(1);
        const xAfter = lone.position.x; run(300); out.after = { call: !!call, leaping: !!lone.leap, still: Math.abs(lone.position.x - xAfter) < 2 };
        return out;
    });
    ok('Gem Pets: the call is on, with a weight and a jump for each of the 12 pets', s.on.call && s.on.pets === 12, JSON.stringify(s.on));
    for (const name of ['bunny', 'frog', 'piglet', 'duckling', 'hamster']) {
        const j = s[name];
        ok(`a called ${name} hops: a push, then nothing but gravity (no floating), down again, and on until it is at the finger`,
            j.hops >= 1 && j.freeSteps > 15 && j.worstPull < 0.01 && j.longestLevel <= 4 && j.apexes.every(a => a >= 12) && j.arrived > 0 && j.endOff <= j.reach && j.back < 6,
            `${j.hops} hops, ${j.apexes.join('/')} px high, ${j.strides.join('/')} px long; in the air its fall changes by gravity to within ${j.worstPull}; level for ${j.longestLevel} steps at most; there after ${j.arrived} steps`);
        ok(`...no hop of a ${name} is longer or higher than its jump (${j.jump} px)`, j.strides.every(d => d <= j.jump + 25) && j.apexes.every(a => a <= j.jump + 5), `${j.strides.join('/')} long, ${j.apexes.join('/')} high`);
    }
    ok('a better jumper gets there in fewer, higher hops: frog 1 or 2, bunny 2, duckling and piglet more', s.frog.hops <= 2 && s.bunny.hops === 2 && s.piglet.hops >= 3 && s.piglet.hops > s.frog.hops && Math.max(...s.frog.apexes) > Math.max(...s.piglet.apexes),
        `frog ${s.frog.hops}, bunny ${s.bunny.hops}, duckling ${s.duckling.hops}, hamster ${s.hamster.hops}, piglet ${s.piglet.hops}`);
    ok('a load on its back shares the push: a duckling under a bunny hops a little lower, and throws it off', s.alone.leapt && s.light.leapt && s.light.apex < s.alone.apex && s.light.apex > s.alone.apex * 0.6 && s.light.thrown > 15, JSON.stringify([s.alone, s.light]));
    ok('...under a piglet, nearly five times its weight, it gets a fifth as high, and throws that off too', s.more.leapt && s.more.apex < s.light.apex * 0.8 && s.more.apex >= 8 && s.more.thrown > 15 && s.more.loadMass > 3 * s.more.mass && s.more.loadMass < s.more.strength, JSON.stringify(s.more));
    ok('a load heavier than its strength holds it down', !s.heavy.leapt && s.heavy.onIt && s.heavy.loadMass > s.heavy.strength, JSON.stringify(s.heavy));
    ok('it goes through nothing: over a wall it can clear', s.lowWall.over && s.lowWall.gap > -3 && s.lowWall.apex >= s.lowWall.wallTop, JSON.stringify(s.lowWall));
    ok('...and a wall too high for it stops it on its side', !s.highWall.over && s.highWall.gap > -3 && s.highWall.wallTop > s.highWall.jump, JSON.stringify(s.highWall));
    ok('two called pets hop to the finger from both sides and merge there', s.meet.merged >= 1 && s.meet.made === 1 && Math.abs(+s.meet.at - 225) < 40, JSON.stringify(s.meet));
    ok('a quick tap calls them too: the pet hops to the gem that was dropped and they merge', s.tap.merged >= 1 && Math.abs(+s.tap.at - 330) < 45, JSON.stringify(s.tap));
    ok('no call, no hops; and when the call is over the pets stay where they are', !s.quiet.leapt && s.quiet.moved < 3 && !s.quiet.call && !s.after.call && !s.after.leaping && s.after.still, JSON.stringify([s.quiet, s.after]));
    ok('no errors', p.errs.length === 0 && p.bad.length === 0, p.errs.concat(p.bad).join('|'));
    await p.context().close();

    // in real time, with a real finger held down: the pets come hopping
    p = await open(browser, 'pets');
    await p.evaluate(() => { clearJar(); put(70, 640 - TIERS[0] - 1, 0); put(390, 640 - TIERS[0] - 1, 0); currentTier = 0; nextTier = 1; updateUI(); window.hops = 0; const sp = Sound.play; Sound.play = (n, ...a) => { if (n === 'hop') window.hops++; return sp(n, ...a); }; });
    await p.waitForTimeout(700);
    const box = await p.locator('#board').boundingBox(), cdp = await p.context().newCDPSession(p);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width * 0.5, y: box.y + box.height * 0.4, id: 1 }] });
    await p.waitForTimeout(2600);
    const live = await p.evaluate(() => ({ hops: window.hops, made: gems().filter(x => x.tier === 1).length, near: gems().every(x => Math.abs(x.position.x - 225) < 60) }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await p.waitForTimeout(1500);
    const done = await p.evaluate(() => ({ items: gems().map(x => x.tier).sort().join(''), over: isGameOver }));
    ok('a real finger held down: both pets come hopping and merge under it; let go, and the one in hand lands on what they made', live.hops >= 2 && live.made === 1 && !done.over && done.items === '01', JSON.stringify([live, done]));
    ok('no errors (touch)', p.errs.length === 0 && p.bad.length === 0, p.errs.concat(p.bad).join('|'));
    await p.context().close();

    // in the Gem Mine the pets hop too
    p = await open(browser, 'pets', { query: '?mine=3' });
    const mine = await p.evaluate(() => { Runner.stop(runner); const pet = put(70, 640 - TIERS[0] - 1, 0); run(80); const x0 = pet.position.x; currentTier = 0; dropX = 330; updateUI(); setHeld(true);
        let leapt = false; for (let i = 0; i < 300; i++) { run(1); if (pet.leap) leapt = true; } setHeld(false); return { mine: MINE > 0, call: !!CALL, leapt, moved: Math.round(pet.position.x - x0) }; });
    ok('in a Gem Mine stage the pets hop to the finger too', mine.mine && mine.call && mine.leapt && mine.moved > 60, JSON.stringify(mine));
    ok('no errors (mine)', p.errs.length === 0, p.errs.join('|'));
    await p.context().close();
    await browser.close();
    process.exit(ok.done() ? 1 : 0);
})();
