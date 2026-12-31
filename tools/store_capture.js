// Real Gem Jar screens for the Google Play pictures (tools/make_store_screens.py puts them together).
//   node tools/store_capture.js <out dir> [scene ...]        (it serves the game by itself; about a minute for all)
// play_<set>    the bot of tools/ads/record.js plays the set on a virtual clock until the scene's moment comes, so every
//               gem, combo and point in the picture was really played
// fever, mine   the same, for Fever and for a stage of the Gem Mine
// bg_<set>      the set's world alone, for behind the phone (bg_mine: the mine)
// book, gift, map, menu    what a player sees after a few days
const { chromium, BASE } = require('./tests/lib.js'), { init, startBot } = require('./ads/record.js'), fs = require('fs');
const OUT = process.argv[2], ONLY = process.argv.slice(3), TRY = process.env.TRY;   // TRY=<seed>,<seed>: other games of the same scenes, each at a few points in time, to choose from
const PHONE = { viewport: { width: 412, height: 880 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, SMALL = { ...PHONE, deviceScaleFactor: 1.25 };   // (small: only for the picture with all the worlds)
const SHARP = { ...PHONE, deviceScaleFactor: 2.7 };
const BIG = ['play_rocks', 'play_neon', 'play_pets', 'fever', 'mine'];
const xpFor = n => n <= 1 ? 0 : Math.round(250000 * Math.pow((n - 1) / 9, 1.84) / 100) * 100;   // (as in meta.js)
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const LEVEL = 12;
const PLAYER = {
    profile: { tutorial: true, level: LEVEL, xp: Math.round(xpFor(LEVEL) + 0.62 * (xpFor(LEVEL + 1) - xpFor(LEVEL))), seen: 99, shown: ['daily', 'mine', 'gift', 'quests', 'rush', 'wheel', 'gems'] },
    mine: { stars: [3, 3, 2, 3, 3, 3, 2, 3, 1], seen: 10 }, gift: { last: day(-1), day: 2, streak: 2 }, best: '48210', zaps: '3', stars: '2', undos: '2',
};
['wind', 'erupt', 'twins', 'call', 'wave', 'rubber', 'blocks', 'wires', 'beat', 'seats', 'heat', 'glitch', 'lava', 'clash', 'rainbow', 'fever'].forEach(k => { PLAYER['told.' + k] = '9'; });

// the moments: [set, seed, from when on (s), what to wait for, how long after it (s), the page's query]. j: gems in the jar, the highest level, how
// many kinds; the combo; Fever, and whether it has just begun; a crate broken in the last second
// (Gem Mine); a gem let go on the beat just now (Neon Nights)
const MOMENTS = {
    play_rocks: ['rocks', 2, 40, 'j.top >= 9 && j.n >= 11 && j.combo >= 3', 0.35],
    play_crystal: ['crystal', 1, 25, 'j.top >= 7 && j.n >= 11 && j.combo >= 4 && !j.fever', 0.35],
    play_ocean: ['ocean', 1, 30, 'j.top >= 8 && j.n >= 12 && j.combo >= 4 && !j.fever', 0.35],
    play_royal: ['royal', 1, 15, 'j.top >= 7 && j.n >= 14 && j.combo >= 6 && !j.fever', 0.35],
    play_cosmic: ['cosmic', 2, 30, 'j.top >= 8 && j.n >= 14 && j.combo >= 4 && !j.fever', 0.35],
    play_volcano: ['volcano', 2, 30, 'j.top >= 8 && j.n >= 9 && j.combo >= 5 && !j.fever', 0.35],
    play_pixel: ['pixel', 4, 30, 'j.top >= 7 && j.n >= 11 && j.combo >= 3 && !j.fever', 0.35],
    play_odd: ['odd', 1, 30, 'j.top >= 7 && j.n >= 12 && j.combo >= 4 && !j.fever', 0.35],
    play_cyber: ['cyber', 1, 30, 'j.top >= 7 && j.n >= 12 && j.combo >= 4 && !j.fever', 0.35],
    play_neon: ['neon', 5, 30, 'j.tuned && j.top >= 8 && j.n >= 13 && j.combo >= 3 && !j.fever', 0.35],
    play_pets: ['pets', 2, 30, 'j.top >= 8 && j.kinds >= 6 && j.n >= 10 && j.combo >= 4 && !j.fever', 0.35],
    play_atoms: ['atoms', 3, 15, 'j.top >= 5 && j.n >= 6 && j.combo >= 3 && !j.fever', 0.35],
    fever: ['royal', 10, 15, 'j.lit && j.n >= 16', 0.5],
    mine: ['crystal', 2, 8, 'j.broke && j.combo >= 9 && j.n >= 6', 0.35, '?mine=14'],
};

async function open(b, { phone = PHONE, store = {}, first = null, url = '/gems/' } = {}) {
    const c = await b.newContext(phone);
    if (first) await c.addInitScript(...first);
    await c.addInitScript(s => { if (!sessionStorage.getItem('_shot')) { sessionStorage.setItem('_shot', '1'); for (const k in s) localStorage.setItem('gemJar.' + k, typeof s[k] === 'string' ? s[k] : JSON.stringify(s[k])); } }, { ...PLAYER, ...store });
    const p = await c.newPage();
    p.on('pageerror', e => console.log('PAGE', e.message));
    await p.goto(BASE + url, { waitUntil: 'load' });
    return p;
}
const shot = async (p, name) => { await p.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 92 }); };
const real = ms => new Promise(r => setTimeout(r, ms));

