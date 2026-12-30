// Fever (a combo of 10: ten seconds of double points) and the Rainbow gem (joins any gem), in every set.
//   node tools/tests/fever_test.js [set ...]          (no set: every one, and the rules)
const { chromium, open, checker } = require('./lib.js');
const ok = checker();
const SETS = ['rocks', 'crystal', 'ocean', 'royal', 'cosmic', 'volcano', 'pixel', 'odd', 'cyber', 'neon', 'pets', 'atoms'];

async function fever(browser) {
    const p = await open(browser, 'rocks');
    const r = await p.evaluate(() => {
        Runner.stop(runner); clearJar(); score = 0;
        const out = { on: [] }; onGame('fever', on => out.on.push(on));
        const pair = t => { const a = put(200, 400, t), b = put(200 + TIERS[t] * 2, 400, t); const before = score; mergeGems(a, b); clearAll(); return score - before; };
        const clearAll = () => gems().forEach(g => Composite.remove(engine.world, g));
        combo = 0; out.first = pair(3);                               // x1
        combo = 8; out.ninth = pair(3); out.offAt9 = fever === 0;     // combo 9
        out.tenth = pair(3); out.onAt10 = fever === FEVER.steps; out.look = document.body.classList.contains('fever');
        combo = 0; out.plain = pair(3); out.stays = fever > 0;        // a combo that is over does not end it
        const secs = FEVER.steps / 60 / SPEED; out.secs = secs;
        run(FEVER.steps - FEVER.last); out.last = document.body.classList.contains('fever-last') && fever > 0;
        run(FEVER.last - 2); out.nearly = fever; run(3); out.off = fever === 0 && !document.body.classList.contains('fever') && !document.body.classList.contains('fever-last');
        combo = 0; out.after = pair(3);
        combo = 19; pair(3); out.again20 = fever === FEVER.steps; run(100); combo = 29; pair(3); out.again30 = fever === FEVER.steps;
        // a drop taken back gives back the Fever as it was
        run(50); const f = fever; currentTier = nextTier = 0; dropX = 100; dropFruit(); run(200); const f2 = fever; undoLastDrop(); out.undo = [f, f2, fever];
        // saved with the game
        saving = true; put(100, 600, 0); saveGame(); out.saved = JSON.parse(localStorage.getItem(SAVE_KEY)).fever === fever; saving = false;
        gameOver('full'); out.end = fever === 0 && !document.body.classList.contains('fever');
        return out;
    });
    ok('the tenth merge of a combo starts Fever, not the ninth', r.offAt9 && r.onAt10 && r.look);
    ok('a merge in Fever is worth double', r.plain === 2 * r.first && r.after === r.first, `${r.first} / ${r.plain} / ${r.after}`);
    ok('so is the merge that starts it', r.tenth === Math.round(100 * 2.8) * 2, `${r.tenth}`);
    ok('it lasts ten seconds, also when the combo ends', Math.abs(r.secs - 10) < 0.05 && r.stays && r.last && r.nearly === 2 && r.off, `${r.secs.toFixed(2)} s`);
    ok('20 and 30 start it again', r.again20 && r.again30);
    ok('Undo puts it back', r.undo[0] === r.undo[2] && r.undo[1] < r.undo[0], r.undo.join());
    ok('it is saved with the game, and over when the game is', r.saved && r.end);
    ok('its events: on, off, on, on, ... off', r.on[0] === true && r.on[1] === false && r.on[2] === true && r.on[3] === true && r.on[r.on.length - 1] === false, r.on.join());
    // a game saved in Fever goes on in it
    await p.evaluate(() => { isGameOver = false; localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, score: 500, current: 1, next: 2, combo: 11, dropsWithoutMerge: 0, revived: 0, float: false, fever: 400, rainbow: [0, 1], items: [[3, 200, 590, 0], [-1, 60, 600, 0]] })); saving = false; });
    await p.reload(); await p.waitForFunction(() => typeof engine !== 'undefined' && document.readyState === 'complete'); await p.waitForTimeout(100);
    const back = await p.evaluate(() => ({ fever, look: document.body.classList.contains('fever'), next: rainbow.next, now: rainbow.now, gem: Composite.allBodies(engine.world).filter(b => b.rainbow).length, tray: [RAINBOW.url, RAINBOW.strip].includes(document.getElementById('next-img').src) }));
    ok('a saved game comes back in Fever, with its Rainbow gems', back.fever > 0 && back.fever <= 400 && back.look && back.next && !back.now && back.gem === 1 && back.tray, JSON.stringify(back));
    ok('no errors', !p.errs.length, p.errs.join('|'));
    await p.context().close();
    const m = await open(browser, 'rocks', { query: '?mine=3' });
    ok('neither is in the Gem Mine', await m.evaluate(() => FEVER === null && RAINBOW === null));
    await m.context().close();
    const f = await open(browser, 'rocks', { path: '/' });
    ok('nor in the fruit game', await f.evaluate(() => FEVER === null && RAINBOW === null) && !f.errs.length, f.errs.join('|'));
    await f.context().close();
}

