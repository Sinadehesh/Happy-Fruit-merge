// Saved progress: a game that is opened again is the game that was left, broken values never keep the game from
// starting, and nothing is lost or given twice when storage is full or switched off, in a second tab, after Back,
// or on the next day.   node tools/tests/saves_test.js
const { chromium, open, checker } = require('./lib.js');
const ok = checker();
const ready = async page => { await page.waitForFunction(() => typeof engine !== 'undefined' && document.readyState === 'complete', null, { timeout: 20000 }); await page.waitForTimeout(150); };
const again = async page => { await page.reload(); await ready(page); };
const helpers = page => page.evaluate(() => {
    window.gems = () => Composite.allBodies(engine.world).filter(x => x.tier !== undefined);
    window.put = (x, y, t) => { const g = spawnItem(x, y, t, false); g.isDropping = false; return g; };
    window.run = n => { for (let i = 0; i < n; i++) Engine.update(engine, 1000 / 60); };
    window.heard = []; const play = Sound.play; Sound.play = (n, ...a) => { heard.push(n); return play(n, ...a); };
});
const errors = (page, what) => ok(`${what}: no errors`, !page.errs.length, page.errs.join(' | '));

// ---------- the game that was left ----------
async function comesBack(browser) {
    const p = await open(browser, 'rocks', { storage: { best: '1000' } });
    // a best score that this game has beaten already is not beaten once more
    let r = await p.evaluate(() => { Runner.stop(runner); score = 2000; put(100, 610, 3); put(170, 610, 3); run(90); saveGame(); return { best: bestScore, startBest }; });
    ok('a game beats the best score', r.best > 1000 && r.startBest === 1000, JSON.stringify(r));
    await again(p); await helpers(p);
    r = await p.evaluate(async () => { const at = startBest; put(300, 610, 3); put(370, 610, 3); run(90); await new Promise(f => setTimeout(f, 700)); return { at, sounds: heard.filter(n => n === 'newBest').length }; });
    ok('opened again: it is still measured with the best from before it', r.at === 1000, `startBest ${r.at}`);
    ok('opened again: "new best" does not sound a second time', r.sounds === 0, `${r.sounds} times`);
    // Fever goes on from the first moment, and is no new one for the quest that counts them
    await p.evaluate(() => { const q = Meta.quests; q.list[0] = { d: 'easy', q: { k: 'fever', n: 5 }, have: 0, claimed: false, swapped: false, told: false }; startFever(); saveGame(); });
    const had = await p.evaluate(() => ({ quest: Meta.quests.list[0].have, fever }));
    await p.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { window.feverThen = fever; saveGame(); }); });
    await again(p);
    r = await p.evaluate(() => ({ then: window.feverThen, quest: Meta.quests.list[0].have, look: document.body.classList.contains('fever') }));
    ok('a game that is opened in Fever is in Fever before its pictures and songs are there', r.then > 0 && r.look, JSON.stringify(r));
    ok('...and the quest "Start Fever" does not count it again', had.quest === 1 && r.quest === 1, `${had.quest}, then ${r.quest}`);
    errors(p, 'opened again');
    await p.context().close();
}

// A gem that is still growing when the jar is noted for Undo or saved is as big as it was, not full size in the wall
async function stillGrowing(browser) {
    const p = await open(browser, 'rocks');
    const r = await p.evaluate(() => {
        Runner.stop(runner); clearJar();
        const size = () => gems().map(g => +g.currentRadius.toFixed(1)).join(), wall = () => Math.max(...gems().map(g => Math.max(...g.vertices.map(v => v.x)))) - GAME_WIDTH;
        put(GAME_WIDTH - 49, 590, 3); put(GAME_WIDTH - 129, 590, 3);   // (so near that they become one)
        let n = 0; while (gems().length > 1 && n++ < 200) run(1);
        const [g] = gems(); Matter.Body.setPosition(g, { x: GAME_WIDTH - g.currentRadius - 1, y: 560 });
        const was = size(), full = g.targetRadius; lastDrop = snapshot(); saveGame(); const saved = localStorage.getItem(SAVE_KEY);
        undoLastDrop(); const undone = size(), inWall = wall();
        clearJar(); localStorage.setItem(SAVE_KEY, saved); loadGame(); const back = size();
        run(90); return { was, full, undone, inWall, back, grown: size() };
    });
    ok('Undo: a gem that was growing goes on from its size', +r.was < r.full && r.undone === r.was && r.inWall < 1, JSON.stringify(r));
    ok('a saved game: the same, and it grows to its full size', r.back === r.was && +r.grown === r.full, JSON.stringify(r));
    await p.context().close();
}

