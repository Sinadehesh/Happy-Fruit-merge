// A monkey at the game: taps, drags, two fingers, every button, panel and mode, the phone turned, put away and picked up
// again, the page closed and opened, in every set, for many games. It looks for what must never happen: an error, a
// number that is none, a gem outside the jar, a score that is not the one shown, a game that goes on behind a panel, a
// drop that is lost or counted twice, a game that does not come back as it was, and a player who is stuck.
//   node tools/tests/monkey_test.js                 the same short run every time (about a minute)
//   node tools/tests/monkey_test.js 10              ten minutes, with other seeds
//   node tools/tests/monkey_test.js 1 4711 cyber    one minute from seed 4711, only the starts with "cyber" in their name
// All of it comes from the seed: the page has a clock of its own, which runs only when the monkey lets time pass, and its
// own random numbers. A failure says which start, which seed and what the monkey did last.
const { chromium, open, checker } = require('./lib.js');
const [MINUTES, SEED, ONLY] = [+(process.argv[2] || 0), +(process.argv[3] || 0), process.argv[4] || ''];
const AT_ONCE = +(process.env.PAGES || 3);

const SETS = ['rocks', 'crystal', 'ocean', 'royal', 'cosmic', 'volcano', 'pixel', 'odd', 'cyber', 'neon', 'pets', 'atoms'];
const STARTS = [...SETS.map(s => [s, {}]), ['rocks', { query: '?rush' }], ['atoms', { query: '?rush' }], ['royal', { query: '?daily' }], ['cosmic', { query: '?daily' }], ['volcano', { query: '?mine=20' }],
    ['cosmic', { query: '?mine=7' }], ['pixel', { query: '?mine=16' }], ['crystal', { query: '?size=reverse' }], ['fruit', { path: '/' }], ['neon', { blocked: true }]];
const SCREENS = [[412, 839], [360, 560], [412, 915], [320, 480], [280, 653], [915, 412], [768, 1024], [1366, 768]];

