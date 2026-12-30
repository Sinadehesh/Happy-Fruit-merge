// A new game in the same page (game.js newGame) is the same as one after a page load. For every set, and for the modes
// that start again in the page: a messy game, a new one started over it in the middle, another mess and another start.
// Then every variable of the game (top level of game.js, and inside the other files) is compared with a page that was
// really loaded, and the same drops are played in both: the same score, the same gems in the same places. Then fifty
// new games in a row, which must not leave a body, an element, a listener or a timer behind.
//   node tools/tests/restart_test.js            all of them
//   node tools/tests/restart_test.js volcano    one set (or: rush, daily, mine, fruit)
// To be sure that no variable of game.js is only right by luck, all of them are spoilt before the new game starts.
// A variable that differs is one that newGame, or a file's own onGame('restart'), forgets. If it belongs to the player
// or to the page and not to one game, it goes into KEEP below.
// What only decorates (sparks, the worlds, the hand) throws dice too, more of them on a slow page than on a quick one. So
// the drops have dice of their own here, and before every step of the physics the others are thrown anew: only what the
// game itself draws counts.
const { chromium, devices } = require('playwright');
const { BASE, checker } = require('./lib.js');
const fs = require('fs'), path = require('path'), ROOT = path.resolve(__dirname, '../..');
const ok = checker(), only = process.argv[2] || '';

const KEEP = {
    game: ['gameNo', 'overTimers', 'clockAt', 'outdated', 'toastUntil'],   // which game of the page it is, the timers of the last panel (all called off), when the last frame came, whether another tab has the game by now, until when a message is up
    // (what only decorates has dice of its own: where a spark flies differs from game to game; that none of the last game are left is checked below)
    fx: ['last', 'sea', 'trailCanvas', 'trailCtx', 'dice', 'arts', 'waves', 'flashArt', 'placedAt', 'notesAt', 'notesUp', 'goalX', 'effects', 'bits', 'flights'], meta: ['last', 'loudUntil'],
    // (meta's loudUntil: until when a big word is up, by the page's clock)
    hand: ['spots', 'was', 'speed', 'lean', 'hops', 'drawn'],   // (last: when the last frame came; sea: its ripples carry the time they began)
    haptics: ['busyUntil', 'busyPriority'], sound: ['ac', 'sfxBus', 'mixBus', 'desk', 'hurry'],   // (the sound is unlocked by the first tap)
    // the scenery stays from game to game: how long it has been moving, its golden picture (painted a moment after the page has come), timers;
    // and its light, which comes up again softly after the end of a game (where it goes to is compared: lightsGoal, fearGoal)
    worlds: ['t', 'last', 'nth', 'again', 'golden', 'gildSoon', 'goldJar', 'lights', 'fear', 'view'],
    // the drawing of the gems: dice of its own, the pictures it has made so far and the canvas it draws on, its clock
    gems: ['dice', 'game', 'kits', 'waiting', 'palettes', 'clock', 'last', 'canvas', 'ctx', 'strips', 'glintIn', 'rayArts', 'star', 'streaks'],
    page: ['lvl-num']   // (the level on the menu's chip, which these modes do not show)
};
// ...and those of game.js that are the player's: right after a restart too, but not to be spoilt
const PLAYERS = ['bestScore', 'zaps', 'stars', 'undos', 'bombUrl'];

