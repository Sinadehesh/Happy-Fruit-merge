// A bot plays whole games of the Spiral Atoms, fast-forwarded, with the same drops in every variant, to see how
// long a game lasts and how far it gets:
//   node tools/tests/atoms_bench.js <games> '<json list of variants>'
//   variant: { name, err: px of aim error, wait: steps it waits for its like to come round, swirl: {...numbers of the rule},
//              query: '?rush' or '?daily' (the mode) }
const { chromium, open } = require('./lib.js');
const GAMES = +(process.argv[2] || 16);
const VARIANTS = JSON.parse(process.argv[3] || '[{"name":"aim 10px","err":10,"wait":200},{"name":"aim 22px","err":22,"wait":80},{"name":"aim 40px","err":40,"wait":20}]');
const WORKERS = 4;

function playGames([seeds, err, wait, limit]) {
    Runner.stop(runner); Render.stop(render);
    const rng = seed => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
    const out = [];
    let maxTier = 0, merges = 0, best = 0;
    onGame('merge', (tier, points, comboNow) => { merges++; maxTier = Math.max(maxTier, tier); best = Math.max(best, comboNow); });
    for (const seed of seeds) {
        const drops = rng(seed), bot = rng(seed * 7919 + 13);
        randomDropTier = () => Math.floor(drops() * swirlDrops());
        clearJar();
        swirlMerges = 0; swirlTop = 0; score = 0; dropsWithoutMerge = 0; revives = 0; maxTier = 0; merges = 0; best = 0;
        currentTier = randomDropTier(); nextTier = randomDropTier();
        // where to let go so that the item in hand meets its like: x, or null when no like can be reached now
        const aim = () => {
            const items = gems().filter(b => !b.isDropping && !b.isMerging && b.orbit), r = TIERS[currentTier], y0 = spawnY(currentTier);
            let x = null, soonest = Infinity;
            for (const q of items) {
                if (q.tier !== currentTier) continue;
                let px = q.position.x, py = q.position.y, steps = 0;
                for (let k = 0; k < 4; k++) { steps = Math.max(0, (py - q.currentRadius - r - y0) / SWIRL.drop); px = q.position.x + q.velocity.x * steps; py = q.position.y + q.velocity.y * steps; }
                if (clampX(px, currentTier) !== px) continue;   // not under the mouth then
                let blocked = false;
                for (const c of items) {
                    if (c === q || c.tier === currentTier) continue;
                    const s2 = Math.max(0, (c.position.y - c.currentRadius - r - y0) / SWIRL.drop), cx = c.position.x + c.velocity.x * s2, cy = c.position.y + c.velocity.y * s2;
                    if (cy < py && Math.abs(cx - px) < r + c.currentRadius + 3) { blocked = true; break; }
                }
                if (!blocked && steps < soonest) { soonest = steps; x = px; }
            }
            return x;
        };
        let step = 0, n = 0, aimed = 0, waited = 0, since = 0, items = 0, itemsN = 0, most = 0, overSteps = 0, saves = 0, wasOver = false, squeezed = 0, outMost = 0, wrong = 0;
        const wall = SWIRL.ring - SWIRL.edge;
        const t0 = Date.now();
        while (!isGameOver && n < 5000 && step < limit && Date.now() - t0 < 60000) {
            Engine.update(engine, 1000 / 60); step++; since++;
            if (step % 20 === 0) { items += swirlCount; itemsN++; if (swirlSqueeze < 1) squeezed++; }
            most = Math.max(most, swirlCount);
            // what must hold at every step: every item a real place, its middle inside the wall, the seats counted right
            const all = gems(), landed = all.filter(b => !b.isDropping && !b.isMerging);
            for (const b of landed) { if (!isFinite(b.position.x) || !isFinite(b.position.y)) wrong++; else if (b.orbit && Math.hypot(b.orbit.ex, b.orbit.ey) < 1) outMost = Math.max(outMost, (mid(b) + b.currentRadius) / wall); }   // (once it is at its place)
            if (landed.every(b => b.orbit) && (swirlCount !== landed.filter(b => !b.meeting).length || swirlOrder.length !== landed.length)) wrong++;   // (an item made at the end of this step has no orbit yet)
            const over = swirlCount > SWIRL.seats;
            if (over) overSteps++;
            if (wasOver && !over && !isGameOver) saves++;
            wasOver = over;
            if (since < 40 || gems().some(b => b.isDropping)) continue;   // one at a time, and a breath between two
            const x = aim(), free = SWIRL.seats - swirlCount;
            if (x === null && waited < wait * (free <= 1 ? 3 : 1)) { waited++; continue; }   // (it waits longer when the jar is all but full)
            dropX = clampX((x !== null ? x : SWIRL.x + (bot() - 0.5) * 200) + (bot() - 0.5) * 2 * err, currentTier);
            dropFruit(); n++; waited = 0; since = 0;
            if (x !== null) aimed++;
        }
        out.push({ score, drops: n, top: maxTier + 1, merges, aimed, mins: step / 78 / 60, items: items / Math.max(1, itemsN), most, saves, combo: best, squeezed: squeezed / Math.max(1, itemsN), over: isGameOver ? 1 : 0, outMost, wrong });
    }
    return out;
}

(async () => {
    const browser = await chromium.launch();
    const seeds = Array.from({ length: GAMES }, (_, i) => 1000 + i * 37);
    for (const v of VARIANTS) {
        const t0 = Date.now();
        const parts = await Promise.all(Array.from({ length: WORKERS }, (_, w) => seeds.filter((_, i) => i % WORKERS === w)).map(async chunk => {
            if (!chunk.length) return [];
            const page = await open(browser, 'atoms', { setup: v.swirl ? { swirl: v.swirl } : null, query: v.query || '' });
            page.on('pageerror', e => console.error('page error', e.message));
            const r = await page.evaluate(playGames, [chunk, v.err === undefined ? 10 : v.err, v.wait === undefined ? 200 : v.wait, v.limit || 150000]);
            await page.context().close();
            return r;
        }));
        const all = parts.flat(), mean = k => all.reduce((a, r) => a + r[k], 0) / all.length, sorted = k => all.map(r => r[k]).sort((a, b) => a - b);
        console.log(v.name.padEnd(16), JSON.stringify({ games: all.length, unfinished: all.filter(r => !r.over).length, drops: Math.round(mean('drops')), dropsMin: sorted('drops')[0], dropsMed: sorted('drops')[all.length >> 1],
            score: Math.round(mean('score')), top: +mean('top').toFixed(2), topMax: sorted('top')[all.length - 1], mins: +mean('mins').toFixed(1), items: +mean('items').toFixed(1), most: +mean('most').toFixed(1),
            saves: +mean('saves').toFixed(1), combo: +mean('combo').toFixed(1), hit: +(mean('merges') ? mean('aimed') / mean('drops') : 0).toFixed(2), squeezed: +mean('squeezed').toFixed(3),
            furthest: +Math.max(...all.map(r => r.outMost)).toFixed(3), wrong: all.reduce((a, r) => a + r.wrong, 0) }), `(${Math.round((Date.now() - t0) / 1000)} s)`);
    }
    await browser.close();
})();