// ---------- on the page, before the game's own scripts: its clock ----------
function ownClock([seed, blocked]) {
    const raf = window.requestAnimationFrame.bind(window), realNow = performance.now.bind(performance), RealDate = Date;
    let now = 0, ids = 0, live = true, hidden = false, frames = [];
    try { if (sessionStorage.getItem('_still')) { live = false; sessionStorage.removeItem('_still'); } } catch (e) {}   // (opened again: no time goes by before the test has compared)
    const timers = new Map(), day0 = RealDate.now(), errs = [];
    const random = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const safe = (fn, args) => { try { if (typeof fn === 'function') fn(...args); } catch (e) { errs.push(`${e.message} | ${(e.stack || '').split('\n').slice(1, 4).map(l => l.trim().replace(/https?:\/\/[^/]+\//, '')).join(' < ')}`); } };
    Math.random = random(seed);
    window.setTimeout = (fn, ms, ...args) => { timers.set(++ids, { at: now + Math.max(0, +ms || 0), fn, args }); return ids; };
    window.setInterval = (fn, ms, ...args) => { ms = Math.max(4, +ms || 0); timers.set(++ids, { at: now + ms, every: ms, fn, args }); return ids; };
    window.clearTimeout = window.clearInterval = id => { timers.delete(id); };
    window.requestAnimationFrame = fn => { frames.push({ id: ++ids, fn }); return ids; };
    window.cancelAnimationFrame = id => { for (const f of frames) if (f.id === id) f.fn = null; };
    window.requestIdleCallback = fn => setTimeout(() => fn({ didTimeout: false, timeRemaining: () => 9 }), 1);
    performance.now = () => now;
    window.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(day0 + now); } static now() { return Math.floor(day0 + now); } };
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => hidden ? 'hidden' : 'visible' });
    // what moves by itself (element.animate) goes by this clock too
    const moving = new Map();
    Element.prototype.animate = function (keys, opt = {}) {
        const ms = typeof opt === 'number' ? opt : (opt.delay || 0) + (opt.duration || 0) * Math.min(1e4, opt.iterations === undefined ? 1 : opt.iterations), all = moving.get(this) || moving.set(this, new Set()).get(this);
        let done, end = 0;
        const off = state => { clearTimeout(end); a.playState = state; all.delete(a); if (!all.size) moving.delete(this); };
        const a = { playState: 'running', onfinish: null, oncancel: null, finished: new Promise(r => { done = r; }), cancel() { if (a.playState !== 'running') return; off('idle'); if (a.oncancel) a.oncancel({}); },
            finish() { if (a.playState !== 'running') return; off('finished'); if (a.onfinish) a.onfinish({}); done(a); }, play() {}, pause() {}, addEventListener(n, fn) { a['on' + n] = fn; } };
        all.add(a);
        end = setTimeout(() => a.finish(), ms);
        return a;
    };
    Element.prototype.getAnimations = function () { return [...(moving.get(this) || [])]; };
    if (blocked) Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('Access is denied for this document.', 'SecurityError'); } });

    function timersTo(to) {
        for (;;) {
            let next = null, id = 0;
            for (const [k, t] of timers) if (t.at <= to && (!next || t.at < next.at)) { next = t; id = k; }
            if (!next) break;
            now = Math.max(now, next.at);
            if (next.every) next.at = now + next.every; else timers.delete(id);
            safe(next.fn, next.args);
        }
        now = Math.max(now, to);
    }
    function frame() { const f = frames; frames = []; for (const q of f) if (q.fn) safe(q.fn, [now]); }
    const clock = window.testClock = {
        errs, random, timers, get now() { return now; }, get live() { return live; }, get hidden() { return hidden; }, get frames() { return frames.length; },
        // `ms` go by, with a picture every `each` ms (none while the page is hidden)
        pass(ms, each = 1000 / 60) { for (const end = now + ms; now < end - 1e-6;) { timersTo(Math.min(end, now + each)); if (!hidden) frame(); } },
        // `ms` go by of which the page knows nothing: another app was in front, or something held the page up
        jump(ms) { now += ms; },
        hide(on) { if (hidden === !!on) return; hidden = !!on; safe(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })), []); },
        // from here on the test has the clock: everything that waits begins at the same moment, so that the same seed gives the same run
        take(s) { live = false; clock.pass(4000, 100); now = Math.ceil(now / 1000) * 1000; for (const t of timers.values()) t.at = now + (t.every || 1); Math.random = random(s); }
    };
    let last = realNow();
    (function real() { if (!live) return; const t = realNow(); timersTo(now + Math.min(100, t - last)); last = t; frame(); raf(real); })();
    window.addEventListener('error', e => { if (e.message) errs.push(`${e.message} at ${String(e.filename).split('/').pop()}:${e.lineno}`); });
    window.addEventListener('unhandledrejection', e => { errs.push(`promise: ${e.reason && e.reason.message || e.reason}`); });
}

