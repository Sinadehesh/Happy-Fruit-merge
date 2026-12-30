// A bot plays whole games, fast-forwarded and never drawn, to see how long a game lasts, how much it scores and how
// often Fever and the Rainbow gem come: for the numbers of the quests, of Gem Rush and of the missions.
//   node tools/bench.js [sets, e.g. rocks,atoms or all] [games of each] [skill: low, mid or high] [json: what to change]
//   what to change: { "fever": false, "rainbow": false, "rush": true (90 seconds, played fast), "wait": steps between two drops,
//   "heat": { numbers of HEAT in game.js }, "blind": true (a bot that does not mind the heat of the Volcano Gems) }
// It drops onto a gem like the one in hand if it can see one from above, or else where the pile is low, best beside a gem
// one level up; skill is how often it looks and how well it aims. REACH=1 also prints the numbers missions.js is made with. The drops are the same for the same game number, so two
// runs with other rules can be compared.
const { chromium, open } = require('./tests/lib.js');
const ALL = ['rocks', 'crystal', 'ocean', 'royal', 'cosmic', 'volcano', 'pixel', 'odd', 'cyber', 'neon', 'pets', 'atoms'];
const sets = !process.argv[2] || process.argv[2] === 'all' ? ALL : process.argv[2].split(',');
const GAMES = +(process.argv[3] || 24), SKILL = process.argv[4] || 'mid', CHANGE = JSON.parse(process.argv[5] || '{}');
const WORKERS = +(process.env.AT_ONCE || 4);
const SKILLS = { low: { looks: 0.6, err: 26, wait: 105 }, mid: { looks: 0.88, err: 13, wait: 92 }, high: { looks: 0.98, err: 6, wait: 84 } };

function playGames([seeds, skill, change]) {
    Runner.stop(runner); window.requestAnimationFrame = () => 0; saving = false;
    const rng = seed => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
    if (FEVER && change.fever === false) FEVER.times = 1;
    if (RAINBOW) RAINBOW.odds = change.rainbow === false ? 0 : 50;
    if (HEAT && change.heat) Object.assign(HEAT, change.heat);
    if (window.FX) for (const k of Object.keys(FX)) if (typeof FX[k] === 'function' && k !== 'lava') FX[k] = () => {};   // (nothing is drawn)
    const wait = change.wait || (change.rush ? 46 : skill.wait), out = [];
    let g = null;
    onGame('merge', (tier, points, n) => { g.merges++; g.top = Math.max(g.top, tier + 1); g.combo = Math.max(g.combo, n); g.made[tier] = (g.made[tier] | 0) + 1; if (fever > 0) g.hot += points; g.since++; g.chain = Math.max(g.chain, g.since); });
    onGame('fever', on => { if (on) g.fevers++; });
    onGame('rainbow', what => { if (what === 'merge') g.rainbows++; });
    for (const seed of seeds) {
        const drops = rng(seed), bot = rng(seed * 7919 + 13), world = rng(seed * 31 + 5);
        newGame(); saving = false;   // (as the player starts one: the lava is low again, the beat starts anew...)
        Math.random = world;
        randomDropTier = () => Math.floor(drops() * (SWIRL ? swirlDrops() : DROPS));
        g = { seed, merges: 0, top: 0, combo: 0, fevers: 0, hot: 0, rainbows: 0, drops: 0, since: 0, chain: 0, run: 0, row: 0, low: 99, made: [] };
        currentTier = randomDropTier(); nextTier = randomDropTier();
        const reach = b => FLOAT ? GAME_HEIGHT - b.bounds.max.y : b.bounds.min.y;
        const fall = (x, r, items) => {   // the first gem met by one of size r let go at x: [the gem, how high it rests]
            let best = null, y = GAME_HEIGHT - r;
            for (const b of items) {
                const dx = Math.abs(b.position.x - x), R = b.currentRadius + r;
                if (dx >= R) continue;
                const at = flipY(b.position.y) - Math.sqrt(R * R - dx * dx);
                if (at < y) { y = at; best = b; }
            }
            return [best, y];
        };
        const aim = () => {
            const items = gems().filter(b => !b.isDropping && !b.isMerging), r = TIERS[currentTier];
            if (bot() > skill.looks) return clampX(20 + bot() * 410, currentTier);
            let x = null, best = -Infinity;
            for (let k = 0; k <= 27; k++) {
                const cx = clampX(15 + k * 420 / 27, currentTier), [b, y] = fall(cx, r, items);
                let v = y * 0.5 + bot() * 20 - (y < DANGER_Y + r ? 200 : 0);
                if (rainbow.now) v += b && b.tier < TIERS.length - 1 ? b.tier * 60 : -100;
                else if (b && b.tier === currentTier) v += 260 - Math.abs(cx - b.position.x) * 0.6;
                else if (b && b.tier === currentTier + 1) v += 50;
                else if (b && b.tier > currentTier) v += 15;
                else if (b) v -= 45;   // (a small one under it is buried)
                if (HEAT && !change.blind && !rainbow.now && !(b && b.tier === currentTier) && HEAT.stands[currentTier] < 1) v -= Math.max(0, y - safeFrom(currentTier)) * 1.6;   // (it would melt there)
                if (TWINS) { const [, x2] = twinSpots(cx, currentTier, currentMate), [c, y2] = fall(x2, TIERS[currentMate], items); v += y2 * 0.3 + (c && c.tier === currentMate ? 220 : c && c.tier < currentMate ? -30 : 0); }
                if (v > best) { best = v; x = cx; }
            }
            return x;
        };
        const aimSwirl = () => {   // where the item in hand meets its like, or null
            const items = gems().filter(b => !b.isDropping && !b.isMerging && b.orbit), r = TIERS[currentTier], y0 = spawnY(currentTier);
            let x = null, soonest = Infinity;
            for (const q of items) {
                if (rainbow.now ? q.tier < 4 : q.tier !== currentTier) continue;
                let px = q.position.x, py = q.position.y, steps = 0;
                for (let k = 0; k < 4; k++) { steps = Math.max(0, (py - q.currentRadius - r - y0) / SWIRL.drop); px = q.position.x + q.velocity.x * steps; py = q.position.y + q.velocity.y * steps; }
                if (clampX(px, currentTier) !== px) continue;
                if (items.some(c => { if (c === q || c.tier === currentTier) return false; const s2 = Math.max(0, (c.position.y - c.currentRadius - r - y0) / SWIRL.drop), cx = c.position.x + c.velocity.x * s2, cy = c.position.y + c.velocity.y * s2; return cy < py && Math.abs(cx - px) < r + c.currentRadius + 3; })) continue;
                if (steps < soonest) { soonest = steps; x = px; }
            }
            return x;
        };
        let step = 0, since = 0, waited = 0, due = wait;
        const limit = change.rush ? 90 * 60 * SPEED : 60 * 60 * SPEED * 25, t0 = Date.now();
        while (!isGameOver && step < limit && Date.now() - t0 < 50000) {
            Engine.update(engine, 1000 / 60); step++; since++;
            if (since < due) continue;
            if (g.drops >= 20) g.low = Math.min(g.low, gems().length);
            if (SWIRL) {
                if (gems().some(b => b.isDropping)) continue;
                const x = aimSwirl(), free = SWIRL.seats - swirlCount;
                if (x === null && waited < (skill.err < 10 ? 200 : skill.err < 20 ? 110 : 30) * (free <= 1 ? 3 : 1)) { waited++; continue; }
                dropX = clampX((x !== null ? x : SWIRL.x + (bot() - 0.5) * 200) + (bot() - 0.5) * 2 * skill.err * 1.3, currentTier);
            } else dropX = clampX(aim() + (bot() + bot() + bot() - 1.5) * 1.15 * skill.err, currentTier);
            if (g.drops) { g.run = g.since ? g.run + 1 : 0; g.row = Math.max(g.row, g.run); }   // (drops in a row that each merged something)
            g.since = 0; dropFruit(); g.drops++; since = waited = 0; due = wait * (0.75 + bot() * 0.5);
        }
        delete g.since; delete g.run;
        out.push({ ...g, score, mins: step / 60 / SPEED / 60, over: isGameOver ? 1 : 0, reason: isGameOver });
    }
    return out;
}
const at = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