// ---------- values that make no sense, in every key at once ----------
const ODD = ['', 'null', '5', '"x"', '{', '[]', '{}', '[null]', 'true', '-1e999',
    '{"v":1,"items":[null,5,[1],[2,null,3],[99,10,10],[1,"a",2],{},[3,200,500,"z"],[4,120,560,0]],"score":"x","best":[],"fever":"y","feverFrom":{},"rainbow":[1],"small":[null,[0],[8,-4]],"cinders":[null,[1]],"lava":["x"],"lavaHigh":"x","orbits":[null,[1]],"swirl":["x"],"made":[null,"q"],"list":[null,{"d":"easy"}],"period":1,"level":"seven","xp":null,"theme":5,"seen":{},"opened":"all","stars":["a",null],"music":77,"last":4,"day":"x"}',
    '{"v":1,"items":{"0":1},"level":-4,"xp":{},"quests":[],"list":{"0":5},"made":{"1":2},"opened":[],"stars":9,"music":"loud","streak":"x","date":12}'];
async function brokenValues(browser, skin, odd) {
    const p = await open(browser, skin);
    for (const v of odd) {
        await p.evaluate(([v, skin]) => {
            const more = ['profile', 'unlock', 'daily', 'zaps', 'stars', 'undos', 'quests', 'wheel', 'gift', 'audio', 'vibe', 'mine', 'missions', 'best', 'best.rush', 'best.daily', `best.set.${skin}`, `found.${skin}`, 'save.rocks', 'save.rocks.swirl', 'save.daily', 'carriedOver'].map(k => 'gemJar.' + k);
            for (const k of new Set([...Object.keys(localStorage), ...more])) localStorage.setItem(k, k === 'gemJar.skin' ? skin : k === 'gemJar.unlock' ? v.startsWith('{"v"') ? v.replace('{', '{"all":true,') : v : v);
            Storage.prototype.setItem = () => {};   // (what the page writes when it goes would mend it)
        }, [v, skin]);
        p.errs.length = 0;
        await p.reload();
        const there = await p.waitForFunction(() => typeof engine !== 'undefined' && !!window.Meta && !!window.Bonus && document.readyState === 'complete', null, { timeout: 5000 }).then(() => true, () => false);
        const r = there ? await p.evaluate(async () => {
            const wait = ms => new Promise(f => setTimeout(f, ms));
            await wait(250);
            if (Meta.menuOpen) document.getElementById('menu-play').click();
            document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show'));
            let drops = 0; onGame('drop', () => { drops++; });
            Meta.renderQuests(); Meta.addXP(10); Meta.refreshMenu();
            dropFruit(); await wait(300); saveGame();
            const text = document.body.innerText.match(/.*\b(NaN|undefined|null|Infinity)\b.*/);
            return { drops: drops === 1, text: text && text[0], numbers: [score, bestScore, zaps, stars, undos, Meta.P.xp, Meta.P.level].every(Number.isFinite) };
        }) : null;
        ok(`${skin}: every key is ${v.length > 24 ? v.slice(0, 20) + '...' : v || 'empty'}: the game starts and plays`, there && r.drops && r.numbers && !r.text && !p.errs.length, there ? (r.drops && r.numbers && !r.text ? '' : JSON.stringify(r)) + p.errs.join(' | ') : 'it does not start: ' + p.errs.join(' | '));
    }
    await p.context().close();
}

// ---------- storage that is full, or switched off ----------
async function noStorage(browser, how) {
    const p = await open({ newContext: async o => {
        const c = await browser.newContext(o);
        await c.addInitScript(how => {
            if (how === 'off') Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('no', 'SecurityError'); } });
            else window.addEventListener('DOMContentLoaded', () => { Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }; });
        }, how);
        return c;
    } }, 'rocks', { storage: { gift: null, wheel: null } });
    const r = await p.evaluate(async () => {
        const wait = ms => new Promise(f => setTimeout(f, ms)), $ = id => document.getElementById(id);
        Meta.P.level = Math.max(Meta.P.level, 10);
        const gifts = [], spins = [];
        for (let i = 0; i < 3; i++) {
            Meta.openMenu(); $('side-gift').click(); const xp = [zaps, stars, undos, Meta.P.xp].join(); if ($('gift-collect').style.display !== 'none') $('gift-collect').click(); gifts.push([zaps, stars, undos, Meta.P.xp].join() !== xp);
            $('btn-close-gift').click(); $('menu-play').click(); await wait(60);
        }
        Meta.openMenu(); await wait(1200);
        return { gifts, popsUp: $('gift').classList.contains('show') };
    });
    ok(`storage ${how}: the Daily Gift is given once`, r.gifts.join() === 'true,false,false', r.gifts.join());
    ok(`storage ${how}: and does not come up again`, !r.popsUp);
    errors(p, `storage ${how}`);
    await p.context().close();
}

