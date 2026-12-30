// The start of the game: every picture it shows is there and up to date; the first gems come before all that can wait;
// and the loading screen is there before any script and goes once the first screen is ready.
//   node tools/tests/start_test.js
const { chromium, BASE, checker } = require('./lib.js'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ok = checker(), ROOT = path.resolve(__dirname, '../..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function files() {
    const sums = JSON.parse(read('assets/webp.json')), old = [], sha = f => require('crypto').createHash('sha1').update(fs.readFileSync(path.join(ROOT, 'assets', f))).digest('hex').slice(0, 12);
    for (const png in sums) if (!fs.existsSync(path.join(ROOT, 'assets', png.replace('.png', '.webp'))) || (fs.existsSync(path.join(ROOT, 'assets', png)) && sha(png) !== sums[png])) old.push(png);
    ok(`all ${Object.keys(sums).length} small pictures are made from the newest originals (tools/make_webp.py)`, !old.length && Object.keys(sums).length > 250, old.join());
    const scripts = [...read('index.html').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]), gone = [];
    for (const f of ['index.html', ...scripts]) for (const m of read(f).matchAll(/(assets|vendor)\/[\w/.-]+\.(webp|png|jpg|mp3|wav|woff2|js)\b/g)) if (!fs.existsSync(path.join(ROOT, m[0]))) gone.push(`${f}: ${m[0]}`);
    ok('every picture, sound and script that the code names is there', !gone.length, gone.join());
    let said = '';
    try { execFileSync('python3', [path.join(ROOT, 'tools/make_gems_page.py'), 'check']); } catch (e) { said = String(e.stdout || e.message); }
    ok('gems/index.html is built from the newest index.html', !said, said);
    const far = ['index.html', 'gems/index.html'].filter(f => /(src|href)="https?:|url\(["']?https?:/.test(read(f)));
    ok('nothing on the two pages comes from another server', !far.length, far.join());
}

async function visit(browser, { storage = {}, url = '/gems/', routes = {}, calm = false, wait = 'load' } = {}) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion: calm ? 'reduce' : 'no-preference' });
    await ctx.addInitScript(storage => {
        if (localStorage.getItem('_test')) return;
        localStorage.setItem('_test', '1');
        for (const k in storage) localStorage.setItem('gemJar.' + k, typeof storage[k] === 'string' ? storage[k] : JSON.stringify(storage[k]));
    }, storage);
    const p = await ctx.newPage();
    p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('response', r => { if (r.status() >= 400) p.errs.push(`${r.status()} ${r.url()}`); });
    for (const r in routes) await p.route(r, routes[r]);
    await p.goto(BASE + url, { waitUntil: wait });
    return p;
}
const PLAYER = { profile: { xp: 4600, level: 2, tutorial: true, shown: ['daily', 'mine', 'gift'] }, best: '5200' };
const seen = id => { const e = document.getElementById(id); return !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.9; };

