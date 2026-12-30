// The first minute of a new player, the home menu, the presents that open with the levels, and the level-up card.
//   node tools/tests/menu_test.js
const { chromium, BASE, checker, open } = require('./lib.js');
const ok = checker();
const SMALL = { width: 360, height: 560 };

// A page as a player finds it: with `storage` (keys without the "gemJar." in front), or with nothing at all: a new player.
async function visit(browser, { storage = {}, size = null, query = '' } = {}) {
    const ctx = await browser.newContext({ viewport: size || { width: 412, height: 915 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(storage => {
        try {
            if (localStorage.getItem('_test')) return;   // (what has been done since stays, in this page and the next)
            localStorage.setItem('_test', '1');
            for (const k in storage) localStorage.setItem('gemJar.' + k, typeof storage[k] === 'string' ? storage[k] : JSON.stringify(storage[k]));
        } catch (e) {}
    }, storage);
    const p = await ctx.newPage();
    p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    p.go = async () => {
        const t0 = Date.now();
        await p.goto(BASE + '/gems/' + query);
        await p.waitForFunction(() => window.Meta && typeof Missions !== 'undefined');
        p.took = Date.now() - t0;
        await p.evaluate(() => {
            window.run = n => { for (let i = 0; i < n; i++) Engine.update(engine, 1000 / 60); };
            window.gems = () => Composite.allBodies(engine.world).filter(b => b.tier !== undefined);
            window.up = id => { const e = document.getElementById(id); if (!e || !e.getClientRects().length) return false; const s = getComputedStyle(e); return s.visibility !== 'hidden' && +s.opacity > 0.15; };
            window.text = id => up(id) ? document.getElementById(id).textContent : '';
            // the messages that lie over each other or over the gem in hand, in this moment
            window.clash = () => {
                const boxes = ['toast', 'lesson', 'mission-card', 'tut-bubble'].filter(up).map(id => [id, document.getElementById(id).getBoundingClientRect()]);
                const hand = document.getElementById('drop-guide').getBoundingClientRect();
                if (!isGameOver && hand.width) boxes.push(['the gem in hand', hand]);
                const over = [];
                boxes.forEach(([a, A], i) => boxes.slice(i + 1).forEach(([b, B]) => { if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 2 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 2) over.push(`${a} over ${b}`); }));
                return over;
            };
        });
    };
    await p.go();
    return p;
}
const wait = (p, fn, ms = 3000, arg) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);
// one drop by a finger, from the middle of the jar to x (in the jar's own measure)
async function finger(p, x) {
    const b = await p.evaluate(() => { const r = board.getBoundingClientRect(); return { l: r.left, w: r.width, y: r.top + r.height * 0.7 }; });
    await p.mouse.move(b.l + b.w / 2, b.y); await p.mouse.down();
    await p.mouse.move(b.l + b.w * x / 450, b.y, { steps: 3 }); await p.mouse.up();
}

(async () => {
    const browser = await chromium.launch(), parts = [];

    // ---- the first minute, on a big and on a small phone: straight into the jar, the lesson, the first Fever
    for (const size of [null, SMALL]) parts.push(async () => {
        const name = size ? 'a new player on a small phone' : 'a new player';
        const p = await visit(browser, { size });
        const s = await p.evaluate(() => ({ menu: up('menu'), words: text('lesson'), hand: up('tut-show'), logo: up('tut-logo'), step: Meta.tutorialStep, panels: document.querySelectorAll('.overlay.show').length, over: clash(), row: [currentTier, nextTier, ...dropRow] }));
        ok(`${name} is in the jar at once, with the first gem in hand and a hand that shows how`, !s.menu && !s.panels && s.words && s.hand && s.logo && s.step === 1 && !s.over.length, JSON.stringify({ ...s, took: p.took }));
        const fits = await p.evaluate(() => { const j = board.getBoundingClientRect(); return ['lesson', 'tut-logo', 'tut-hand'].every(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.left >= j.left && r.right <= j.right && r.top >= j.top && r.bottom <= j.bottom; }) && (() => { const a = document.getElementById('lesson').getBoundingClientRect(), l = document.getElementById('tut-logo').getBoundingClientRect(), h = document.getElementById('tut-hand').getBoundingClientRect(); return a.bottom <= l.top + 1 && l.bottom <= h.top + 6; })(); });
        ok(`${name}: the words, the name and the hand fit into the jar, one under the other`, fits);

        // the first two drops with a finger, as fast as they come: nothing has to be waited for
        const t0 = Date.now(), all = new Set(), look = async () => { (await p.evaluate(() => clash())).forEach(o => all.add(o)); };
        await finger(p, 150);
        await p.waitForTimeout(260);
        const gone = await p.evaluate(() => !up('tut-show') && !up('tut-logo') && !up('lesson'));
        const ring = await wait(p, () => document.getElementById('tut-ring').classList.contains('on') && up('lesson'));
        await p.waitForTimeout(250);   // (it has come to rest)
        const at = await p.evaluate(() => { const g = gems()[0], r = document.getElementById('tut-ring'), j = board.getBoundingClientRect(); const b = r.getBoundingClientRect(); return { words: text('lesson'), off: Math.hypot((b.left - j.left - board.clientLeft) / board.clientWidth * 450 - g.position.x, (b.top - j.top - board.clientTop) / board.clientHeight * GAME_HEIGHT - g.position.y), x: g.position.x }; });
        await look();
        ok(`${name}: the hand goes at the first touch; then the ring is on the gem that is like the one in hand`, gone && ring && /alike/.test(at.words) && at.off < 6, JSON.stringify(at));
        await finger(p, at.x);
        const merged = await wait(p, () => gems().some(g => g.tier === 1), 4000);
        ok(`${name}: the first merge within a few seconds`, merged && Date.now() - t0 < 6000, `${((Date.now() - t0) / 1000).toFixed(1)} s after the first touch`);

        // the rest of the lesson (time runs quicker now): each gem on its like, or where there is room
        const r = await p.evaluate(async () => {
            Runner.stop(runner);
            const sleep = ms => new Promise(r => setTimeout(r, ms)), out = { over: [], fever: 0, missions: 0, words: [], best: 0, drops: 2 };
            onGame('fever', on => { if (on) out.fever = out.fever || out.drops; });
            onGame('merge', (t, p, c) => { out.best = Math.max(out.best, c); });
            const note = () => { out.over.push(...clash()); const w = text('lesson'); if (w && !out.words.includes(w)) out.words.push(w); if (Meta.tutorialStep > 0 && (up('mission-card') || Missions._.Show.ready || Missions._.sets || Missions._.list.some(m => m.have))) out.missions++; };
            run(40);
            while (Meta.tutorialStep > 0 && out.drops < 40) {
                await sleep(200); note();
                const like = gems().filter(b => b.tier === currentTier && !b.isMerging).sort((a, b) => a.position.y - b.position.y)[0], big = gems().sort((a, b) => b.tier - a.tier)[0], r = TIERS[currentTier];
                dropX = clampX(like ? like.position.x : big.position.x < 225 ? big.position.x + big.currentRadius + r + 4 : big.position.x - big.currentRadius - r - 4, currentTier);
                dropFruit(); out.drops++;
                for (let i = 0; i < 8; i++) { run(12); await sleep(20); note(); }
                if (fever > 0) run(200);   // (the Fever is not waited for)
            }
            Runner.run(runner, engine);
            return out;
        });
        ok(`${name} who puts each gem on its like: a Fever by the 13th drop`, r.fever > 0 && r.fever <= 13 && r.best >= 10, JSON.stringify({ fever: r.fever, combo: r.best }));
        ok(`${name}: never one message over another, or over the gem in hand`, !r.over.length && !all.size, [...new Set([...r.over, ...all])].join());
        ok(`${name}: in the lesson no missions show or count, and after it their card comes`, !r.missions && await wait(p, () => up('mission-card') && !up('lesson') && !up('tut-skip'), 5000));
        ok(`${name}: no errors`, !p.errs.length, p.errs.join('|'));
        await p.context().close();
    });

    await Promise.all(parts.map(f => f()));
    await browser.close();
    process.exit(ok.done() ? 1 : 0);
})();
