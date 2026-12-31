// After a game: the finale, the panel with its one goal, and what goes on from it (Play Again, Keep Going, more time, more drops).
//   node tools/tests/after_test.js
const { chromium, open, checker } = require('./lib.js');
const ok = checker();
const SETS = ['rocks', 'crystal', 'ocean', 'royal', 'cosmic', 'volcano', 'pixel', 'odd', 'cyber', 'neon', 'pets', 'atoms'];
const LONGEST = 1400;   // ms from the end of a game to its panel

// A game with 24 gems that lie still, and a note of all that happens after it. (Without the game's clock: nothing moves by itself.)
async function game(browser, skin, opt = {}) {
    const p = await open(browser, skin, opt);
    if (opt.small) await p.setViewportSize({ width: 360, height: 560 });
    if (opt.calm) await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.evaluate(opt => {
        Runner.stop(runner);
        // (the quests change every eight hours: here they are always the same three, far from done)
        if (window.Meta && Meta.quests) Meta.quests.list = [['easy', { k: 'games', n: 400 }], ['medium', { k: 'total', n: 90000000 }], ['hard', { k: 'total', n: 99000000 }]].map(([d, q]) => ({ d, q, have: 0, claimed: false, swapped: false, told: false }));
        window.log = [];
        const note = (what, a) => log.push({ what, at: performance.now(), a });
        const burst = FX.merge; FX.merge = (x, y, r, ...more) => { note('pop', r); return burst(x, y, r, ...more); };
        for (const e of ['gameOver', 'panel', 'restart', 'merge', 'revive']) onGame(e, (...a) => note(e, a));
        window.when = what => (log.find(l => l.what === what) || {}).at;
        window.all = what => log.filter(l => l.what === what).map(l => l.a);
        window.shown = id => { const e = document.getElementById(id); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; };
        window.text = id => document.getElementById(id).textContent;
        // where the button is, without what moves the whole panel as it slides in
        window.place = () => { const b = document.getElementById('btn-restart'), n = document.querySelector('#gameover .panel'); return [b.offsetTop, b.offsetLeft, b.offsetWidth, n.offsetTop, n.offsetHeight].join(); };
        window.fill = () => { for (let i = 0; i < 24; i++) put(40 + (i * 74) % 370, 600 - Math.floor(i / 5) * 70, [2, 0, 4, 1, 3, 5][i % 6]); put(225, 200, 8); };
        window.jar = () => gems().map(g => [g.id, g.tier, Math.round(g.position.x), Math.round(g.position.y)].join(':')).sort().join(' ');
        if (opt.app) { Ads.canRevive = Ads.rewardedReady = () => true; Ads.showRewarded = done => done(true); }
        fill();
    }, { app: opt.app });
    return p;
}
const end = (p, reason = 'full', points = 0) => p.evaluate(([reason, points]) => { if (points) score = points; gameOver(reason); }, [reason, points]);
const panel = p => p.waitForFunction(() => when('panel'), null, { timeout: 6000 });
const took = p => p.evaluate(() => Math.round(when('panel') - when('gameOver')));