(async () => {
    files();
    const browser = await chromium.launch();
    await Promise.all([
        async () => {   // no script has come yet
            const p = await visit(browser, { routes: { '**/*.js*': () => {} }, wait: 'commit' });
            const there = await p.waitForFunction(() => { const i = document.querySelector('#boot img'); return i && i.complete && i.naturalWidth > 0 && i.getBoundingClientRect().width > 200; }, null, { timeout: 5000 }).then(() => true, () => false);
            const on = await p.evaluate(() => [[195, 340], [20, 20], [195, 800]].every(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest('#boot'); }));
            ok('before any script the loading screen is there, with the name of the game, and takes the taps', there && on, JSON.stringify({ there, on }));
        },
        async () => {   // a new player
            const p = await visit(browser);
            await p.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 3000 }).catch(() => {});
            const s = await p.evaluate(`(${() => { const seen = SEEN; return { boot: !!document.getElementById('boot'), name: seen('tut-logo'), hand: Meta.tutorialStep, menu: Meta.menuOpen }; }})()`.replace('SEEN', `(${seen})`));
            ok('a new player: the loading screen goes, and the name stands in the jar', !s.boot && s.name && s.hand === 1 && !s.menu, JSON.stringify(s));
            await p.waitForFunction(() => [...document.images].every(i => i.complete && (i.naturalWidth > 0 || !i.getAttribute('src'))), null, { timeout: 5000 }).catch(() => {});
            const t = await p.evaluate(() => {
                const end = performance.getEntriesByType('navigation')[0].loadEventStart, all = performance.getEntriesByType('resource').map(r => ({ n: r.name.replace(/.*\/assets\//, ''), at: r.startTime, done: r.responseEnd }));
                const early = all.filter(r => r.at < end), late = r => /^(fx\/(word|digit|burst|ring|star|heart|drop|sprinkle|jelly|lolli)|sfx|voice|music)/.test(r.n);
                return { gems: early.filter(r => r.n.startsWith('rocks/')).length, soon: early.filter(late).map(r => r.n), later: all.filter(r => r.at >= end).filter(late).length, empty: [...document.images].filter(i => i.getAttribute('src') && !i.naturalWidth).map(i => i.getAttribute('src')) };
            });
            ok('the twelve gems come first; words, sounds and what is behind closed panels wait for the first screen', t.gems === 12 && !t.soon.length && t.later > 20, JSON.stringify(t));
            ok('and then everything is loaded, before the first panel is opened', !t.empty.length, t.empty.join());
            ok('no errors, nothing missing', !p.errs.length, p.errs.join(' | '));
        },
        async () => {   // a player who comes back
            const p = await visit(browser, { storage: PLAYER });
            await p.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 3000 }).catch(() => {});
            const s = await p.evaluate(`(${() => { const seen = SEEN; return { boot: !!document.getElementById('boot'), name: seen('menu-logo'), menu: Meta.menuOpen }; }})()`.replace('SEEN', `(${seen})`));
            ok('a player who comes back: the loading screen goes, and the name stands on the menu', !s.boot && s.name && s.menu, JSON.stringify(s));
            const way = p.waitForNavigation({ waitUntil: 'commit' });
            await p.evaluate(() => goTo(location.pathname + '?skin=ocean'));
            await way; await p.waitForLoadState('domcontentloaded');
            ok('from mode to mode there is no loading screen', await p.evaluate(() => !document.getElementById('boot')));
            ok('no errors, nothing missing (menu, ocean)', !p.errs.length, p.errs.join(' | '));
        },
        async () => {   // a level was reached, and the game was closed before the card came
            let free, held = new Promise(r => { free = r; });
            const p = await visit(browser, { storage: { ...PLAYER, profile: { ...PLAYER.profile, xp: 9000, level: 1 } }, routes: { '**/rocks/12_diamond.webp': async r => { await held; await r.continue(); } }, wait: 'domcontentloaded' });
            await p.waitForTimeout(1200);
            const was = await p.evaluate(() => [!!document.getElementById('boot'), document.getElementById('levelup').classList.contains('show')]);
            free();
            const card = await p.waitForFunction(() => document.getElementById('levelup').classList.contains('show'), null, { timeout: 4000 }).then(() => true, () => false);
            ok('the level-up card waits until the loading screen has gone', was[0] && !was[1] && card && await p.evaluate(() => !document.getElementById('boot')), JSON.stringify([was, card]));
        },
        async () => {   // a game that was going on (a gem may lie over the line, Fever may run), opened again on a slow line
            let free, held = new Promise(r => { free = r; });
            const p = await visit(browser, { storage: PLAYER }), at = () => p.evaluate(() => [!!document.getElementById('boot'), Meta.menuOpen, engine.timing.timestamp]);
            await p.route('**/rocks/12_diamond.webp', async r => { await held; await r.continue(); });
            await p.reload({ waitUntil: 'domcontentloaded' });
            await p.waitForTimeout(1200);
            const was = await at();
            free();
            await p.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 4000 }).catch(() => {});
            await p.waitForTimeout(400);
            const then = await at();
            ok('a game that was going on waits behind the loading screen, and goes on when it has gone', was[0] && !was[1] && !was[2] && !then[0] && then[2] > 0, JSON.stringify([was, then]));
        },
        async () => {   // a picture that never comes
            const p = await visit(browser, { storage: PLAYER, routes: { '**/rocks/11_star_sapphire.webp': () => {} }, wait: 'domcontentloaded' }), t0 = Date.now();
            await p.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 8000 }).catch(() => {});
            const ms = Date.now() - t0;
            await p.touchscreen.tap(195, await p.evaluate(() => { const r = document.getElementById('menu-play').getBoundingClientRect(); return r.top + r.height / 2; }));
            ok('a picture that never comes does not keep the player out', ms > 2500 && ms < 6000 && await p.waitForFunction(() => !Meta.menuOpen, null, { timeout: 2000 }).then(() => true, () => false), `${ms} ms`);
        },
        async () => {   // less motion
            const p = await visit(browser, { storage: PLAYER, calm: true });
            await p.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 3000 }).catch(() => {});
            ok('for a player who wants less motion it only fades', await p.evaluate(`(${() => { const seen = SEEN; return !document.getElementById('boot') && seen('menu-logo'); }})()`.replace('SEEN', `(${seen})`)));
        },
        async () => {   // the fruit game
            const p = await visit(browser, { url: '/' });
            await p.waitForTimeout(500);
            ok('the fruit game starts, without a loading screen of its own', await p.evaluate(() => !document.getElementById('boot') && typeof engine !== 'undefined' && !document.documentElement.classList.contains('veiled')) && !p.errs.length, p.errs.join(' | '));
        }
    ].map(f => f().catch(e => ok('the test itself', false, e.message))));
    const fails = ok.done();
    await browser.close();
    process.exit(fails ? 1 : 0);
})();