// ---------- the page with a clock and dice of its own, so that two games can be the same to the last bit ----------
function clockAndDice() {
    const pair = () => {
        let seed = 1;
        const roll = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
        roll.from = n => { seed = n >>> 0; };
        return roll;
    };
    Math.random = pair(); window.dropRoll = pair();   // (dropRoll: the game's dropRandom, see doctored)
    window.dice = n => { Math.random.from(n); dropRoll.from(n); };
    // the browser's own mouse lies in the corner of the page and may be reported at any time: it is not a player's
    ['pointermove', 'pointerover', 'mousemove'].forEach(k => window.addEventListener(k, e => { if (e.isTrusted) e.stopImmediatePropagation(); }, true));
    // time only goes on in tick(): one frame each, with the timers that are due
    let now = 1200, id = 1, frames = [];
    const timers = new Map(), day = Date.now();
    Object.defineProperty(performance, 'now', { value: () => now });
    Date.now = () => day + now;
    window.setTimeout = (fn, ms = 0, ...a) => { timers.set(id, { at: now + (+ms || 0), fn, a }); return id++; };
    window.setInterval = (fn, ms = 0, ...a) => { timers.set(id, { at: now + ms, fn, a, every: Math.max(1, ms) }); return id++; };
    window.clearTimeout = window.clearInterval = i => { timers.delete(i); };
    window.requestAnimationFrame = fn => { frames.push([id, fn]); return id++; };
    window.cancelAnimationFrame = i => { frames = frames.filter(f => f[0] !== i); };
    window.tick = n => {
        for (let i = 0; i < n; i++) {
            now += 16.6875;   // (a number without rounding, so that the clock reads the same early and late)
            for (const [k, t] of [...timers].filter(([, t]) => t.at <= now).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])) {
                if (!timers.has(k)) continue;
                if (t.every) t.at += t.every; else timers.delete(k);
                t.fn(...t.a);
            }
            const f = frames; frames = [];
            f.forEach(([, fn]) => fn(now));
        }
    };
    // the beat of a set with a beat (0.6 s, with no music) goes on from game to game: two games to compare start at the same point of it
    window.onTheBar = () => { now = Math.ceil(now / 600) * 600; };
    // nothing needs to be drawn, only counted
    window.blind = () => ['drawImage', 'fill', 'stroke', 'fillRect', 'clearRect', 'fillText', 'strokeText', 'strokeRect'].forEach(k => { CanvasRenderingContext2D.prototype[k] = () => {}; });
    window.counts = () => ({ timers: timers.size, frames: frames.length, listeners: window.listening,
        elements: document.querySelectorAll('*').length - document.querySelectorAll('#gameover *').length });   // (the panel after a game is filled anew each time)
    window.listening = 0;
    const add = EventTarget.prototype.addEventListener, take = EventTarget.prototype.removeEventListener;
    EventTarget.prototype.addEventListener = function (...a) { window.listening++; return add.apply(this, a); };
    EventTarget.prototype.removeEventListener = function (...a) { window.listening--; return take.apply(this, a); };
    window.peek = {};
}