async function play(b, name, seed, waits) {
    const [set, , from, test, , query = ''] = MOMENTS[name];
    const p = await open(b, { phone: BIG.includes(name) ? PHONE : SMALL, first: [init, [seed, set, 5, false]], store: { skin: set, unlock: { opened: 10, made: [], all: true }, ['best.set.' + set]: '48210', mine: { stars: Array(20).fill(3), seen: 21 } }, url: '/gems/' + query });
    await real(900);
    await p.evaluate(() => { for (let i = 0; i < 90; i++) __advance(1000 / 60); const m = document.getElementById('menu-play'); if (m && m.offsetParent) m.click(); for (let i = 0; i < 30; i++) __advance(1000 / 60); });
    await p.evaluate(startBot, null);
    const at = await p.evaluate(([from, test]) => {
        document.getElementById('touch').style.display = 'none';
        const good = new Function('j', 'return ' + test); let lit = 0, broke = -99, tuned = -99, now = 0;
        const says = FX.onBeat; FX.onBeat = (x, y, text, ...more) => { if (text === 'ON BEAT!') tuned = now; return says(x, y, text, ...more); };
        onGame('crate', () => { broke = now; });
        for (let i = 1; i < 200 * 60 && !isGameOver; i++) {
            now = i / 60; __advance(1000 / 60);
            const was = lit; lit = fever > 0;
            if (i < from * 60) continue;
            const gems = Composite.allBodies(engine.world).filter(q => q.tier !== undefined && !q.isDropping);
            const j = { n: gems.length, top: Math.max(0, ...gems.map(q => q.tier + 1)), kinds: new Set(gems.map(q => q.tier)).size, combo, fever: lit, lit: lit && !was, broke: now - broke < 1, tuned: now === tuned };
            if (good(j)) return { t: +(i / 60).toFixed(2), ...j, score };
        }
        return null;
    }, [from, test]);
    if (!at) console.log(`${name} (seed ${seed}): the moment never came`);
    let done = 0;
    for (const w of at ? waits : []) {
        await p.evaluate(n => { for (let i = 0; i < n; i++) __advance(1000 / 60); }, Math.round((w - done) * 60)); done = w;
        await shot(p, waits.length > 1 ? `${name}_${seed}_${waits.indexOf(w)}` : name);
    }
    if (at) console.log(name, seed, JSON.stringify(at));
    await p.context().close();
}

