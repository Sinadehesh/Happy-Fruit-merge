// How the game feels must never change how it plays. The same seeded drops are played in the game as it was before
// the gems were drawn by the game itself (BEFORE, read from git) and in this copy, with every frame drawn between the
// steps: both must end with the same score and with the same gems in the same places. Then the look itself: landing,
// merging, the points on their way to the score, the hand, and what a player who wants less motion sees.
//   node tools/tests/feel_test.js            (SETS=rocks,ocean only these sets; DROPS=40)
const { execFileSync } = require('child_process'), path = require('path');
const { chromium, open, checker } = require('./lib.js');
const ok = checker(), ROOT = path.resolve(__dirname, '../..');
const BEFORE = process.env.BEFORE || 'e29fc73';   // (a commit whose physics this copy must play the same: raise it when a rule is changed on purpose)
const DROPS = +(process.env.DROPS || 40);
const SETS = (process.env.SETS || 'rocks,crystal,ocean,royal,cosmic,volcano,pixel,odd,cyber,neon,pets,atoms').split(',');

const old = {};   // the files of the game as it was
function before(file) {
    if (!(file in old)) { try { old[file] = execFileSync('git', ['show', `${BEFORE}:${file}`], { cwd: ROOT, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { old[file] = null; } }
    return old[file];
}
// a browser whose pages have their frames in the test's hands (`frames(now)`), and, for `was`, the old game's files
const inHand = (browser, was) => ({ newContext: async opt => {
    const ctx = await browser.newContext(opt);
    await ctx.addInitScript(() => {
        let list = [], n = 0;
        window.requestAnimationFrame = cb => { list.push(cb); return ++n; };
        window.frames_ = now => { const l = list; list = []; l.forEach(cb => cb(now)); };
        let s = 1; window.seed = v => { s = v; };   // (one stream of chance for the drops, which the game takes hold of as it loads...)
        const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
        window.realRandom = Math.random; Math.random = rnd;
    });
    if (was) await ctx.route(/\/[a-z]+\.js(\?|$)|\/gems\/(\?|$)/, route => {
        const file = new URL(route.request().url()).pathname.replace(/^\//, '').replace(/\/$/, '/index.html'), body = before(file);
        if (body) route.fulfill({ status: 200, contentType: file.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8', body }); else route.continue();
    });
    return ctx;
} });

async function play(browser, skin, was, query) {
    const page = await open(inHand(browser, was), skin, { query });
    const r = await page.evaluate(async ([DROPS]) => {
        Runner.stop(runner); saving = false;
        // (...and another one for everything else; a glitch, which is chance too, gets a stream of its own every time)
        Math.random = realRandom;
        let glitched = 0;
        if (GLITCH) { const jump = glitchJump; glitchJump = () => { let g = ++glitched * 7919; Math.random = () => { g = (g * 1103515245 + 12345) & 0x7fffffff; return g / 0x7fffffff; }; try { jump(); } finally { Math.random = realRandom; } }; }
        let steps = 0, now = performance.now();
        const beat = Sound.beat; Sound.beat = () => Object.assign({}, beat(), { period: 500, phase: (steps / 30) % 1, music: true });
        seed(20261224);
        currentTier = randomDropTier(); nextTier = randomDropTier(); if (TWINS) { currentMate = mateFor(currentTier); nextMate = mateFor(nextTier); }
        let s = 4242; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
        // (until the game is over: how far the finale has come by then depends on how fast the machine is)
        const go = n => { for (let i = 0; i < n && !isGameOver; i++) { Engine.update(engine, 1000 / 60); steps++; if (steps % 3 === 0) { now += 38; frames_(now); drawFrame((steps % 7) / 7); } } };
        let merges = 0, lands = 0; onGame('merge', () => merges++); onGame('land', () => lands++);
        for (let k = 0; k < DROPS && !isGameOver; k++) {
            dropX = clampX(20 + rnd() * 410, currentTier); updateUI(); dropFruit(); go(34);
            if (k % 8 === 7) await new Promise(res => setTimeout(res, 0));
        }
        go(160);
        return { merges, lands, over: isGameOver, end: JSON.stringify({ score, combo, gems: gems().map(g => [g.tier, +g.position.x.toFixed(6), +g.position.y.toFixed(6), +g.angle.toFixed(6), +g.speed.toFixed(6)]) }) };
    }, [DROPS]);
    r.errs = page.errs.concat(page.bad);
    await page.context().close();
    return r;
}

(async () => {
    const browser = await chromium.launch();
    if (!before('game.js')) console.log(`(the game before this, ${BEFORE}, is not in this copy of the repository: nothing to compare with)`);
    else {
        const jobs = [...SETS.map(s => [s, '']), ...(process.env.SETS ? [] : [['rocks', '?mine=5']])];
        const next = async () => {
            for (let j; (j = jobs.shift());) {
                const [skin, query] = j, [was, is] = await Promise.all([play(browser, skin, true, query), play(browser, skin, false, query)]);
                const e = JSON.parse(is.end);
                ok(`${skin}${query}: ${DROPS} drops play as they did: ${is.merges} merges, score ${e.score}, ${e.gems.length} gems at the same places`, was.end === is.end && is.merges > 0 && is.errs.length === 0,
                    [was.end === is.end ? '' : `was ${was.end.slice(0, 160)} is ${is.end.slice(0, 160)}`, is.errs.join('|')].filter(Boolean).join(' ; '));
            }
        };
        await Promise.all([next(), next()]);
    }
    await browser.close();
    process.exit(ok.done() ? 1 : 0);
})();