// ---------- on the page, once the game is there: the monkey ----------
function monkey(seed) {
    const T = window.testClock, rnd = T.random(seed), between = (a, b) => a + (b - a) * rnd(), one = a => a[Math.floor(rnd() * a.length)], $ = id => document.getElementById(id);
    const app = $('app'), log = [], fails = [], seen = {};
    const did = text => { log.push(text); if (log.length > 30) log.shift(); };
    const wrong = (what, more = '') => { if (seen[what]) return; seen[what] = 1; fails.push({ what, more: String(more).slice(0, 400), log: log.slice(-14).join(' · ') }); };
    const style = document.createElement('style');   // (what CSS moves is there at once: it knows nothing of this clock)
    style.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; }';
    document.head.append(style);
    let drops = 0, wants = null;
    onGame('drop', () => { drops++; });
    if (window.navigation) navigation.addEventListener('navigate', e => { if (T.live || !e.cancelable) return; e.preventDefault(); wants = wants || { url: e.destination.url, reload: e.navigationType === 'reload' }; });

    const shown = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const panel = () => document.querySelector('.overlay.show'), menuOn = () => shown($('menu')) && !$('menu').classList.contains('out'), mapOn = () => shown($('mine-map'));
    const fronts = () => [...document.querySelectorAll('.overlay.show')].filter(p => p.id !== 'gameover' && !p.classList.contains('out')), covered = () => fronts().length > 0 || menuOn() || mapOn();
    const front = () => [...fronts().map(p => `#${p.id}.${p.className.split(' ').slice(1).join('.')}`), ...(menuOn() ? [`#menu.${$('menu').className}`] : []), ...(mapOn() ? ['#mine-map'] : [])].join();
    const loose = () => Matter.Composite.allBodies(engine.world).filter(b => b.tier !== undefined);

    // ---- fingers ----
    const fingers = new Map();
    const at = (x, y) => document.elementFromPoint(x, y) || document.documentElement;
    const send = (type, to, id, x, y) => to.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: 'touch', isPrimary: id % 10 === 1, clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
    const name = e => e.id ? '#' + e.id : e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : e.tagName.toLowerCase();
    let taps = 0;
    function down(x, y, id = ++taps * 10 + 1) {
        const to = at(x, y), f = { to, x, y, x0: x, y0: y, t: T.now, open: !covered() && !isGameOver, inJar: !!to.closest('#app') && !to.closest('.topbar, .booster, .no-drop') };
        fingers.set(id, f);
        const what = front();
        send('pointerdown', to, id, x, y);
        f.held = holding === id;
        if (f.held && !f.open) wrong('a gem is picked up while something covers the game', `${name(to)} behind ${what || 'the end panel'}`);
        return id;
    }
    function move(id, x, y) { const f = fingers.get(id); if (!f) return; f.x = x; f.y = y; send('pointermove', f.held ? app : f.to, id, x, y); }
    function up(id) {
        const f = fingers.get(id);
        if (!f) return;
        fingers.delete(id);
        const before = drops, over = isGameOver, cover = covered(), can = !MINE || Mine.canDrop();
        send('pointerup', f.held ? app : f.to, id, f.x, f.y);
        const n = drops - before;
        if (n > 1) wrong('one tap drops more than once', n);
        if (n && !f.held) wrong('a finger that holds nothing drops a gem', name(f.to));
        if (n && cover) wrong('a gem is dropped behind a panel', name(at(f.x, f.y)));
        if (!n && f.held && !over && !cover && can) wrong('a drop is lost');
        // a tap: the click goes to what is under the finger now
        if (T.now - f.t < 500 && Math.hypot(f.x - f.x0, f.y - f.y0) < 12) { const to = at(f.x, f.y), was = drops; if (to.click) to.click(); if (drops !== was) wrong('a click drops a gem', name(to)); }
    }
    const allUp = () => { for (const id of [...fingers.keys()]) up(id); };
    function tap(x, y, ms = 40) { const id = down(x, y); T.pass(ms); up(id); return id; }
    function press(e) { const r = e.getBoundingClientRect(); tap(r.left + r.width / 2, r.top + r.height / 2); }
    const jarRect = () => $('board').getBoundingClientRect();
    const inJar = () => { const r = jarRect(); return [between(r.left + 2, r.right - 2), Math.max(2, Math.min(innerHeight - 2, between(r.top + r.height * 0.2, r.bottom - 4)))]; };

    // ---- what must hold at every moment ----
    const since = new Map();   // (gems dropped fast may join in the air over the jar, or stand on one another there for a moment)
    const lasts = (b, where, is, ms) => { const key = b.id + where, t = engine.timing.timestamp; if (!is) { since.delete(key); return false; } if (!since.has(key) || since.get(key) > t) since.set(key, t); return t - since.get(key) > ms; };
    const NUMBERS = () => ({ score, shownScore, bestScore, startBest, combo, fever, feverFrom, dangerTimer, currentTier, nextTier, dropX, zaps, stars, undos, dropsWithoutMerge, owed, slowLeft,
        flying: FX.flying(), xp: window.Meta ? Meta.P.xp : 0, level: window.Meta ? Meta.P.level : 0, rush: window.Meta ? Meta.rushLeft : 0 });
    function look() {
        for (const e of T.errs.splice(0)) wrong('error: ' + e.split(' | ')[0], e);
        const all = NUMBERS();
        for (const k in all) if (!Number.isFinite(all[k])) wrong(`${k} is no number`, all[k]);
        if (FX.flying() < 0) wrong('points in the air below nothing', FX.flying());
        if (score < 0 || shownScore > score) wrong('the score shown is more than the score', `${shownScore} of ${score}`);
        if (document.body.classList.contains('fever') !== fever > 0) wrong('the look of Fever does not go with it', fever);
        if (rainbow.now && currentTier !== RAINBOW.size) wrong('the Rainbow gem in hand has another size', currentTier);
        if (!(currentTier >= 0 && currentTier < TIERS.length && nextTier >= 0 && nextTier < TIERS.length)) wrong('no such gem in hand', `${currentTier} ${nextTier}`);
        if (!isGameOver && $('gameover').classList.contains('show')) wrong('the end panel is up in the middle of a game');
        for (const b of loose()) {
            const { x, y } = b.position;
            if (![x, y, b.angle, b.velocity.x, b.velocity.y].every(Number.isFinite)) { wrong('a gem is nowhere', `${x} ${y}`); break; }
            if (SWIRL) { if (lasts(b, 'out', !b.isDropping && Math.hypot(x - SWIRL.x, y - SWIRL.y) > SWIRL.ring + 10, 2000)) wrong('a gem is outside the round jar', `level ${b.tier + 1} at ${x | 0}, ${y | 0}`); continue; }
            const min = { x: Infinity, y: Infinity }, max = { x: -Infinity, y: -Infinity };   // (its corners: Matter's own bounds reach ahead of it, the way it goes)
            for (const v of b.vertices) { min.x = Math.min(min.x, v.x); min.y = Math.min(min.y, v.y); max.x = Math.max(max.x, v.x); max.y = Math.max(max.y, v.y); }
            const top = FLOAT ? GAME_HEIGHT - max.y : min.y, low = FLOAT ? -min.y : max.y - GAME_HEIGHT;
            if (lasts(b, 'wall', min.x < -9 || max.x > GAME_WIDTH + 9 || low > 9, 60)) wrong('a gem is in the wall', `level ${b.tier + 1}: ${min.x | 0} to ${max.x | 0}, ${low | 0} under the floor`);
            if (lasts(b, 'over', top < -260, 3000)) wrong('a gem is far over the jar', `level ${b.tier + 1}: ${top | 0}`);
        }
    }
    function words() {   // what is written on the page
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, n => /^(SCRIPT|STYLE)$/.test(n.parentNode.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
        for (let n; (n = walk.nextNode());) if (/\b(NaN|undefined|null|Infinity)\b|\[object/.test(n.data)) wrong('strange words on the page', `${name(n.parentNode)}: ${n.data}`);
        try { for (const k of Object.keys(localStorage)) if (/NaN|undefined|Infinity/.test(localStorage.getItem(k))) wrong('strange words in what is saved', `${k}: ${localStorage.getItem(k)}`); } catch (e) {}
    }
    // time goes by, and nothing moves behind a panel or the menu
    function pass(ms, each) {
        const still = covered(), t = engine.timing.timestamp;
        T.pass(ms, each || one([1000 / 60, 1000 / 60, 1000 / 30, 1000 / 90, 45]));
        if (still && covered() && !isGameOver && engine.timing.timestamp > t + 40) wrong('the game goes on behind a panel or the menu', [...document.querySelectorAll('.overlay.show')].map(p => p.id).join() + (menuOn() ? ' menu' : ''));
    }

    // ---- what it does ----
    const buttons = () => [...document.querySelectorAll('button, a.pill, [onclick], #lvl-chip, .stage-node, .set-card button')].filter(b => shown(b) && !b.disabled).filter(b => { const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, t = at(x, y); return x > 0 && y > 0 && x < innerWidth && y < innerHeight && (t === b || b.contains(t)); });
    const DO = [
        [30, () => { const [x, y] = inJar(), id = down(x, y); did(`drop at ${x | 0}`); for (let i = one([0, 0, 1, 2, 5]); i--;) { pass(one([16, 50, 120])); move(id, ...inJar()); } pass(one([0, 16, 40, 200, 900])); up(id); pass(one([0, 30, 200, 600])); }],
        [12, () => { const [x, y] = inJar(), n = one([2, 3, 6, 12]); did(`${n} quick drops at ${x | 0}`); while (n && !wants && drops < 1e6) { for (let i = 0; i < n; i++) { tap(x, y, 16); T.pass(one([0, 30, 60, 120])); } break; } }],
        [5, () => { did('drag out of the page'); const id = down(...inJar()); for (let i = 0; i < 4; i++) { pass(30); move(id, between(-60, innerWidth + 60), between(-60, innerHeight + 60)); } up(id); pass(200); }],
        [4, () => { did('taken away while aiming'); const id = down(...inJar()), f = fingers.get(id); pass(60); fingers.delete(id); send('pointercancel', f.held ? app : f.to, id, f.x, f.y); if (holding === id) wrong('a cancelled touch still holds the gem'); }],
        [7, () => { const id = down(...inJar()), b = one(buttons()) || app, r = b.getBoundingClientRect(); did(`one finger holds, another taps ${name(b)}`); pass(80); tap(r.left + r.width / 2, r.top + r.height / 2); pass(one([20, 300])); if (rnd() < 0.5) move(id, ...inJar()); up(id); pass(100); }],
        [4, () => { did('two fingers in the jar'); const a = down(...inJar()), b = down(...inJar()); pass(50); move(a, ...inJar()); if (rnd() < 0.5) { up(a); pass(30); up(b); } else { up(b); pass(30); up(a); } }],
        [12, () => { const x = between(1, innerWidth - 1), y = between(1, innerHeight - 1); did(`tap on ${name(at(x, y))}`); tap(x, y); pass(one([0, 100, 400])); }],
        [14, () => { const b = one(buttons()); if (!b) return; did(`press ${name(b)}`); press(b); pass(one([0, 30, 200, 700])); }],
        [4, () => { const b = one(buttons()); if (!b) return; did(`press ${name(b)} twice`); press(b); T.pass(one([0, 60, 150])); press(b); pass(100); }],
        [9, () => { const ms = one([200, 700, 1500, 3500]); did(`wait ${ms}`); pass(ms); }],
        [3, () => { const ms = one([300, 3000, 20000, 400000]), how = one(['frozen', 'slow']); did(`page away ${ms} (${how})`); if (rnd() < 0.4) down(...inJar()); T.hide(true); for (const [id, f] of fingers) { fingers.delete(id); send('pointercancel', f.held ? app : f.to, id, f.x, f.y); } if (how === 'frozen') T.jump(ms); else T.pass(Math.min(ms, 8000), 1000); T.hide(false); pass(100); }],
        [2, () => { const ms = one([300, 1500, 5000]); did(`nothing for ${ms}`); T.jump(ms); pass(60); }],
        // short cuts to what takes a player long
        [4, () => {   // (rows of gems side by side, up to just under the line)
            if (isGameOver || covered() || SWIRL || loose().length > 9) return;
            did('a full jar');
            loose().forEach(b => Matter.Composite.remove(engine.world, b));
            for (let y = GAME_HEIGHT; y > DANGER_Y + 60;) {
                const row = [];
                for (let x = 2; ;) { const t = Math.floor(rnd() * 7), r = TIERS[t] * (BLOCKS ? BLOCKS.side / 2 : 1.04); if (x + 2 * r > GAME_WIDTH - 2) break; row.push([x + r, r, t]); x += 2 * r + 1; }
                const high = Math.max(...row.map(q => q[1]));
                for (const [x, r, t] of row) { const at = y - high; spawnItem(x, FLOAT ? GAME_HEIGHT - at : at, t, false).isDropping = false; }
                y -= 2 * high + 1;
            }
            pass(600);
        }],
        [3, () => { if (!FEVER || isGameOver || covered()) return; did('nearly Fever'); combo = Math.max(combo, feverFrom + FEVER.every - 1); }],
        [2, () => { if (!FEVER || isGameOver || covered()) return; did('Fever'); startFever(); }],
        [4, () => { if (!RAINBOW || isGameOver) return; did('a Rainbow gem comes'); rainbow.next = true; nextTier = RAINBOW.size; updateUI(); }],
        [3, () => { did('more boosters'); addZaps(2); addStars(2); addUndos(2); }],
        [3, () => { if (undoBtn.offsetParent && !undoBtn.disabled && !covered()) { did('Undo at once'); tap(...inJar()); T.pass(one([0, 20, 250, 500])); press(undoBtn); pass(100); } }],
        [2, () => { if (window.Meta && !isGameOver) { did('a level up'); Meta.addXP(Meta.xpFor(Meta.P.level + 1) - Meta.P.xp); } }],
        [2, () => { if (RUSH && !isGameOver) { did('the clock nearly out'); Meta.rushLeft = Math.min(Meta.rushLeft, 900); } }],
        [2, () => { if (MINE && !isGameOver) { did('the last drops'); Mine.dropsLeft = Math.min(Mine.dropsLeft, 2); } }],
        [2, () => { if (!isGameOver && !covered() && !MINE) { did('the end'); gameOver(RUSH ? 'time' : 'full'); T.pass(one([16, 200, 400, 1500])); } }]
    ];
    const total = DO.reduce((s, [w]) => s + w, 0);
    function act() { let k = rnd() * total; for (const [w, fn] of DO) if ((k -= w) < 0) return fn(); }

    // ---- not stuck: with the buttons that are there everything can be closed, and within three seconds a gem falls ----
    const CLOSE = { settings: ['btn-close-settings'], quests: ['btn-close-quests'], levelup: ['lu-collect'], wheel: ['btn-close-wheel'], gift: ['gift-collect', 'btn-close-gift'], collection: ['btn-close-collection'], 'stage-card': ['btn-close-stage'], gameover: ['btn-restart'] };
    const can = id => { const b = $(id); if (!shown(b) || b.disabled) return false; const r = b.getBoundingClientRect(), t = at(r.left + r.width / 2, r.top + r.height / 2); return t === b || b.contains(t); };
    function clear() {   // one thing out of the way; false: nothing was there
        const up = [...document.querySelectorAll('.overlay.show')];
        for (const p of up) for (const id of CLOSE[p.id] || []) if (can(id)) { press($(id)); return true; }
        for (const p of up) if (!CLOSE[p.id]) { const b = [...p.querySelectorAll('.btn-close, button')].find(shown); if (b) { press(b); return true; } }
        if (up.length) return true;
        if (mapOn()) { if (can('map-close')) press($('map-close')); return true; }
        if (menuOn()) { if (can('menu-play')) press($('menu-play')); return true; }
        return isGameOver || !!ending;
    }
    function canPlay() {
        allUp();
        const what = () => `${[...document.querySelectorAll('.overlay.show')].map(p => p.id).join()}${menuOn() ? ' menu' : ''}${mapOn() ? ' map' : ''}${isGameOver ? ' over' : ''}${holding !== null ? ' holding' : ''}${zapArmed ? ' zap' : ''}${starArmed ? ' star' : ''}${ending ? ' finale' : ''}`;
        did('can it go on?');
        for (let i = 0; i < 40 && !wants && clear(); i++) pass(250, 1000 / 30);
        if (wants) return;
        for (const [armed, b] of [[() => zapArmed, zapBtn], [() => starArmed, starBtn]]) if (armed()) { press(b); if (armed()) wrong('a booster cannot be put back', what()); }
        if (panel() || menuOn() || mapOn() || isGameOver) { wrong('it cannot be closed', what()); return; }
        const n = drops, t = T.now;
        // (a stage with no drops left ends by itself)
        while (drops === n && T.now < t + (MINE ? 9000 : 3000) && !wants) { if (panel() || isGameOver) clear(); else tap(...inJar()); pass(200, 1000 / 30); }
        if (drops === n && !wants) wrong('no gem can be dropped', what());
        // and the score that is shown gets there, once four seconds have gone by without a merge
        const right = () => shownScore === score && $('score-val').textContent === score.toLocaleString() && !FX.flying();
        for (let i = 0, still = 0, was = score; i < 120 && still < 20 && !isGameOver && !covered(); i++) { T.pass(200, 1000 / 30); if (score !== was) { was = score; still = 0; } else if (++still >= 20 && !right()) wrong('the score shown never gets there', `${$('score-val').textContent} of ${score}, ${FX.flying()} in the air`); else if (right() && still > 1) break; }
    }

    // everything that comes back when the page is opened again
    const state = () => ({ score, hand: rainbow.now ? 'R' : currentTier, next: rainbow.next ? 'R' : nextTier, combo, fever: +(fever > 0), gems: loose().map(b => b.rainbow ? 'R' : b.tier).sort().join(), zaps, stars, undos, level: window.Meta ? Meta.P.level : 0, xp: window.Meta ? Meta.P.xp : 0, best: startBest });
    // how much there is: it must not grow from game to game
    const amount = () => ({ elements: document.querySelectorAll('*').length, timers: T.timers.size, frames: T.frames, bodies: Matter.Composite.allBodies(engine.world).length, effects: FX.count ? FX.count() : 0 });

    return {
        fails, log, state, amount, get wants() { return wants; }, get drops() { return drops; },
        async play(actions) {
            for (let i = 0; i < actions && !wants && !fails.length; i++) {
                act();
                await null; await null;
                look();
                if (i % 12 === 11) { words(); canPlay(); look(); }
            }
            if (!wants) allUp();
            return { fails: fails.splice(0), wants, drops, state: state(), saved: typeof saving !== 'undefined' && saving && !isGameOver && !RUSH && !MINE, over: isGameOver };
        },
        // the page fits the screen, wherever it is turned
        fits() {
            const r = $('board').getBoundingClientRect(), out = [];
            if (r.width < 90 || r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) out.push(`the jar is not in sight on ${innerWidth} x ${innerHeight}: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
            return out;
        }
    };
}

// ---------- the driver ----------
async function run(browser, [skin, opt], seed, until) {
    const failed = [], rnd = (s => () => { s = Math.imul(s ^ (s >>> 13), 1597334677) + 0x6D2B79F5 | 0; return ((s ^ (s >>> 15)) >>> 0) / 4294967296; })(seed + 7), title = `${skin}${opt.query || ''}${opt.blocked ? ' without storage' : ''}`;
    let ctx;
    const page = await open({ newContext: async o => { ctx = await browser.newContext({ ...o, viewport: { width: 412, height: 839 } }); await ctx.addInitScript(ownClock, [seed, !!opt.blocked]); return ctx; } }, skin, { ...opt, rainbow: true });
    const start = async s => { await page.waitForFunction(() => document.readyState === 'complete' && [...document.images].every(i => i.complete)); await page.evaluate(([code, s]) => { testClock.take(s); window.M = eval(`(${code})`)(s); newGame(); }, [monkey.toString(), s]); };
    let drops = 0, moves = 0;
    try {
        await start(seed);
        for (let n = 0; Date.now() < until && !failed.length; n++) {
            const r = await page.evaluate(k => M.play(k), 24);
            drops += r.drops; moves += 24;
            failed.push(...r.fails);
            if (failed.length) break;
            const what = rnd();
            if (r.wants) {   // a link, another set, another mode: there for real
                await page.goto(r.wants.url.replace(/[?&]unlock[^&]*/, ''));
                await page.waitForFunction(() => typeof engine !== 'undefined');
                await start(seed + n + 1);
            } else if (what < 0.25) {   // the phone is turned, or another one
                const [width, height] = SCREENS[Math.floor(rnd() * SCREENS.length)];
                await page.setViewportSize({ width, height });
                await page.waitForTimeout(80);
                (await page.evaluate(() => { testClock.pass(400, 50); return M.fits(); })).forEach(w => failed.push({ what: w, more: '', log: '' }));
            } else if (what < 0.5 && r.saved && !opt.blocked) {   // the page is closed, and opened again
                if (rnd() < 0.3) await page.evaluate(() => sessionStorage.removeItem('gemJar.session'));
                const before = await page.evaluate(() => { sessionStorage.setItem('_still', '1'); if (typeof Missions !== 'undefined' && Missions && Missions._) Missions._.pay(); return M.state(); });   // (a mission's reward that is on its way is paid when the page goes)
                await page.reload();
                await page.waitForFunction(() => typeof engine !== 'undefined');
                await page.waitForFunction(() => document.readyState === 'complete');
                const after = await page.evaluate(seed => { const M = eval(`(${seed})`)(1); return M.state(); }, monkey.toString());
                for (const k in before) if (String(before[k]) !== String(after[k])) failed.push({ what: `opened again, ${k} is not what it was`, more: `${before[k]} -> ${after[k]}`, log: '' });
                await page.evaluate(([code, s]) => { testClock.take(s); window.M = eval(`(${code})`)(s); }, [monkey.toString(), seed + n + 1]);
            }
        }
    } catch (e) { failed.push({ what: 'the test itself: ' + e.message.split('\n')[0], more: '', log: '' }); }
    page.errs.forEach(e => failed.push({ what: 'error: ' + e, more: '', log: '' }));
    await ctx.close();
    return { title, seed, failed, drops, moves };
}

if (require.main === module) (async () => {
    const ok = checker(), browser = await chromium.launch(), t0 = Date.now(), time = (MINUTES || 1) * 60000 - 6000;
    const starts = STARTS.filter(([s, o]) => !ONLY || `${s}${o.query || ''}${o.blocked ? ' without storage' : ''}`.includes(ONLY)), jobs = [];
    const rounds = MINUTES > 1 ? Math.ceil(MINUTES) : 1, each = time * AT_ONCE / (starts.length * rounds);
    for (let r = 0; r < rounds; r++) starts.forEach((s, i) => jobs.push([s, (SEED || 1) + r * 1000 + (MINUTES && !SEED ? Math.floor(t0 / 1000) % 1e6 : 0) + i * 17]));
    let drops = 0, moves = 0;
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
        for (let job; (job = jobs.shift());) {
            const r = await run(browser, job[0], job[1], Date.now() + each);
            drops += r.drops; moves += r.moves;
            ok(`${r.title}: ${r.moves} moves, ${r.drops} drops`, !r.failed.length, r.failed.map(f => `seed ${r.seed}: ${f.what}${f.more ? ` (${f.more})` : ''}${f.log ? `\n     last: ${f.log}` : ''}`).join('\n     '));
        }
    }));
    console.log(`${moves} moves, ${drops} drops in ${Math.round((Date.now() - t0) / 1000)} s`);
    const fails = ok.done();
    await browser.close();
    process.exit(fails ? 1 : 0);
})();
module.exports = { ownClock, monkey, run };
