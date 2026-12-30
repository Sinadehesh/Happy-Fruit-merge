// The Crystal Cave's blast: it throws the gems near a merge away, but never out of the jar.
//   node tools/tests/crystal_test.js
const { chromium, open, checker } = require('./lib.js');
const ok = checker();
(async () => {
    const browser = await chromium.launch();
    // whole games of a simple bot, seeded: how high and for how long does a gem fly?
    const play = async seeds => {
        const p = await open(browser, 'crystal');
        const r = await p.evaluate(seeds => {
            Runner.stop(runner); saving = false;
            const out = { drops: 0, high: 0, out: 0, away: 0, merges: 0 };
            onGame('merge', () => out.merges++);
            for (const seed of seeds) {
                let s = seed; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; Math.random = rnd;
                clearJar(); saving = false; currentTier = Math.floor(rnd() * 5); nextTier = Math.floor(rnd() * 5); const gone = new Map();   // (the same gems in hand every time)
                for (let n = 0, steps = 0; n < 90 && !isGameOver && steps < 5000; n++) {
                    for (let i = 0; i < 40 && !isGameOver; i++, steps++) {
                        Engine.update(engine, 1000 / 60);
                        const rests = new Set();   // (gems that touch another one: they fly no more, a full pile reaches over the rim too)
                        for (const c of engine.pairs.list) if (c.isActive && !c.bodyA.isStatic && !c.bodyB.isStatic) { rests.add(c.bodyA.id); rests.add(c.bodyB.id); }
                        for (const g of gems()) {
                            const { x, y } = g.position, r = TIERS[g.tier];
                            out.high = Math.max(out.high, (-y - r) / r);   // 0: its lower edge at the rim, so just out of sight
                            const [up, side] = gone.get(g.id) || [0, 0], now = [y < 0 && !rests.has(g.id) ? up + 1 : 0, x < 0 || x > GAME_WIDTH || y > GAME_HEIGHT ? side + 1 : 0];
                            gone.set(g.id, now); out.away = Math.max(out.away, now[0]); out.out = Math.max(out.out, now[1]);
                        }
                    }
                    const like = gems().filter(q => q.tier === currentTier && !q.isDropping && !q.isMerging)[0];
                    dropX = clampX(like && rnd() < 0.7 ? like.position.x : 30 + rnd() * 390, currentTier);
                    dropFruit(); out.drops++;
                }
            }
            return out;
        }, seeds);
        await p.context().close();
        return { ...r, errs: p.errs };
    };
    const rs = await Promise.all([play([1, 2, 3, 4]), play([5, 6, 7, 8])]);
    const most = k => Math.max(...rs.map(r => r[k])), sum = k => rs.reduce((a, r) => a + r[k], 0);
    ok('no gem is ever thrown far over the rim', most('high') <= 3.5, `${sum('drops')} drops, ${sum('merges')} merges in 8 games, highest ${most('high').toFixed(2)} of its radius over it`);
    ok('nor through a wall or the floor', most('out') <= 3, `longest outside: ${most('out')} steps (a growing gem may squeeze one for a moment)`);
    ok('and it is back within a second', most('away') <= 60, `longest in the air over the top edge: ${most('away')} steps`);
    // and it is still a blast: gems beside a big merge fly
    const p = await open(browser, 'crystal');
    const up = await p.evaluate(() => {
        Runner.stop(runner); clearJar();
        const small = [40, 410].map(x => put(x, 610, 1)); put(175, 560, 5); put(275, 560, 5);   // (these two touch, and merge)
        const y0 = small.map(g => g.position.y); let best = 0;
        for (let i = 0; i < 90; i++) { run(1); small.forEach((g, k) => { best = Math.max(best, y0[k] - g.position.y); }); }
        return best;
    });
    ok('a merge still throws its neighbours up', up > 60, `${Math.round(up)} px`);
    ok('no errors', rs.every(r => !r.errs.length) && !p.errs.length, p.errs.concat(...rs.map(r => r.errs)).join('|'));
    await browser.close();
    process.exit(ok.done() ? 1 : 0);
})();