(async () => {
    const browser = await chromium.launch();
    const parts = [];

    // 1. the jar is full: gems pop from the small to the great, no points, then the panel in its order   (alone: it is about time)
    {
        const p = await game(browser, 'rocks', { small: true, storage: { best: '18470', 'best.set.rocks': '18470', profile: { tutorial: true, level: 6, xp: 0, seen: 99 } } });
        await p.evaluate(() => { Missions.next = () => null; const a = Meta.xpFor(6); Meta.P.xp = a + 100; emitGame('restart'); log.length = 0; Meta.addXP(Math.round((Meta.xpFor(7) - a) * 0.6)); });
        const before = await p.evaluate(() => ({ jar: gems().length, xp: Meta.P.xp }));
        await end(p, 'full', 17230);
        const hidden = await p.evaluate(() => !shown('gameover') && document.querySelectorAll('#over-light.show').length === 1);
        await panel(p);
        const a = await p.evaluate(() => ({ pops: all('pop'), merges: all('merge').length, score, xp: Meta.P.xp, place: place(), bar: parseFloat(document.getElementById('go-next-fill').style.width), count: text('go-score'), button: shown('btn-restart'), left: gems().length }));
        const ms = await took(p);
        ok('the panel comes within 1.4 seconds', ms > 600 && ms <= LONGEST, `${ms} ms`);
        ok('first a light on the gem that filled the jar, and no panel yet', hidden);
        ok('all gems pop, the small ones before the great, the greatest last', a.left === 0 && a.pops.length >= 16 && a.pops.length <= before.jar && a.pops.every((r, i) => !i || r >= a.pops[i - 1]), `${a.pops.length} bursts for ${before.jar} gems`);
        ok('the finale gives no points and no XP', a.score === 17230 && a.merges === 0 && a.xp === before.xp);
        await p.waitForTimeout(2600);
        const b = await p.evaluate(() => ({ place: place(), bar: parseFloat(document.getElementById('go-next-fill').style.width), count: text('go-score'), best: text('go-best-val'), cheer: text('go-cheer'), goal: text('go-next-text'),
            gem: document.querySelector('#go-gem img').src.includes(SPRITES[8].split('/').pop()), fits: (o => o.scrollHeight <= o.clientHeight)(document.getElementById('gameover')), sounds: snd }));
        ok('the score counts up', a.count === '0' && b.count === '17,230' && b.sounds.filter(s => s === 'countUp').length >= 4, `${a.count} to ${b.count}`);
        ok('near the best score it says how near', b.best === '1,240 from your best', b.best);
        ok('the best gem of the game is shown', b.gem);
        ok('one goal, and its bar fills to the new place', b.goal === 'Level 7' && b.bar > a.bar + 30, `${b.goal}: ${a.bar.toFixed(0)} to ${b.bar.toFixed(0)} %`);
        ok('Play Again is there at once and nothing moves it', a.button && a.place === b.place, `${a.place} / ${b.place}`);
        ok('it fits a small phone without scrolling', b.fits);
        // Play Again: from the tap to a gem that can fall
        const go = await p.evaluate(() => { const t = performance.now(); document.getElementById('btn-restart').click(); const ready = !isGameOver && !shown('gameover'); const n = gems().length; dropFruit(); return { ms: performance.now() - t, ready, n, now: gems().length }; });
        ok('Play Again starts at once in the same page', go.ready && go.n === 0 && go.now === 1 && go.ms < 300, `${Math.round(go.ms)} ms to a falling gem`);
        ok('no errors', !p.errs.length && !p.bad.length, p.errs.concat(p.bad).join('|'));
        await p.context().close();
    }

    // 2. a tap skips the finale, but not in its first moment, and is not a tap on Play Again
    parts.push((async () => {
        const p = await game(browser, 'crystal');
        await end(p);
        const box = await p.evaluate(() => { const r = board.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
        await p.mouse.click(...box);
        const early = await p.evaluate(() => !!when('panel'));
        await p.waitForFunction(() => performance.now() - when('gameOver') > 420);
        const r = await p.evaluate(box => {
            const t = performance.now();
            board.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: box[0], clientY: box[1] }));
            const come = !!when('panel'), ms = Math.round(t - when('gameOver'));
            document.getElementById('btn-restart').click();   // (the second tap of an impatient finger)
            return { come, ms, started: all('restart').length, left: gems().length };
        }, box);
        ok('a tap goes straight to the panel', !early && r.come && r.left === 0, `at ${r.ms} ms`);
        ok('...and a second tap in the same moment does not start a game', r.started === 0);
        await p.waitForTimeout(400);
        ok('after that the button works', await p.evaluate(() => { document.getElementById('btn-restart').click(); return all('restart').length === 1 && !isGameOver; }) && !p.errs.length, p.errs.join('|'));
        await p.context().close();
    })());

    // 3. in the app: Keep Going puts the gems back as they lay, but for the top of the jar
    parts.push((async () => {
        const p = await game(browser, 'ocean', { app: true });
        const was = await p.evaluate(() => { const top = DANGER_Y + 130; return gems().filter(g => g.bounds.min.y >= top).map(g => [g.id, g.tier, Math.round(g.position.x), Math.round(g.position.y)].join(':')).sort().join(' '); });
        await end(p);
        await panel(p); await p.waitForTimeout(300);
        const r = await p.evaluate(() => { const offer = shown('btn-revive'), empty = gems().length; document.getElementById('btn-revive').click(); return { offer, empty, jar: jar(), over: isGameOver, panel: shown('gameover') }; });
        ok('Keep Going: the gems lie as they did, the top is clear', r.offer && r.empty === 0 && r.jar === was && was.length > 0 && !r.over && !r.panel, `${was.split(' ').length} gems`);
        // and from the middle of a finale's end nothing is left over: the game goes on and can end again
        const n = await p.evaluate(() => { dropFruit(); return gems().length; });
        await p.evaluate(() => { log.length = 0; gameOver('full'); });
        await panel(p);
        ok('...and the game goes on to its next end', n === was.split(' ').length + 1 && !p.errs.length, p.errs.join('|'));
        await p.context().close();
    })());

    // 4. Gem Rush: short, stars as the score passes them, the next star is the goal, and 15 more seconds with all the gems
    parts.push((async () => {
        const p = await game(browser, 'rocks', { query: '?rush', app: true });
        const was = await p.evaluate(() => jar());
        const goal = await p.evaluate(() => rushStars.map(n => n.toLocaleString()));
        await end(p, 'time', await p.evaluate(() => rushStars[1] + 40));
        await panel(p);
        const a = await p.evaluate(() => document.querySelectorAll('#go-stars .on').length), ms = await took(p);
        await p.waitForTimeout(1500);
        const b = await p.evaluate(() => ({ stars: document.querySelectorAll('#go-stars .on').length, goal: text('go-next-text'), title: text('go-title') }));
        ok("Gem Rush: time's up, a short finale, then the stars", ms <= 1150 && a === 0 && b.stars === 2 && b.goal === `Star 3: ${goal[2]}` && b.title === "Time's up!", `${ms} ms, ${b.stars} stars, ${b.goal}`);
        const c = await p.evaluate(() => { document.getElementById('btn-more-time').click(); return { jar: jar(), over: isGameOver, left: Meta.rushLeft }; });
        ok('+15 seconds: all the gems are back', c.jar === was && !c.over && c.left > 14000 && !p.errs.length, p.errs.join('|'));
        await p.context().close();
    })());

    // 5. Gem Mine: a stage cleared and a stage lost (at once: a look at the jar of 420 ms, where a finale takes 1190. The rest is for a busy machine)
    parts.push((async () => {
        const p = await game(browser, 'rocks', { query: '?mine=3', app: true });
        const was = await p.evaluate(() => jar());
        await end(p, 'drops');
        await panel(p); await p.waitForTimeout(300);
        const ms = await took(p), r = await p.evaluate(() => { const offer = shown('btn-more-drops'); document.getElementById('btn-more-drops').click(); return { offer, jar: jar(), over: isGameOver }; });
        ok('Gem Mine: out of drops comes at once, and +5 drops goes on with the same jar', ms <= 900 && r.offer && r.jar === was && !r.over, `${ms} ms`);
        await p.evaluate(() => { log.length = 0; });
        await end(p, 'win');
        await panel(p); await p.waitForTimeout(1300);
        const w = await took(p), s = await p.evaluate(() => ({ stars: document.querySelectorAll('#go-stars .on').length, next: text('btn-restart'), score: shown('go-score') }));
        ok('Gem Mine: a cleared stage: its gems pop, then the stars and Next', w <= LONGEST && s.stars > 0 && /Next/.test(s.next) && !s.score && !p.errs.length, `${w} ms, ${s.stars} stars ${p.errs.join('|')}`);
        await p.context().close();
    })());

    // ...and one whose goal is met while a gem lies over the line: the time of the full jar is up before the short moment after the goal
    parts.push((async () => {
        const p = await open(browser, 'rocks', { query: '?mine=1' });
        const r = await p.evaluate(() => {
            Runner.stop(runner);
            const ends = [], t = Mine.stage.goals[0].t - 1, high = put(225, 60, 2), a = put(100, 560, t), b = put(330, 560, t);
            const on = n => { while (n-- > 0 && !isGameOver) { Body.setPosition(high, { x: 225, y: 60 }); Body.setVelocity(high, { x: 0, y: 0 }); run(1); } };
            onGame('gameOver', why => ends.push(why));
            on(150);
            Body.setPosition(b, { x: a.position.x + TIERS[t] * 1.7, y: a.position.y });
            on(15);
            const met = Mine.goalsMet(), full = dangerTimer;
            on(60);
            return { met, full, ends };
        });
        ok('Gem Mine: the goal is met in the last moment of a full jar: the stage is won', r.met && r.full > 150 && r.ends.join() === 'win' && !p.errs.length, JSON.stringify(r) + p.errs.join('|'));
        await p.context().close();
    })());

    // 6. less motion: the gems fade, nothing pops, the score stands there at once
    parts.push((async () => {
        const p = await game(browser, 'pets', { calm: true });
        await end(p, 'full', 5000);
        await panel(p);
        await p.waitForTimeout(400);
        const r = await p.evaluate(() => ({ pops: all('pop').length, score: text('go-score'), left: gems().length, paper: document.querySelectorAll('.go-confetti').length }));
        const ms = await took(p);
        ok('less motion: a short fade in place of the pops', ms <= 800 && r.pops === 0 && r.left === 0 && r.score === '5,000' && r.paper === 0 && !p.errs.length, `${ms} ms ${p.errs.join('|')}`);
        await p.context().close();
    })());

    // 7. a level reached in this game: its card comes after the panel, never over the finale or the next game. A new best score. A mission.
    parts.push((async () => {
        const p = await game(browser, 'odd', { storage: { best: '4000', 'best.set.odd': '4000', profile: { tutorial: true, level: 6, xp: 0, seen: 99 } } });
        const level = () => p.evaluate(() => { Meta.P.xp = Meta.xpFor(Meta.P.level + 1) - 50; Meta.addXP(60); log.length = 0; score = 5200; isNewBest = true; bestScore = 5200; gameOver('full'); });
        const card = () => p.evaluate(() => document.getElementById('levelup').classList.contains('show'));
        await level(); await panel(p);
        const early = await card();
        await p.waitForTimeout(400);
        await p.evaluate(() => document.getElementById('btn-restart').click());   // (before the card has come)
        await p.waitForTimeout(2200);
        const over = await card();
        await p.evaluate(() => { fill(); log.length = 0; score = 900; gameOver('full'); });
        await panel(p); await p.waitForTimeout(2300);
        ok('the level card waits for the panel, and for the end of the next game if that has begun', !early && !over && await card());
        await p.evaluate(() => { document.getElementById('levelup').classList.remove('show'); document.getElementById('btn-restart').click(); fill(); log.length = 0;
            Missions.next = () => ({ text: 'Make 3 of them', icon: 'assets/ui/icon_star.webp', have: 2, was: 1, need: 3, done: false }); score = startBest = 0; score = 9000; startBest = 5200; isNewBest = true; bestScore = 9000; gameOver('full'); });
        await panel(p);
        const from = await p.evaluate(() => Math.round(parseFloat(document.getElementById('go-next-fill').style.width)));
        await p.waitForTimeout(1100);
        const r = await p.evaluate(() => ({ to: Math.round(parseFloat(document.getElementById('go-next-fill').style.width)), goal: text('go-next-text'), left: text('go-next-left'), cheer: text('go-cheer'), best: text('go-best-val'), paper: document.querySelectorAll('.go-confetti').length, snd: snd.includes('newBest') }));
        ok('a mission comes before the other goals', r.goal === 'Make 3 of them' && r.left === '2/3', `${r.goal} ${r.left}`);
        ok('...and its bar goes from where it was when the game began', from === 33 && r.to === 67, `${from} to ${r.to} %`);
        ok('a new best score is celebrated', r.cheer === 'New best!' && r.best === 'Before: 5,200' && r.paper > 10 && r.snd, `${r.cheer} ${r.best}`);
        await p.evaluate(() => { document.getElementById('btn-restart').click(); fill(); log.length = 0; score = 1200; startBest = 9000; isNewBest = false; gameOver('full'); });
        await panel(p); await p.waitForTimeout(300);
        const far = await p.evaluate(() => [text('go-best-val'), text('go-cheer'), document.querySelectorAll('.go-confetti').length].join());
        ok('far from the best score nothing pretends to be near', !/from your best|close/i.test(far) && far.endsWith(',0') && !p.errs.length, `${far} ${p.errs.join('|')}`);
        await p.context().close();
    })());
    await Promise.all(parts);

    // 8. every set, on a small phone in the app (the fullest panel there is); and the fruit game, which has no goals
    const every = async (name, opt) => {
        const p = await game(browser, name, Object.assign({ small: true, app: true }, opt));
        await end(p, 'full', 3000);
        await panel(p); await p.waitForTimeout(350);
        await p.evaluate(() => Promise.all(document.getElementById('gameover').getAnimations({ subtree: true }).filter(a => a.effect.getComputedTiming().endTime < 1e5).map(a => a.finished.catch(() => {}))));   // (it springs in: on a slow machine that takes longer)
        const r = await p.evaluate(() => ({ fits: (o => o.scrollHeight <= o.clientHeight)(document.getElementById('gameover')), button: shown('btn-restart'), gem: shown('go-gem'), goal: shown('go-next'), left: gems().length, meta: !!window.Meta }));
        const ms = await took(p);
        ok(`${opt.path ? 'the fruit game' : name}: finale and panel`, ms <= LONGEST + 200 && r.fits && r.button && r.gem && r.goal === r.meta && r.left === 0 && !p.errs.length && !p.bad.length, `${ms} ms ${JSON.stringify(r)} ${p.errs.concat(p.bad).join('|')}`);
        await p.context().close();
    };
    const jobs = SETS.map(s => [s, {}]).concat([['rocks', { path: '/' }]]);
    await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await every(...jobs.shift()); }));

    await browser.close();
    process.exit(ok.done() ? 1 : 0);
})();