// the names of the variables of a file: `let` at the given depth, and lists, maps and records kept in a `const`
function namesOf(src, indent) {
    const names = [];
    const pad = ' '.repeat(indent), code = src.split('\n').filter(l => l.startsWith(pad) && l[indent] !== ' ');
    for (const line of code) {
        const m = line.slice(indent).match(/^let (.+)$/);
        if (m) {
            let depth = 0, quote = '', part = '';
            const parts = [];
            for (let i = 0; i < m[1].length; i++) {
                const c = m[1][i];
                if (quote) { if (c === quote) quote = ''; } else if (c === "'" || c === '"' || c === '`') quote = c;
                else if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) depth--;
                else if (c === ';' && !depth) break;
                if (c === ',' && !depth && !quote) { parts.push(part); part = ''; } else part += c;
            }
            parts.push(part);
            parts.forEach(p => { const n = p.trim().match(/^[A-Za-z_$][\w$]*/); if (n) names.push(n[0]); });
        }
        const c = line.slice(indent).match(/^const ([\w$]+) = (\[\]|\{\}|new (Map|Set|WeakMap|Array)\b)/) || line.slice(indent).match(/^const ([a-z][\w$]*) = \{ /);
        if (c) names.push(c[1]);
    }
    return names;
}
const FILES = fs.readdirSync(ROOT).filter(f => f.endsWith('.js'));
const NAMES = {};
function doctored(f) {   // the file as the page gets it: with a way to look inside each of its parts, and the dice thrown anew where the first gems are drawn
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (f === 'game.js') {
        NAMES.game = namesOf(src, 0);
        const own = src.replace(/^(const dropRandom = .*: )Math\.random;/m, '$1dropRoll;').replace(/^let currentTier = /m, 'dice(77); $&');
        if (!/: dropRoll;/.test(own) || !/dice\(77\)/.test(own)) throw new Error('game.js draws its gems in another way now: change doctored() here');
        return own;
    }
    // a file may have several parts: FX and Hand and the others of fx.js; a part without a name has the file's
    return src.replace(/^(?:const (\w+) = )?\(\(\) => \{$/gm, (line, name, at) => {
        const part = (name || f.replace('.js', '')).toLowerCase();
        NAMES[part] = namesOf(src.slice(at, src.indexOf('\n})();', at)), 4);
        return `${line} window.peek.${part} = n => eval(n);`;
    });
}
const SOURCES = Object.fromEntries(FILES.map(f => [f, doctored(f)]));

// ---------- on the page: a messy game, the drops that are compared, and all there is to know about the game ----------
function helpers([NAMES, hands]) {
    blind();
    window.gems = () => Composite.allBodies(engine.world).filter(b => b.tier !== undefined);
    const update = Engine.update;
    let step = 0;
    Engine.update = (...a) => { Math.random.from(++step); return update(...a); };
    window.spoil = () => {
        for (const n of NAMES.game) {
            if (hands.includes(n) || (n === 'fever' && !FEVER) || (n === 'rainbowTold' && !RAINBOW)) continue;   // (these two are not in every mode)
            const v = (0, eval)(n);
            if (typeof v === 'number') (0, eval)(`${n} = ${Number.isFinite(v) ? v + 3.5 : 3.5}`);
            else if (typeof v === 'boolean') (0, eval)(`${n} = ${!v}`);
            else if (typeof v === 'string') (0, eval)(`${n} = 'spoilt'`);
        }
        if (RAINBOW) rainbow.now = rainbow.next = true;
        if (FEVER) { fever = 200; feverLook(); }   // (Fever is running, in its last two seconds)
    };
    if (RAINBOW) RAINBOW.odds = 7;   // (many of them, so that the few drops that are compared have some)
    window.mess = (seed, n) => {
        dice(seed);
        for (let i = 0; i < n && !isGameOver; i++) {
            const at = { pointerId: 1, pointerType: 'touch', isPrimary: true, bubbles: true, clientY: 500, clientX: 30 + Math.random() * 350 };
            playArea.dispatchEvent(new PointerEvent('pointerdown', at));
            tick(6 + Math.floor(Math.random() * 14));
            if (i === n - 1) break;   // (the last one is still being held)
            playArea.dispatchEvent(new PointerEvent('pointerup', at));
            tick(6 + Math.floor(Math.random() * 26));
        }
    };
    // the same drops every time
    window.same = n => {
        dice(4242); step = 0;
        let rainbows = 0;
        for (let i = 0; i < n && !isGameOver; i++) {
            if (i === 8 && FEVER) startFever();
            if (rainbow.now) rainbows++;
            dropX = clampX(40 + (i * 131 + 57) % 370, currentTier); tick(3); Math.random.from(9000 + i); dropFruit(); tick(34);
        }
        const g = gems().map(b => `${b.tier}@${b.position.x.toFixed(6)},${b.position.y.toFixed(6)}`);
        return { score, gems: g.length, rainbows, state: JSON.stringify([score, combo, currentTier, nextTier, rainbow, rainbows, feverLeft(), g]) };
    };
    const seen = v => {   // anything as a string; bodies and elements by what they are
        const inside = new Set();
        return JSON.stringify(v, function (k, x) {
            if (typeof x === 'function') return 'fn';
            if (typeof x === 'number' && !Number.isFinite(x)) return String(x);
            if (!x || typeof x !== 'object') return x === undefined ? 'undefined' : x;
            if (x instanceof Node) return `<${x.nodeName} ${x.id}>`;
            if (x.type === 'body' && x.vertices) return `gem ${x.id} ${x.tier}`;
            if (x instanceof Map) return ['map', ...x.entries()];
            if (x instanceof Set) return ['set', ...x];
            if (x instanceof CanvasRenderingContext2D) return 'ctx';
            if (inside.has(x)) return 'again';
            inside.add(x);
            return x;
        });
    };
    window.dump = () => {
        const out = {};
        for (const f in NAMES) for (const n of NAMES[f]) {
            if (f !== 'game' && !peek[f]) continue;
            let v; try { v = f === 'game' ? (0, eval)(n) : peek[f](n); } catch (e) { v = 'none'; }
            out[`${f}.${n}`] = seen(v);
        }
        if (typeof feverLeft === 'function') out['fever'] = seen([feverLeft(), document.body.className]);
        const t = engine.timing;
        out['matter'] = seen([t.timestamp, t.timeScale, engine.pairs.list.length, Object.keys(engine.pairs.table).length, Matter.Common._nextId, engine.gravity.x, engine.gravity.y]);
        out['bodies'] = seen(Composite.allBodies(engine.world).map(b => [b.label, b.tier, b.position.x, b.position.y, b.velocity.x, b.velocity.y, b.angle, b.touched, b.isStatic]));
        out['ground'] = seen([ground, leftWall, rightWall].map(b => [b.position, b.positionPrev, b.bounds, b.vertices.map(p => [p.x, p.y])]));
        out['tickScore'] = seen([!!tickScore.crowned]);
        if (DAILY || MINE) out['dropRandom'] = seen(dropRandom.getState());
        // what is on the screen: every element's classes, style and text, or that it is hidden
        // (the missions' card and lines keep their last words while they are faded out; the hand's line and the jar's shade fade and sway)
        document.querySelectorAll('body, #app, #app *:not(canvas), #gameover, #settings, #menu').forEach(el => {
            const faded = el.closest('#mission-card:not(.mi-on), #mission-say:not(.mi-on), #mission-prize:not(.mi-on)');
            if ((faded && faded !== el) || el.matches('[id^="drop-guide"], .jar-shade')) return;
            const at = el.id || `${el.parentNode.id || el.parentNode.className || ''}>${el.nodeName}${[...el.parentNode.children].filter(c => c.nodeName === el.nodeName).indexOf(el)}`;
            const own = [...el.childNodes].filter(c => c.nodeType === 3).map(c => c.data.trim()).join('');
            out[`page.${at}`] = faded || (el !== document.body && !el.offsetParent && getComputedStyle(el).position !== 'fixed') ? 'hidden'
                : `${[...el.classList].sort().join(' ')} | ${(el.getAttribute('style') || '').replace(/--near: 0;/, '').replace(/\s+/g, ' ').trim()} | ${own}`;
        });
        return out;
    };
}

async function load(ctx, query, storage, path = '/gems/') {
    const page = await ctx.newPage();
    page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
    await page.addInitScript(clockAndDice);
    await page.addInitScript(st => { localStorage.clear(); for (const k in st) localStorage.setItem(k, st[k]); sessionStorage.setItem('gemJar.session', '1'); }, storage);
    await page.route('**/*.js*', r => { const f = new URL(r.request().url()).pathname.split('/').pop(); return SOURCES[f] ? r.fulfill({ contentType: 'text/javascript', body: SOURCES[f] }) : r.continue(); });
    await page.goto(BASE + path + query, { waitUntil: 'load' });
    await page.evaluate(helpers, [NAMES, [...KEEP.game, ...PLAYERS]]);
    return page;
}

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function storageFor(skin, game = 'gemJar') {
    const st = {
        profile: { tutorial: true, level: 30, xp: 900000, seen: 99 }, gift: { last: today(), day: 1, streak: 1 }, unlock: { opened: 5, made: [], all: true },
        mine: { stars: Array(20).fill(3), seen: 21 }, skin, undos: '3', zaps: '2', stars: '2', best: '900', audio: { sfx: false, music: -1, voice: false }
    };
    return Object.fromEntries(Object.entries(st).map(([k, v]) => [`${game}.${k}`, typeof v === 'string' ? v : JSON.stringify(v)]));
}

async function check(browser, name, skin, query = '', path = '/gems/') {
    const ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
    const B = await load(ctx, query, storageFor(skin, path === '/' ? 'happyFruitMerge' : 'gemJar'), path);
    const DROPS = 16;
    // a messy game, left in the middle with a finger down, boosters armed; then one played (or put) to its end
    const b = await B.evaluate(([n, stage]) => {
        const menu = document.getElementById('menu-play'); if (menu && menu.offsetParent) menu.click();
        tick(30);
        mess(5, 40);
        if (!stage) { zapArmed = true; zapUI(); }
        newGame();
        tick(1);
        mess(9, 14);
        if (!isGameOver) gameOver(RUSH ? 'time' : 'full');
        tick(130);
        const storage = { ...localStorage };
        spoil();
        onTheBar();
        dice(77);
        newGame();
        tick(2);
        const after = dump(), played = same(n);
        return { storage, after, played, end: dump() };
    }, [DROPS, query.includes('mine')]);
    // the same player, the page really loaded
    const A = await load(ctx, query, b.storage, path);
    const a = await A.evaluate(n => {
        const menu = document.getElementById('menu-play'); if (menu && menu.offsetParent) menu.click();
        tick(2);
        const after = dump(), played = same(n);
        return { after, played, end: dump() };
    }, DROPS);
    const keep = new Set(Object.entries(KEEP).flatMap(([f, l]) => l.map(n => `${f}.${n}`)));
    const differ = (x, y) => [...new Set([...Object.keys(x), ...Object.keys(y)])].filter(k => !keep.has(k) && x[k] !== y[k])
        .map(k => {   // (a long one from where it differs)
            const p = String(x[k]), q = String(y[k]);
            let i = 0; while (i < p.length && p[i] === q[i]) i++;
            i = Math.max(0, p.length > 90 || q.length > 90 ? i - 30 : 0);
            return `${k}: ${i ? '...' : ''}${p.slice(i, i + 90)} | in the page: ${i ? '...' : ''}${q.slice(i, i + 90)}`;
        });
    const d1 = differ(a.after, b.after), d2 = differ(a.end, b.end);
    ok(`${name}: all of the game is as after a page load (${Object.keys(a.after).length} things)`, d1.length === 0, d1.slice(0, 12).join('\n       '));
    ok(`${name}: the same drops give the same score and gems`, a.played.state === b.played.state && a.played.gems > 2, `${a.played.score} points, ${a.played.gems} gems, ${a.played.rainbows} Rainbow | in the page: ${b.played.score}, ${b.played.gems}, ${b.played.rainbows}`);
    ok(`${name}: ...and all else is the same after them`, d2.length === 0, d2.slice(0, 12).join('\n       '));
    ok(`${name}: no script errors`, A.errs.length + B.errs.length === 0, [...A.errs, ...B.errs].join(', '));
    await ctx.close();
}

// fifty games in a row, each with a few drops and some over: nothing is left behind
async function fifty(browser, name, skin, query = '') {
    const ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
    const p = await load(ctx, query, storageFor(skin));
    const r = await p.evaluate(() => {
        const menu = document.getElementById('menu-play'); if (menu && menu.offsetParent) menu.click();
        const count = () => ({ ...counts(), bodies: Composite.allBodies(engine.world).length, pairs: Object.keys(engine.pairs.table).length, handlers: Object.values(gameEvents).reduce((n, l) => n + l.length, 0) });
        const one = i => { same(4); if (i % 3 === 0) { gameOver(RUSH ? 'time' : 'full'); tick(20); } playAgain(); };
        one(0); one(1); tick(200);
        const before = count();
        for (let i = 0; i < 50; i++) one(i);
        tick(200);
        return { before, after: count() };
    });
    ok(`${name}: fifty new games leave nothing behind`, JSON.stringify(r.before) === JSON.stringify(r.after), JSON.stringify(r.before) + (JSON.stringify(r.before) === JSON.stringify(r.after) ? '' : ' then ' + JSON.stringify(r.after)));
    ok(`${name}: no script errors in fifty`, p.errs.length === 0, p.errs.join(', '));
    await ctx.close();
}

(async () => {
    const browser = await chromium.launch();
    const SETS = ['rocks', 'crystal', 'ocean', 'royal', 'cosmic', 'volcano', 'pixel', 'odd', 'cyber', 'neon', 'pets', 'atoms'];
    const jobs = [
        ...SETS.map(s => [s, () => check(browser, s, s)]),
        ['rush', () => check(browser, 'Gem Rush', 'rocks', '?rush')], ['daily', () => check(browser, 'Daily Challenge', 'rocks', '?daily')], ['mine', () => check(browser, 'Gem Mine 7', 'rocks', '?mine=7')],
        ['fruit', () => check(browser, 'the fruit game', '', '', '/')],
        ['volcano', () => fifty(browser, 'volcano', 'volcano')], ['rush', () => fifty(browser, 'Gem Rush', 'atoms', '?rush')], ['mine', () => fifty(browser, 'Gem Mine 4', 'pets', '?mine=4')]
    ].filter(j => !only || j[0] === only);
    await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) { const [name, job] = jobs.shift(); try { await job(); } catch (e) { ok(`${name}: the test itself ran`, false, e.message.split('\n')[0]); } } }));
    await browser.close();
    process.exit(ok.done() ? 1 : 0);
})();
