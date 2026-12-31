// What is in front of the game holds it: nothing falls and no time runs behind a panel or the menu, however it got
// there (a second finger, a new game begun behind it, the last moments of a game), and it always goes on afterwards.
// And a booster is only armed when there is something to use it on.   node tools/tests/panels_test.js
const { chromium, open, checker } = require('./lib.js');
const ok = checker();
const tools = page => page.evaluate(() => {
    window.$ = id => document.getElementById(id);
    window.wait = ms => new Promise(f => setTimeout(f, ms));
    window.drops = 0; onGame('drop', () => { drops++; });
    window.finger = (type, id, x = 0.5, to = $('board')) => { const r = $('board').getBoundingClientRect(); to.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: r.left + r.width * x, clientY: r.top + r.height * 0.6 })); };
    window.tap = (x = 0.5) => { finger('pointerdown', 1, x); finger('pointerup', 1, x); };
    window.moves = async (ms = 250) => { const t = engine.timing.timestamp; await wait(ms); return engine.timing.timestamp > t; };   // does the game go on?
});

async function fingers(browser) {
    const p = await open(browser, 'rocks');
    await tools(p);
    let r = await p.evaluate(async () => {
        finger('pointerdown', 1); $('btn-settings').click(); await wait(60);
        finger('pointerup', 1); const behind = drops, still = !(await moves());
        $('btn-close-settings').click(); await wait(60); tap(); return { behind, still, after: drops, goes: await moves() };
    });
    ok('one finger holds a gem, another opens the settings: letting go drops nothing behind them', r.behind === 0 && r.still, JSON.stringify(r));
    ok('...and once they are closed the next tap drops one', r.after === 1 && r.goes, JSON.stringify(r));
    r = await p.evaluate(async () => { finger('pointerdown', 1); Meta.openMenu(); finger('pointerup', 1); const behind = drops - 1; $('menu-play').click(); await wait(60); tap(); return { behind, after: drops - 1 }; });
    ok('the same with the menu', r.behind === 0 && r.after === 1, JSON.stringify(r));
    await p.context().close();
}

async function newGames(browser) {
    const p = await open(browser, 'rocks');
    await tools(p);
    let r = await p.evaluate(async () => { Meta.openMenu(); $('menu-settings').click(); await wait(50); $('btn-new-game').click(); const behind = await moves(); $('menu-play').click(); return { behind, goes: await moves() }; });
    ok('Restart in the settings over the menu: the new game waits behind the menu', !r.behind, JSON.stringify(r));
    ok('...and goes on with Play', r.goes, JSON.stringify(r));
    r = await p.evaluate(async () => { const says = () => $('menu-play-sub').textContent; score = 5000; Meta.openMenu(); const was = says(); $('menu-settings').click(); await wait(50); $('btn-new-game').click(); const now = says(); $('menu-play').click(); return { was, now }; });
    ok('...and the menu does not speak of the old game any more', /5,000/.test(r.was) && !r.now, JSON.stringify(r));
    r = await p.evaluate(async () => {
        const seen = async gear => { $(gear).click(); await wait(50); const s = ['btn-home', 'btn-new-game'].filter(id => $(id).offsetParent).join(' '); $('btn-close-settings').click(); return s; };
        const game = await seen('btn-settings'); score = 0; Meta.openMenu(); const menu = await seen('menu-settings'); score = 5000; const waiting = await seen('menu-settings'); score = 0; $('menu-play').click();
        return { game, menu, waiting };
    });
    ok('the settings over the menu offer no Home, and Restart only with a game to start again', r.game === 'btn-home btn-new-game' && r.menu === '' && r.waiting === 'btn-new-game', JSON.stringify(r));
    // the level-up card can come up while an ad is on the screen, just before the next game begins
    r = await p.evaluate(async () => { Meta.addXP(Meta.xpFor(Meta.P.level + 1) - Meta.P.xp + 1); Meta.showLevelCard(); newGame(); const behind = await moves(400); $('lu-collect').click(); await wait(700); return { behind, goes: await moves() }; });   // (the card is still there for a moment, and its rewards fly)
    ok('a new game that begins behind the level-up card waits for it, and goes on once it is collected', !r.behind && r.goes, JSON.stringify(r));
    // the last moments of a game
    r = await p.evaluate(async () => {
        const out = {};
        put(100, 600, 3); put(300, 600, 2); gameOver('full'); await wait(60); $('btn-settings').click(); out.settings = $('settings').classList.contains('show');
        $('lvl-chip').click(); out.menu = Meta.menuOpen;
        if (out.settings) $('btn-close-settings').click(); if (out.menu) $('menu-play').click();
        for (let i = 0; i < 40 && !overAt; i++) await wait(100);
        await wait(300); $('btn-restart').click(); await wait(100); tap(); out.next = !isGameOver && await moves(); return out;
    });
    ok('the settings and the menu do not open while the finale runs: the end panel would come over them', !r.settings && !r.menu, JSON.stringify(r));
    ok('...and Play Again goes on', r.next, JSON.stringify(r));
    await p.context().close();
}