// ---------- two tabs, Back, the next day ----------
const hide = (page, on) => page.evaluate(on => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => on ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange', { bubbles: true })); }, on);
const kept = page => page.evaluate(() => ({ score: JSON.parse(localStorage.getItem(SAVE_KEY)).score, zaps: +localStorage.getItem('gemJar.zaps'), xp: JSON.parse(localStorage.getItem('gemJar.profile')).xp }));
async function twoTabs(browser) {
    const a = await open(browser, 'rocks', { storage: { zaps: '3' } });
    await a.evaluate(() => { score = 111; saveGame(); window.first = true; });
    await hide(a, true);
    const [b] = await Promise.all([a.context().waitForEvent('page'), a.evaluate(() => { window.open(location.href); })]);
    await ready(b);
    const want = await b.evaluate(() => { score = 7777; addZaps(5); Meta.addXP(5000); saveGame(); return { score, zaps, xp: Meta.P.xp }; });
    await a.waitForTimeout(1500);
    let r = await kept(b);
    ok('two tabs: the one out of sight does not write its old game over the new one', JSON.stringify(r) === JSON.stringify(want), `${JSON.stringify(r)} for ${JSON.stringify(want)}`);
    await hide(b, true);
    await Promise.all([a.waitForFunction(() => !window.first && typeof engine !== 'undefined' && !!window.Meta, null, { timeout: 6000 }).catch(() => {}), hide(a, false).catch(() => {})]);
    r = await a.evaluate(() => ({ score, zaps, xp: Meta.P.xp }));
    ok('two tabs: back in the first one, it goes on with what was played in the other', JSON.stringify(r) === JSON.stringify(want), `${JSON.stringify(r)} for ${JSON.stringify(want)}`);
    await b.close();
    await a.context().close();
}
async function goesBack(browser) {
    const p = await open(browser, 'rocks', { storage: { zaps: '3' } });
    await p.evaluate(() => { score = 111; saveGame(); });
    // meanwhile another page has saved more; then Back brings up this one as it was
    const save = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); d.score = 8888; localStorage.setItem(SAVE_KEY, JSON.stringify(d)); localStorage.setItem('gemJar.zaps', '44'); window.first = true; return true; });
    await Promise.all([p.waitForFunction(() => !window.first && typeof engine !== 'undefined' && !!window.Meta, null, { timeout: 4000 }).catch(() => {}),
        p.evaluate(() => { document.documentElement.classList.add('veiled'); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); }).catch(() => {})]);
    await p.waitForTimeout(300);
    const r = await p.evaluate(() => ({ score, zaps, veiled: document.documentElement.classList.contains('veiled') }));
    ok('Back to a page the browser has kept: it shows what is saved, not what it knew', save && r.score === 8888 && r.zaps === 44 && !r.veiled, JSON.stringify(r));
    await p.context().close();
}
async function nextDay(browser) {
    const p = await open(browser, 'rocks');
    await p.evaluate(() => { score = 4321; put(200, 600, 2); saveGame(); localStorage.setItem('gemJar.daily', JSON.stringify({ lastDone: TODAY, streak: 4, total: 4 })); Meta.openMenu(); });
    ok('the menu says that today\'s challenge is done', /Done/.test(await p.evaluate(() => document.querySelector('#tile-daily small').textContent)));
    await p.evaluate(() => {
        document.getElementById('menu-play').click(); window.first = true;
        const Real = Date, more = 24 * 3600000;   // (the next day has begun)
        window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + more); } static now() { return Real.now() + more; } };
        Meta.openMenu();
    });
    const fresh = await p.waitForFunction(() => !window.first && typeof engine !== 'undefined' && !!window.Meta, null, { timeout: 4000 }).then(() => true, () => false);
    await p.waitForTimeout(300);
    const r = await p.evaluate(() => ({ menu: Meta.menuOpen, score }));
    ok('left open past midnight: the menu begins anew with the new day, and the game is still there', fresh && r.menu && r.score === 4321, `${fresh} ${JSON.stringify(r)}`);
    await p.context().close();
}

(async () => {
    const browser = await chromium.launch();
    const jobs = [comesBack, stillGrowing, b => noStorage(b, 'full'), b => noStorage(b, 'off'), twoTabs, goesBack, nextDay,
        b => brokenValues(b, 'rocks', ODD), b => brokenValues(b, 'atoms', ODD.slice(-3)), b => brokenValues(b, 'volcano', ODD.slice(-2)), b => brokenValues(b, 'royal', ODD.slice(-2))];
    await Promise.all([1, 2, 3].map(async () => { for (let job; (job = jobs.shift());) await job(browser).catch(e => ok(`${job.name || 'a check'} ran`, false, e.message.split('\n')[0])); }));
    const fails = ok.done();
    await browser.close();
    process.exit(fails ? 1 : 0);
})();