(async () => {
    const browser = await chromium.launch(), jobs = [], results = Object.fromEntries(sets.map(s => [s, []]));
    const seeds = Array.from({ length: GAMES }, (_, i) => 1000 + i * 37), part = Math.max(2, Math.ceil(GAMES / Math.max(2, Math.ceil(WORKERS * 2 / sets.length))));
    for (const s of sets) for (let i = 0; i < seeds.length; i += part) jobs.push([s, seeds.slice(i, i + part)]);
    const t0 = Date.now(), errs = new Set();
    await Promise.all(Array.from({ length: WORKERS }, async () => {
        while (jobs.length) {
            const [s, chunk] = jobs.shift(), p = await open(browser, s, { rainbow: true });
            results[s].push(...await p.evaluate(playGames, [chunk, SKILLS[SKILL], CHANGE]));
            p.errs.forEach(e => errs.add(s + ': ' + e));
            await p.context().close();
        }
    }));
    await browser.close();
    if (process.env.JSON_OUT) require('fs').writeFileSync(process.env.JSON_OUT, JSON.stringify(results));
    console.log(`${SKILL} bot, ${GAMES} games of each set, ${JSON.stringify(CHANGE)}, ${Math.round((Date.now() - t0) / 1000)} s`);
    console.log('set      score: 1 in 10  half  1 in 10 above | min  drops  top gem | combo half/best 1 in 10 | fevers  points in it | rainbow | chain | jar emptied to');
    for (const s of sets) {
        const r = results[s], col = k => r.map(x => x[k]), f = (n, w) => String(Math.round(n)).padStart(w);
        console.log(s.padEnd(8), f(at(col('score'), 0.1), 12), f(at(col('score'), 0.5), 6), f(at(col('score'), 0.9), 8), '      |', mean(col('mins')).toFixed(1), f(mean(col('drops')), 5), '  ', mean(col('top')).toFixed(1).padStart(4), '  |',
            f(at(col('combo'), 0.5), 7), '/', f(at(col('combo'), 0.9), 2), '            |', mean(col('fevers')).toFixed(1).padStart(4), f(100 * mean(r.map(x => x.hot / Math.max(1, x.score))), 8) + ' %    |', mean(col('rainbows')).toFixed(1).padStart(4),
            '  |', f(at(col('chain'), 0.5), 3), '  |', f(at(col('low'), 0.5), 3), r.every(x => x.over) ? '' : ` (${r.filter(x => !x.over).length} did not end)`);
    }
    if (process.env.REACH) for (const s of sets) {   // what half of the games get to, as REACH in missions.js wants it, and the gems made in a game by level
        const r = results[s], half = k => at(r.map(x => x[k]), 0.5);
        console.log(`${s}: { score: ${Math.round(half('score') / 1000) * 1000}, combo: ${half('combo')}, chain: ${half('chain')}, row: ${half('row')}, empty: ${half('low')}, fevers: ${half('fevers')} }  made: ` + [4, 5, 6, 7, 8, 9, 10].map(l => `level ${l} ${mean(r.map(x => x.made[l - 1] | 0)).toFixed(1)}`).join(', '));
    }
    if (errs.size) console.log('errors:', [...errs].join(' | '));
})();