// the open panel without anything behind it
async function panelAlone(p, name) {
    const clip = await p.evaluate(() => {
        const panel = [...document.querySelectorAll('.overlay.show .panel')].pop(), over = panel.closest('.overlay');
        for (let e = over; e !== document.documentElement; e = e.parentElement) for (const q of e.parentElement.children) if (q !== e && q.tagName !== 'HEAD') { q.style.setProperty('visibility', 'hidden', 'important'); q.style.setProperty('opacity', '0', 'important'); }
        for (let e = over; e; e = e.parentElement) { e.style.setProperty('background', 'none', 'important'); e.style.setProperty('backdrop-filter', 'none', 'important'); }
        const r = panel.getBoundingClientRect(), x = panel.querySelector('.btn-close').getBoundingClientRect(), left = Math.max(0, Math.min(r.left, x.left) - 6), top = Math.max(0, Math.min(r.top, x.top) - 6);
        return { x: left, y: top, width: Math.min(innerWidth, Math.max(r.right, x.right) + 6) - left, height: r.bottom + 6 - top };
    });
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}/${name}.png`, omitBackground: true, clip }); await p.context().close();
}

const scenes = {
    // a page of the gem book: the panel alone, on nothing
    async book(b) {
        const found = { rocks: 10, crystal: 9, ocean: 8, royal: 10, cosmic: 9, volcano: 8, pixel: 7, odd: 7, cyber: 6, neon: 9, pets: 9, atoms: 6 }, store = { skin: 'pets', unlock: { opened: 10, made: [], all: true }, 'told.gems': '9' };
        for (const k in found) { store['found.' + k] = String(found[k]); store['made.' + k] = { n: Array.from({ length: 12 }, (_, i) => i <= found[k] ? Math.round(420 / 1.9 ** i) + 1 : 0), old: -1 }; }
        const p = await open(b, { phone: SHARP, store });
        await p.waitForTimeout(1500);
        await p.evaluate(() => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); document.getElementById('tile-gems').click(); Book.turnTo(GAME_SETUP.skins.findIndex(q => q.id === 'pets')); });
        await p.waitForTimeout(1200);
        await panelAlone(p, 'book');
    },
    async gift(b) {
        const p = await open(b, { phone: SHARP });
        await p.waitForTimeout(1500); await p.evaluate(() => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); Bonus.openGift(); });
        await p.waitForTimeout(1200); await panelAlone(p, 'gift');
    },
    async map(b) {
        const p = await open(b);
        await p.waitForTimeout(1500); await p.evaluate(() => { document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')); document.getElementById('tile-mine').click(); });
        await p.waitForTimeout(1500); await shot(p, 'map'); await p.context().close();
    },
    async menu(b) {
        const p = await open(b, { store: { unlock: { opened: 6, made: [0, 0, 0, 0, 0, 0, 0, 31, 9] } } });
        await p.waitForTimeout(1900); await p.evaluate(() => document.querySelectorAll('.overlay.show').forEach(o => o.classList.remove('show')));
        await p.waitForTimeout(700); await shot(p, 'menu'); await p.context().close();
    },
};
for (const name in MOMENTS) scenes[name] = b => TRY ? TRY.split(',').reduce((q, s) => q.then(() => play(b, name, +s, [0.1, 0.35, 0.7, 1.2])), Promise.resolve()) : play(b, name, MOMENTS[name][1], [MOMENTS[name][4]]);
for (const set of [...new Set(Object.values(MOMENTS).map(m => m[0])), 'mine']) scenes['bg_' + set] = async b => {
    const p = await open(b, { phone: { viewport: { width: 432, height: 768 }, deviceScaleFactor: 1.25, isMobile: true, hasTouch: true }, store: { skin: set === 'mine' ? 'crystal' : set, unlock: { opened: 10, made: [], all: true }, mine: { stars: Array(20).fill(3), seen: 21 } }, url: set === 'mine' ? '/gems/?mine=14' : '/gems/' });
    await p.waitForTimeout(1500); await p.evaluate(() => { const m = document.getElementById('menu-play'); if (m && m.offsetParent) m.click(); });
    await p.addStyleTag({ content: 'body > *:not(#world) { opacity: 0 !important; }' });
    await p.waitForTimeout(900); await shot(p, 'bg_' + set); await p.context().close();
};
(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const b = await chromium.launch(), list = Object.keys(scenes).filter(k => !ONLY.length || ONLY.includes(k));
    await Promise.all([0, 1, 2].map(async () => { while (list.length) { const k = list.shift(); await scenes[k](b); console.log('shot', k); } }));
    await b.close(); process.exit(0);
})();