async function rainbows(browser, skin) {
    const p = await open(browser, skin);
    const r = await p.evaluate(skin => {
        Runner.stop(runner); clearJar(); saving = false;
        const out = {}, top = TIERS.length - 1, floor = t => flipY(GAME_HEIGHT - TIERS[t] - 2), wait = n => { for (let i = 0; i < n; i++) run(1); };
        const say = []; onGame('rainbow', (what, tier) => say.push(what + (tier === undefined ? '' : tier)));
        const drop = x => { rainbow.now = true; currentTier = RAINBOW.size; dropX = clampX(x, currentTier); updateUI(); out.hand = document.getElementById('drop-guide').style.backgroundImage.includes('data:'); dropFruit(); };
        // onto a big gem: it becomes the next level
        if (SWIRL) at(0, 0, 7); else put(225, floor(7), 7);
        wait(60); let n0 = gems().length; const c0 = combo;
        if (TWINS) currentMate = 0;
        drop(225); wait(SWIRL ? 200 : 150);
        out.lifted = gems().some(g => g.tier === 8) && !gems().some(g => g.tier === 7); out.gone = !gems().some(g => g.rainbow); out.combo = combo - c0; out.said = say.join();
        // the biggest level cannot grow: it stays what it is, and joins the next gem that touches it
        clearJar(); combo = 0;
        if (SWIRL) at(0, 0, top); else put(225, floor(top), top);
        wait(60); if (TWINS) currentMate = 0;
        const only = SWIRL || !TWINS;
        drop(SWIRL ? 225 : 60); wait(200);
        out.waits = only ? gems().filter(g => g.rainbow).length === 1 && gems().some(g => g.tier === top) : true;
        const g = gems().find(b => b.rainbow);
        if (g && !SWIRL) { put(g.position.x, g.position.y - DOWN * (g.currentRadius + TIERS[1] - 4), 1); wait(200); out.later = !gems().some(b => b.rainbow) && gems().some(b => b.tier >= 2); } else out.later = true;
        out.errs = 0;
        return out;
    }, skin);
    ok(`${skin}: a Rainbow gem lifts a level 8 gem to level 9`, r.lifted && r.gone && r.combo >= 1 && r.said.includes('merge8') && r.hand, JSON.stringify(r));
    ok(`${skin}: beside the biggest level it waits for another gem`, r.waits && r.later, JSON.stringify([r.waits, r.later]));
    ok(`${skin}: no errors`, !p.errs.length, p.errs.join('|'));
    await p.context().close();
}

async function chance(browser) {
    const p = await open(browser, 'rocks', { rainbow: true });
    const r = await p.evaluate(() => {
        let n = 0; for (let i = 0; i < 100000; i++) if (rollRainbow()) n++;
        // touching two at once it takes the bigger one
        Runner.stop(runner); clearJar(); RAINBOW.odds = 0;
        const small = put(150, 500, 2), big = put(300, 500, 6), rb = spawnRainbow(225, 500); rb.isDropping = false;
        joinRainbows([[rb, small], [rb, big]]);
        return { n, tiers: gems().map(g => g.tier).sort().join() };
    });
    ok('one drop in 50 is a Rainbow gem', Math.abs(r.n - 2000) < 200, `${r.n} of 100,000`);
    ok('touching two at once it takes the bigger one', r.tiers === '2,7', r.tiers);
    const d = [];   // the Daily Challenge: at the same place for everyone
    for (let k = 0; k < 2; k++) {
        const q = await open(browser, 'rocks', { query: '?daily', rainbow: true });
        d.push(await q.evaluate(() => { Runner.stop(runner); const out = []; for (let i = 0; i < 300; i++) { comeRainbow(); nextTier = randomDropTier(); out.push(rainbow.next ? 'R' : nextTier); } return out.join(''); }));
        await q.context().close();
    }
    ok('in the Daily Challenge they come to all at the same place', d[0] === d[1] && d[0].includes('R'), `${d[0].split('R').length - 1} in 300`);
    await p.context().close();
}
(async () => {
    const browser = await chromium.launch(), only = process.argv.slice(2);
    const jobs = [...only.length ? [] : [() => fever(browser), () => chance(browser)], ...(only.length ? only : SETS).map(s => () => rainbows(browser, s))];
    await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await jobs.shift()(); }));
    await browser.close();
    process.exit(ok.done() ? 1 : 0);
})();
