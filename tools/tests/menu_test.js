// The first minute of a new player, the home menu, the presents that open with the levels, and the level-up card.
//   node tools/tests/menu_test.js
const { chromium, BASE, checker, open } = require('./lib.js');
const ok = checker();
const SMALL = { width: 360, height: 560 };

// A page as a player finds it: with `storage` (keys without the "gemJar." in front), or with nothing at all: a new player.
// `app`: in the Android app, with ads that are ready and always watched to the end; `calm`: the phone asks for less motion;
// `off`: the browser keeps nothing
async function visit(browser, { storage = {}, size = null, query = '', app = false, calm = false, off = false } = {}) {
    const ctx = await browser.newContext({ viewport: size || { width: 412, height: 915 }, hasTouch: true, isMobile: true, reducedMotion: calm ? 'reduce' : 'no-preference' });
    if (off) await ctx.addInitScript(() => { for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new DOMException('off', 'SecurityError'); } }); });
    await ctx.addInitScript(storage => {
        try {
            if (localStorage.getItem('_test')) return;   // (what has been done since stays, in this page and the next)
            localStorage.setItem('_test', '1');
            for (const k in storage) localStorage.setItem('gemJar.' + k, typeof storage[k] === 'string' ? storage[k] : JSON.stringify(storage[k]));
        } catch (e) {}
    }, storage);
    if (app) await ctx.addInitScript(() => {
        window.watched = 0;
        window.AndroidApp = { isAdFree: () => false, rewardedReady: () => true, noAdsPrice: () => '', privacyOptionsRequired: () => false, buyNoAds() {}, showPrivacyOptions() {}, setBannerVisible() {},
            showFullscreenAd: () => setTimeout(() => window.onNativeAdDone(), 20), showRewardedAd: () => { watched++; setTimeout(() => window.onRewardedDone(true), 20); } };
    });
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
        await wait(p, () => !document.getElementById('boot') && up('lesson') && up('tut-show'));   // (the loading screen goes, and they fade in)
        const s = await p.evaluate(() => ({ menu: up('menu'), words: text('lesson'), hand: up('tut-show'), logo: up('tut-logo'), step: Meta.tutorialStep, panels: document.querySelectorAll('.overlay.show').length, over: clash(), row: [currentTier, nextTier, ...dropRow] }));
        ok(`${name} is in the jar at once, with the first gem in hand and a hand that shows how`, !s.menu && !s.panels && s.words && s.hand && s.logo && s.step === 1 && !s.over.length, JSON.stringify({ ...s, took: p.took }));
        const fits = await p.evaluate(() => { const j = board.getBoundingClientRect(); return ['lesson', 'tut-logo', 'tut-hand'].every(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.left >= j.left && r.right <= j.right && r.top >= j.top && r.bottom <= j.bottom; }) && (() => { const a = document.getElementById('lesson').getBoundingClientRect(), l = document.getElementById('tut-logo').getBoundingClientRect(), h = document.getElementById('tut-hand').getBoundingClientRect(); return a.bottom <= l.top + 1 && l.bottom <= h.top + 6; })(); });
        ok(`${name}: the words, the name and the hand fit into the jar, one under the other`, fits);

        // the first two drops with a finger, as fast as they come: nothing has to be waited for
        const from = await p.evaluate(() => engine.timing.timestamp), all = new Set(), look = async () => { (await p.evaluate(() => clash())).forEach(o => all.add(o)); };
        await finger(p, 150);
        await p.waitForTimeout(260);
        const gone = await p.evaluate(() => !up('tut-show') && !up('tut-logo') && !up('lesson'));
        const at = () => p.evaluate(() => { const g = gems()[0], j = board.getBoundingClientRect(), b = document.getElementById('tut-ring').getBoundingClientRect(); return { on: document.getElementById('tut-ring').classList.contains('on'), words: text('lesson'), x: g.position.x, y: g.position.y, rx: (b.left - j.left - board.clientLeft) / board.clientWidth * 450, ry: (b.top - j.top - board.clientTop) / board.clientHeight * GAME_HEIGHT }; });
        const right = s => s.on && /alike/.test(s.words) && Math.hypot(s.rx - s.x, s.ry - s.y) < 6;
        let s2 = await at();
        for (let i = 0; i < 30 && !right(s2); i++) { await p.waitForTimeout(100); s2 = await at(); }
        await look();
        ok(`${name}: the hand goes at the first touch; then the ring is on the gem that is like the one in hand`, gone && right(s2), JSON.stringify(s2));
        await finger(p, s2.x);
        const merged = await wait(p, () => gems().some(g => g.tier === 1), 8000), ms = await p.evaluate(() => engine.timing.timestamp) - from;
        ok(`${name}: the first merge within a few seconds`, merged && ms < 6000, `${(ms / 1000).toFixed(1)} s of the game's time after the first touch`);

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

    // ---- Skip, a page that is loaded again in the middle, and the row that is the same for everyone
    parts.push(async () => {
        const p = await visit(browser);
        const s = await p.evaluate(() => { const r = document.getElementById('tut-skip').getBoundingClientRect(); return { w: r.width, h: r.height, row: [currentTier, nextTier, ...dropRow].slice(0, 12).join('') }; });
        await p.locator('#tut-skip').click();
        const after = await p.evaluate(() => ({ step: Meta.tutorialStep, left: ['lesson', 'tut-show', 'tut-skip'].filter(up), row: dropRow.length, done: Meta.P.tutorial, held: holding }));
        ok('Skip: big enough, and one tap ends the lesson for good', s.w >= 44 && s.h >= 44 && s.row === '000123401234' && after.step === 0 && !after.row && after.done && after.held === null && await wait(p, () => !up('lesson') && !up('tut-show'), 1000), JSON.stringify([s, after]));
        await p.context().close();
        const q = await visit(browser);
        await finger(q, 150); await wait(q, () => gems().some(g => !g.isDropping));
        await q.evaluate(() => saveGame());
        await q.go();
        const r = await q.evaluate(() => ({ step: Meta.tutorialStep, gems: gems().length, row: dropRow.length, xp: Meta.P.xp }));
        ok('the page loaded again in the middle of the lesson: the game goes on, without it', r.step === 0 && r.gems === 1 && !r.row && !q.errs.length, JSON.stringify(r));
        await q.context().close();
    });

    // ---- a level that is reached while the menu is open: a quest claimed there, a mission's reward that is paid as the page opens
    parts.push(async () => {
        const profile = { tutorial: true, level: 8, xp: 201200, seen: 99 };   // (100 XP before level 9: meta.js xpFor)
        const card = p => wait(p, () => document.getElementById('levelup').classList.contains('show') && Meta.menuOpen && !document.querySelector('#quests.show'), 4000);
        const p = await visit(browser, { storage: { profile } });
        await wait(p, () => !document.getElementById('boot'));
        const near = await p.evaluate(() => { const s = Meta.quests.list[0]; s.have = s.q.n; return Meta.xpFor(9) - Meta.P.xp; });
        await p.locator('#tile-quests').click();
        await p.locator('#quest-list .pill.green').first().click();
        const level = await p.evaluate(() => Meta.P.level);
        await p.locator('#btn-close-quests').click();
        ok('a quest claimed on the menu brings a level: its card comes as the quests are closed', near === 100 && level === 9 && await card(p) && !p.errs.length, `${near} XP, level ${level} ${p.errs.join('|')}`);
        await p.context().close();
        const q = await visit(browser, { storage: { profile, missions: { v: 1, sets: 3, step: 1, due: { xp: 900, zaps: 1 }, list: [] } } });
        ok('a mission\'s reward paid as the page opens brings a level: its card comes on the menu', await card(q) && await q.evaluate(() => Meta.P.level) === 9 && !q.errs.length, q.errs.join('|'));
        await q.context().close();
    });

    // ---- the line is explained when the pile first comes near it, once, and only to a player who had the lesson
    parts.push(async () => {
        const out = [];
        for (const line of [true, undefined]) {
            const p = await visit(browser, { storage: { profile: { tutorial: true, level: 2, xp: 5000, seen: 9, ...(line ? { line } : {}) } } });
            out.push(await p.evaluate(async () => {
                Meta.openMenu(); document.getElementById('menu-play').click();
                const said = [], was = showToast, drop = async () => { dropFruit(); await new Promise(r => setTimeout(r, 700)); }, told = () => said.filter(s => /line/.test(s)).length;
                window.showToast = s => { said.push(s); was(s); };
                await drop();
                const before = told();
                for (let i = 0; i < 6; i++) { const g = spawnItem(60, 600 - i * 74, 3 + i % 2, false); g.isDropping = false; Body.setStatic(g, true); }
                for (let i = 0; i < 9 && !told(); i++) await drop();   // (a drop that brings the Rainbow gem has its own words: then it is the next one)
                await drop(); await drop();
                return [before, told()].join();
            }));
            await p.context().close();
        }
        ok('the line is explained when the pile first comes near it, once; a player from before is not told', out[0] === '0,1' && out[1] === '0,0', out.join(' | '));
    });

    // ---- a player who comes back: one tap from playing, whatever waits; and the way from the menu to the jar is short
    for (const size of [null, SMALL]) parts.push(async () => {
        const name = size ? 'back on a small phone' : 'back again';
        const p = await visit(browser, { size, storage: { profile: { tutorial: true, level: 12, xp: 400000, seen: 0 }, best: '18470', skin: 'rocks' } });
        await p.waitForTimeout(1500);   // (long enough for anything that would open by itself)
        const s = await p.evaluate(() => {
            const shown = [...document.querySelectorAll('#menu button')].filter(b => b.offsetParent && getComputedStyle(b).visibility !== 'hidden'), box = e => e.getBoundingClientRect(), play = box(document.getElementById('menu-play'));
            const inside = shown.every(b => { const r = box(b); return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1; });
            const over = []; shown.forEach((a, i) => shown.slice(i + 1).forEach(b => { const A = box(a), B = box(b); if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 9 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 9) over.push(a.id + ' over ' + b.id); }));   // (Play breathes, by some 6 px)
            const covered = shown.filter(b => { const r = box(b), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !e || !b.contains(e); }).map(b => b.id);
            return { covered, menu: up('menu'), panels: document.querySelectorAll('.overlay.show').length, over, inside, small: shown.filter(b => box(b).width < 44 || box(b).height < 44).map(b => b.id), play: play.width / innerWidth, goal: text('menu-goal-text'), presents: document.querySelectorAll('.wrapped').length, shown: Meta.P.shown.length, app: getComputedStyle(document.getElementById('app')).visibility, gift: text('side-gift-sub'), cut: [...document.querySelectorAll('.menu-tile small, .menu-side small')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent) };
        });
        ok(`${name}: the menu, no panel in front of it, everything in its place and big enough for a finger`, s.menu && !s.panels && s.inside && !s.over.length && !s.covered.length && !s.small.length && s.play > 0.5 && !s.cut.length, JSON.stringify(s));
        ok(`${name}: one next thing to do; what was open before the update is no news; the gift calls from its place`, s.goal.length > 3 && !s.presents && s.shown === 8 && s.gift === 'Day 1' && s.app === 'hidden');
        const play = await p.locator('#menu-play').boundingBox(), t = Date.now();
        await p.touchscreen.tap(play.x + play.width / 2, play.y + play.height / 2);
        await p.waitForTimeout(60);
        await finger(p, 200);
        const dropped = await wait(p, () => gems().length === 1 && !Meta.menuOpen, 1500);
        const took = Date.now() - t;
        ok(`${name}: one tap, and the first gem falls; the menu is gone in 0.3 s`, dropped && await wait(p, () => document.getElementById('menu').style.display === 'none' && +getComputedStyle(document.getElementById('app')).opacity > 0.99, 600) && !p.errs.length, `${took} ms from Play to the drop ${p.errs.join('|')}`);
        await p.context().close();
    });

    // ---- what the first levels open: presents, one at a time, in their places, each once
    parts.push(async () => {
        const p = await visit(browser, { storage: { profile: { tutorial: true, level: 1, xp: 0, seen: 9, shown: [] }, best: '900' } });
        const order = await p.evaluate(async () => {
            const seen = [], sleep = ms => new Promise(r => setTimeout(r, ms));
            document.getElementById('menu-play').click();
            Meta.addXP(Meta.xpFor(3) + 10);
            emitGame('gameOver', 'full', 100);
            const home = document.getElementById('btn-go-home').classList.contains('has-present');
            document.getElementById('levelup').classList.remove('show');
            newGame(); Meta.openMenu();
            const first = [...document.querySelectorAll('#menu .wrapped')].map(e => e.id);
            for (let i = 0; i < 130 && Meta.P.shown.length < 5; i++) { await sleep(100); document.getElementById('levelup').classList.remove('show'); const w = [...document.querySelectorAll('#menu .wrapped')].map(e => e.id).join(); if (seen[seen.length - 1] !== w) seen.push(w); }
            return { home, first, steps: seen.map(s => s ? s.split(',').length : 0), shown: Meta.P.shown, kept: JSON.parse(localStorage.getItem('gemJar.profile')).shown.length };
        });
        ok('levels 2 and 3 in the first game: Home shows a present, and five open one after the other', order.home && order.first.length === 5 && order.steps.join() === '5,4,3,2,1,0' && order.kept === 5, JSON.stringify(order));
        const again = await p.evaluate(() => { document.getElementById('menu-play').click(); Meta.openMenu(); return document.querySelectorAll('#menu .wrapped').length; });
        const jar = await p.evaluate(async () => {   // Undo at level 5, beside the jar
            document.getElementById('menu-play').click();
            Meta.addXP(Meta.xpFor(5) - Meta.P.xp + 10);
            const u = document.getElementById('btn-undo'), before = u.classList.contains('wrapped'), said = [], was = showToast;
            window.showToast = s => { said.push(s); was(s); };
            for (let i = 0; i < 14 && !Meta.P.shown.includes('undo'); i++) { await new Promise(r => setTimeout(r, 700)); dropFruit(); }   // (first the level's own words, and the missions' card)
            return { before, after: u.classList.contains('wrapped'), says: said.filter(s => /^Undo/.test(s)).join(), shown: Meta.P.shown.includes('undo') };
        });
        ok('they open once; the Undo booster is a present beside the jar', !again && jar.before && !jar.after && jar.says === 'Undo: it takes back your last drop' && jar.shown && !p.errs.length, JSON.stringify(jar) + p.errs.join('|'));
        await p.context().close();
    });

    // ---- the level-up card: after a game or on the menu, never over the big words of a game; a tap anywhere, at any time, goes on
    for (const size of [null, SMALL]) parts.push(async () => {
        const name = size ? 'the level card on a small phone' : 'the level card';
        const p = await visit(browser, { size, storage: { profile: { tutorial: true, level: 9, xp: 206000, seen: 99 }, best: '18470' } });
        const card = () => p.evaluate(() => { const c = document.getElementById('levelup'), b = c.querySelector('.lu-card').getBoundingClientRect(); return { on: c.classList.contains('show') && !c.classList.contains('out'), fits: !b.height || (b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth), says: document.getElementById('lu-level').getAttribute('aria-label'), title: text('lu-rank'), got: [...document.querySelectorAll('#lu-rewards > span:not(.lucky)')].map(s => s.textContent).join(), ad: up('lu-double') }; });
        await p.evaluate(() => { document.getElementById('menu-play').click(); score = 5000; window.zapsWere = zaps; Meta.addXP(Meta.xpFor(12) - Meta.P.xp + 10); window.zapsAre = zaps; gameOver('full'); });
        await wait(p, () => document.getElementById('levelup').classList.contains('show'), 9000);
        await p.waitForTimeout(1500);
        const a = await card();
        ok(`${name}: the number, the new title and what it brought, all on the page; no ad on the web`, a.on && a.fits && a.says === 'Level 12' && a.title === 'New title: Rock Hound' && a.got === '×5,×1,Sunset colours' && !a.ad, JSON.stringify(a));
        await p.touchscreen.tap(30, 30);
        const gone = await wait(p, () => !document.getElementById('levelup').classList.contains('show'), 600), flew = await p.evaluate(() => document.querySelectorAll('.flies').length);
        await p.waitForTimeout(800);
        const left = await p.evaluate(() => ({ flies: document.querySelectorAll('.flies').length, zaps: zaps === zapsAre && zapsAre >= zapsWere + 5, panel: up('btn-restart') }));
        ok(`${name}: one tap anywhere and it is gone; the rewards fly to their places and are there once`, gone && flew === 3 + (await p.evaluate(() => document.querySelectorAll('#lu-rewards .lucky').length)) && !left.flies && left.zaps && left.panel, JSON.stringify([flew, left]));
        // a hasty player: a tap before anything has dropped in
        await p.evaluate(() => { newGame(); Meta.addXP(Meta.xpFor(13) - Meta.P.xp + 10); Meta.openMenu(); });
        await wait(p, () => document.getElementById('levelup').classList.contains('show'), 2000);
        await p.waitForTimeout(340);
        await p.touchscreen.tap(200, 300);
        ok(`${name}: on the menu too, and at once if the player likes`, await wait(p, () => !document.getElementById('levelup').classList.contains('show') && Meta.menuOpen, 500) && !(await card()).on && !p.errs.length, p.errs.join('|'));
        await p.context().close();
    });
    parts.push(async () => {
        const p = await visit(browser, { storage: { profile: { tutorial: true, level: 3, xp: 14000, seen: 99 } } });
        const r = await p.evaluate(async () => {
            const words = [], was = FX.banner, sleep = ms => new Promise(r => setTimeout(r, ms));
            FX.banner = (w, ...a) => { words.push(w); return was(w, ...a); };
            document.getElementById('menu-play').click();
            emitGame('fever', true);
            Meta.addXP(Meta.xpFor(5) - Meta.P.xp + 10);
            await sleep(900);
            const early = words.length, level = Meta.P.level;
            for (let i = 0; i < 40 && !words.length; i++) await sleep(200);
            return { early, level, words, says: document.getElementById('toast').textContent, card: document.getElementById('levelup').classList.contains('show') };
        });
        ok('a level in the middle of a game: counted at once, its words wait for Fever\'s; two levels are one message, and no card', !r.early && r.level === 5 && r.words.join() === 'word_levelup' && /^Level 5! \+\d Zaps$/.test(r.says) && !r.card, JSON.stringify(r));
        await p.context().close();
    });

    // ---- the panels: each comes in front of the menu, a tap beside it closes it, and every press is one tick
    parts.push(async () => {
        const p = await visit(browser, { size: SMALL, storage: { profile: { tutorial: true, level: 12, xp: 400000, seen: 99 }, best: '900' } });
        await p.waitForTimeout(400);
        await p.evaluate(() => { window.ticks = 0; const was = Haptics.play; Haptics.play = (n, ...a) => { if (n === 'tap') ticks++; return was(n, ...a); }; });
        const tap = async sel => { const b = await p.locator(sel).boundingBox(); await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
        const out = [];
        for (const [button, id] of [['#menu-settings', 'settings'], ['#tile-quests', 'quests'], ['#side-wheel', 'wheel'], ['#side-gift', 'gift'], ['#tile-gems', 'collection']]) {
            await p.evaluate(() => { ticks = 0; });
            await tap(button);
            await wait(p, id => { const o = document.getElementById(id); return +getComputedStyle(o).opacity === 1 && o.getAnimations({ subtree: true }).every(a => a.effect.target !== o.querySelector('.panel') || a.playState === 'finished'); }, 2000, id);
            const s = await p.evaluate(id => { const o = document.getElementById(id), r = o.querySelector('.btn-close').getBoundingClientRect(); return { on: o.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) && +getComputedStyle(o).opacity === 1, fits: o.scrollHeight <= o.clientHeight + 1, small: [...o.querySelectorAll('button, a')].map(b => b.closest('.gb-door') ? b.closest('.set-card') : b).filter(b => b.offsetParent && (b.offsetWidth < 44 || b.offsetHeight < 44)).length, ticks }; }, id);
            await p.touchscreen.tap(180, 8);
            const closed = await wait(p, id => { const o = document.getElementById(id); return !o.classList.contains('show') && getComputedStyle(o).display === 'none' && Meta.menuOpen; }, 500, id);
            if (!(s.on && s.fits && !s.small && s.ticks === 1 && closed)) out.push(`${id} ${JSON.stringify(s)} ${closed}`);
        }
        ok('settings, quests, wheel, gift and collection: in front of the menu, all on a small phone, one tick a press, closed by a tap beside them', !out.length && !p.errs.length, out.join(' ') + p.errs.join('|'));
        await tap('#side-wheel'); await p.waitForTimeout(300); await tap('#btn-spin'); await p.waitForTimeout(200);
        await p.touchscreen.tap(180, 8); await p.waitForTimeout(200);
        ok('...but not the wheel while it turns', await p.evaluate(() => Bonus.spinning && document.getElementById('wheel').classList.contains('show')));
        await p.context().close();
    });

    // ---- in the Android app: the offers have their places, an ad comes only when the player asks for it
    parts.push(async () => {
        const p = await visit(browser, { app: true, size: SMALL, storage: { profile: { tutorial: true, level: 13, xp: 470000, seen: 99 }, best: '18470' } });
        await p.waitForTimeout(600);
        const s = await p.evaluate(() => { const r = ['menu-boost', 'menu-settings', 'menu-play', 'tile-gems'].map(id => document.getElementById(id).getBoundingClientRect()), a = document.querySelector('.menu-profile').getBoundingClientRect(); return { boost: up('menu-boost') && r[0].left >= a.right && r[0].right <= r[1].left + 1, inside: r.every(b => b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight), name: document.getElementById('menu-xp-text').scrollWidth <= document.getElementById('menu-xp-text').clientWidth + 1 }; });
        await p.evaluate(() => { Meta.addXP(Meta.xpFor(15) - Meta.P.xp + 10); window.had = zaps; Meta.showLevelCard(); });
        await p.waitForTimeout(900);
        const d = await p.locator('#lu-double').boundingBox();
        await p.touchscreen.tap(d.x + d.width / 2, d.y + d.height / 2); await p.waitForTimeout(200);
        await p.touchscreen.tap(d.x + d.width / 2, d.y + d.height / 2); await p.waitForTimeout(200);
        const two = await p.evaluate(() => ({ more: zaps - had, says: document.querySelector('#lu-rewards > span').textContent, watched, still: document.getElementById('levelup').classList.contains('show') && !document.getElementById('levelup').classList.contains('out') }));
        await p.touchscreen.tap(180, 20);
        const gone = await wait(p, () => !document.getElementById('levelup').classList.contains('show'), 600);
        ok('in the app: 2x XP has its place at the top; Double is given once, for one ad, and a tap beside it goes on without one', s.boost && s.inside && s.name && two.more === 3 && two.says === '×6' && two.watched === 1 && two.still && gone && !p.errs.length, JSON.stringify([s, two, gone]) + p.errs.join('|'));
        await p.context().close();
    });

    // ---- a phone that asks for less motion, and a browser that keeps nothing: the same things happen
    for (const how of ['calm', 'off']) parts.push(async () => {
        const p = await visit(browser, { [how]: true });
        await wait(p, () => up('lesson'));
        const s = await p.evaluate(async () => {
            const sleep = ms => new Promise(r => setTimeout(r, ms)), start = { menu: up('menu'), step: Meta.tutorialStep, words: text('lesson') };
            dropFruit(); document.getElementById('tut-skip').click();
            Meta.addXP(Meta.xpFor(2) + 10); score = 5000; gameOver('full');
            for (let i = 0; i < 60 && !document.getElementById('levelup').classList.contains('show'); i++) await sleep(100);
            await sleep(400);
            const card = up('levelup') && text('lu-level').includes('2');
            document.getElementById('lu-collect').click(); await sleep(300);
            const home = document.getElementById('btn-go-home').classList.contains('has-present');
            newGame(); Meta.openMenu();
            for (let i = 0; i < 80 && Meta.P.shown.length < 3; i++) await sleep(100);
            const menu = up('menu') && up('menu-play'), said = text('menu-toast');
            document.getElementById('menu-play').click(); await sleep(300);
            return { start, card, home, menu, said, shown: Meta.P.shown.join(), jar: !Meta.menuOpen && !up('menu') };
        });
        ok(how === 'calm' ? 'less motion: all of it works' : 'with storage off: all of it works', !s.start.menu && s.start.step === 1 && s.start.words && s.card && s.home && s.menu && /^Daily Gift/.test(s.said) && s.shown === 'daily,mine,gift' && s.jar && !p.errs.length, JSON.stringify(s) + p.errs.join('|'));
        await p.context().close();
    });

    await Promise.all([1, 2, 3, 4].map(async () => { while (parts.length) await parts.shift()(); }));   // (four pages at a time)
    await browser.close();
    process.exit(ok.done() ? 1 : 0);
})();
