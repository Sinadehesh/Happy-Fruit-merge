// Shared by the tests in this folder: opens the game in a headless browser as a player who has every set open,
// and puts a few helpers on the page.   (node, with Playwright. The tests serve the copy of the game they are in by
// themselves; BASE=https://... tests a game that is served somewhere else, such as the live one)
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE || serve();
function serve() {
    const http = require('http'), fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '../..');
    const kinds = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', webp: 'image/webp',
        mp3: 'audio/mpeg', wav: 'audio/wav', json: 'application/json', txt: 'text/plain', woff2: 'font/woff2', ttf: 'font/ttf' };
    const server = http.createServer((req, res) => {
        let file = path.join(root, path.normalize(decodeURIComponent(req.url.split('?')[0])));
        if (file.endsWith('/')) file += 'index.html';
        if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
        fs.readFile(file, (err, data) => {
            if (err) { res.writeHead(404); res.end(); return; }
            res.writeHead(200, { 'Content-Type': kinds[file.split('.').pop()] || 'application/octet-stream', 'Content-Length': data.length, 'Cache-Control': 'no-store' });
            res.end(data);
        });
    }).listen(0);
    server.unref();   // (it does not keep a finished test running)
    return `http://localhost:${server.address().port}`;
}
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// a page of the gem game with `skin` picked. opt: { query: '?rush', storage: { key: value } (more localStorage,
// keys without the "gemJar." in front), sound: true, scale: 1, setup: { swirl: {...} } (changes to the skin's rules),
// path: '/' (the fruit game at the root in place of the gem game) }
async function open(browser, skin = 'atoms', opt = {}) {
    const ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: opt.scale || 1 });
    await ctx.addInitScript(([skin, day, storage, sound, setup]) => {
        if (setup) {   // change the picked set's rules before the game reads them
            let gs;
            Object.defineProperty(window, 'GAME_SETUP', { configurable: true, get: () => gs, set: val => {
                (val.skins || []).forEach(s => { if (s.id === skin) for (const k in setup) { if (setup[k] === null) delete s[k]; else s[k] = typeof s[k] === 'object' && typeof setup[k] === 'object' ? Object.assign({}, s[k], setup[k]) : setup[k]; } });
                gs = val; } });
        }
        try {
            if (sessionStorage.getItem('_test')) return;   // (a reload keeps what the test has done)
            localStorage.clear();
            const put = (k, v) => localStorage.setItem('gemJar.' + k, typeof v === 'string' ? v : JSON.stringify(v));
            put('profile', { tutorial: true, level: 30, xp: 900000, seen: 99 });
            put('gift', { last: day, day: 1, streak: 1 });
            put('unlock', { opened: 5, made: [], all: true });
            put('mine', { stars: Array(20).fill(3), seen: 21 });
            put('skin', skin); put('undos', '3');
            put('audio', { sfx: !!sound, music: -1, voice: false });
            ['waterTold', 'floatTold', 'told.erupt', 'told.twins', 'told.call', 'told.wave', 'told.rubber', 'told.blocks', 'told.wires', 'told.beat', 'told.seats',
                'told.heat', 'told.glitch', 'told.lava', 'told.clash', 'told.rainbow', 'told.fever'].forEach(k => put(k, '9'));
            for (const k in storage || {}) { if (storage[k] === null) localStorage.removeItem('gemJar.' + k); else put(k, storage[k]); }
            sessionStorage.setItem('gemJar.session', '1'); sessionStorage.setItem('_test', '1');
        } catch (e) {}
    }, [skin, today(), opt.storage || null, !!opt.sound, opt.setup || null]);
    const page = await ctx.newPage();
    page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
    page.bad = []; page.on('response', r => { if (r.status() >= 400) page.bad.push(r.status() + ' ' + r.url().split('/').slice(-2).join('/')); });
    await page.goto(BASE + (opt.path || '/gems/') + (opt.query || ''));
    await page.waitForFunction(() => typeof engine !== 'undefined', null, { timeout: 20000 });
    await page.waitForTimeout(700);
    await play(page);
    await helpers(page);
    if (!opt.rainbow) await page.evaluate(() => { if (RAINBOW) RAINBOW.odds = 0; });   // (no Rainbow gem comes by chance, unless a test asks for them)
    return page;
}
// past the menu, into the game
async function play(page) {
    await page.evaluate(() => { const m = document.getElementById('menu-play'); if (m && m.offsetParent) m.click(); });
    await page.waitForTimeout(400);
}
// helpers on the page: run(n) steps the game n steps, gems() the items, clearJar(), put(x, y, level index) an item
// in the jar, at(dx, dy, level index) the same from the middle of the round jar, far(a, b), mid(g)
async function helpers(page) {
    await page.evaluate(() => {
        window.run = n => { for (let i = 0; i < n; i++) Engine.update(engine, 1000 / 60); };
        window.gems = () => Composite.allBodies(engine.world).filter(x => x.tier !== undefined);
        window.clearJar = () => { gems().forEach(x => Composite.remove(engine.world, x)); isGameOver = false; dangerTimer = 0; combo = 0; setFever(0); rainbow.now = rainbow.next = false; document.getElementById('gameover').classList.remove('show'); };
        window.put = (x, y, t) => { const g = spawnItem(x, y, t, false); g.isDropping = false; return g; };
        window.far = (a, b) => Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y);
        if (typeof SWIRL !== 'undefined' && SWIRL) {
            window.at = (dx, dy, t) => put(SWIRL.x + dx, SWIRL.y + dy, t);
            window.mid = g => Math.hypot(g.position.x - SWIRL.x, g.position.y - SWIRL.y);
        }
        window.snd = []; const sp = Sound.play; Sound.play = (n, ...a) => { window.snd.push(n); return sp(n, ...a); };
    });
}
// PASS / FAIL lines, and how many failed
function checker() {
    let fails = 0;
    const ok = (label, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'} ${label}${extra ? ' | ' + extra : ''}`); };
    ok.done = () => { console.log(fails ? `${fails} FAILED` : 'ALL PASS'); return fails; };
    return ok;
}
module.exports = { chromium, BASE, open, play, helpers, checker };