async function boosters(browser) {
    const p = await open(browser, 'rocks', { storage: { zaps: '5', stars: '5', undos: '5' } });
    await tools(p);
    let r = await p.evaluate(async () => { newGame(); const out = []; for (const [b, armed] of [[zapBtn, () => zapArmed], [starBtn, () => starArmed]]) { b.click(); out.push(armed()); } await wait(60); tap(); return { armed: out, says: toastEl.textContent, drops, zaps, stars }; });
    ok('a Zap or a Star is not armed over an empty jar, and the next tap drops a gem', !r.armed.includes(true) && r.drops === 1 && r.zaps === 5 && r.stars === 5, JSON.stringify(r));
    r = await p.evaluate(async () => { await wait(500); zapBtn.click(); const armed = zapArmed; undoBtn.click(); await wait(60); const empty = gems().length === 0, was = drops; tap(); const after = zapArmed; tap(0.4); return { armed, empty, after, drops: drops - was }; });
    ok('armed, and Undo empties the jar: a tap puts the Zap back, and the next one drops a gem', r.armed && r.empty && !r.after && r.drops === 1, JSON.stringify(r));
    r = await p.evaluate(async () => { await wait(700); const g = gems()[0], b = $('board').getBoundingClientRect(); zapBtn.click(); const armed = zapArmed; const at = { bubbles: true, pointerId: 5, pointerType: 'touch', clientX: b.left + g.position.x / GAME_WIDTH * b.width, clientY: b.top + g.position.y / GAME_HEIGHT * b.height }; $('board').dispatchEvent(new PointerEvent('pointerdown', at)); return { armed, left: gems().length, zaps, zapArmed }; });
    ok('with a gem in the jar the Zap works as ever', r.armed && r.left === 0 && r.zaps === 4 && !r.zapArmed, JSON.stringify(r));
    await p.context().close();
}

async function rushClock(browser) {
    const p = await open(browser, 'rocks', { query: '?rush' });
    await tools(p);
    const r = await p.evaluate(async () => { tap(); await wait(300); const from = Meta.rushLeft, t = performance.now(); while (performance.now() - t < 3000); await wait(150); return { from, to: Meta.rushLeft }; });
    ok('Gem Rush: three seconds in which the phone did something else are not taken from the player', r.from < 90000 && r.from - r.to < 800, JSON.stringify(r));
    await p.context().close();
}

// In the app: the jar is full, a level was reached, and Keep Going is tapped at once. Its ad takes longer than the level-up
// card waits, so the card is there when the game goes on.
async function goingOn(browser) {
    const p = await open({ newContext: async o => { const ctx = await browser.newContext(o); await ctx.addInitScript(() => {
        window.AndroidApp = { isAdFree: () => false, rewardedReady: () => true, noAdsPrice: () => '', privacyOptionsRequired: () => false, buyNoAds() {}, showPrivacyOptions() {}, setBannerVisible() {},
            showFullscreenAd: () => setTimeout(() => window.onNativeAdDone(), 20), showRewardedAd: () => setTimeout(() => window.onRewardedDone(true), 2600) };
    }); return ctx; } }, 'rocks');
    await tools(p);
    const r = await p.evaluate(async () => {
        const out = {};
        Meta.addXP(Meta.xpFor(Meta.P.level + 1) - Meta.P.xp + 1);
        put(100, 740, 3); put(300, 740, 2); gameOver('full');
        for (let i = 0; i < 60 && !overAt; i++) await wait(100);
        await wait(300); $('btn-revive').click();
        for (let i = 0; i < 60 && isGameOver; i++) await wait(100);
        out.card = $('levelup').classList.contains('show'); out.behind = await moves();
        await wait(300); $('levelup').click(); await wait(500);
        out.goes = await moves(); tap(); out.drops = drops; return out;
    });
    ok('Keep Going with the level-up card in front: the game waits for the card and goes on once it is closed', r.card && !r.behind && r.goes && r.drops === 1, JSON.stringify(r));
    // an ad of which the app never says that it is over: the player is not stuck
    const lost = await p.evaluate(async () => {
        const out = { said: [] }, clock = performance.now.bind(performance);
        AndroidApp.showRewardedAd = AndroidApp.showFullscreenAd = () => {};
        for (const show of [done => Ads.showRewarded(done), done => Ads.showInterstitial(done)]) {
            performance.now = clock;
            let said = 'nothing'; show(w => { said = w; });
            await wait(50); tap(); await wait(2200); out.early = out.early || !Ads.isShowing();   // (a finger while the ad comes: nothing)
            performance.now = () => clock() + 9000; tap(); await wait(2200);
            out.said.push(String(said)); out.goes = await moves() && !Ads.isShowing();
        }
        performance.now = clock; const was = drops; tap(); out.drops = drops - was; return out;
    });
    ok('an ad that never ends: a finger on the page, and the game goes on without the reward', !lost.early && lost.goes && lost.said.join() === 'false,undefined' && lost.drops === 1, JSON.stringify(lost));
    await p.context().close();
}

async function turned(browser) {
    const p = await open(browser, 'rocks');
    const where = () => { const c = document.querySelector('.fx-over').style; return [c.left, c.top, c.width, c.height].join(); };
    await p.evaluate(() => { Runner.stop(runner); FX.punch(1); });
    await p.setViewportSize({ width: 360, height: 560 });
    await p.waitForTimeout(900);
    const now = await p.evaluate(where);
    await p.evaluate(() => window.dispatchEvent(new Event('resize')));
    const right = await p.evaluate(where);
    ok('a phone turned while the jar shakes: the effects are in their place afterwards', now === right, `${now} for ${right}`);
    await p.context().close();
}

(async () => {
    const browser = await chromium.launch();
    await Promise.all([fingers, newGames, boosters, rushClock, goingOn, turned].map(job => job(browser).catch(e => ok(`${job.name} ran`, false, e.message.split('\n')[0]))));
    const fails = ok.done();
    await browser.close();
    process.exit(fails ? 1 : 0);
})();
