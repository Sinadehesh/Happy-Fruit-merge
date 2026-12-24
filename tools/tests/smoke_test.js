// Every gem set and every mode is opened and played for a while by a simple bot: nothing may throw, no file may be
// missing, every item must stay a real place on the board, and a saved game must come back.
//   node tools/tests/smoke_test.js          (the game served at BASE, default http://localhost:8765)
const { chromium, BASE, open, play, helpers, checker } = require('./lib.js');
const ok = checker();
const DROPS = +(process.env.DROPS || 45);
// PART=1/4 runs the first quarter of the checks, PART=2/4 the second... (run_all.js runs the four at the same time)
const [PART, PARTS] = (process.env.PART || '1/1').split('/').map(Number);
let nth = 0;
const mine = () => nth++ % PARTS === PART - 1;

// plays `drops` drops (onto a like when there is one, else anywhere), stepping the game itself, and says how it went
function playSome(drops) {
    Runner.stop(runner);
    let s = 777; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    let n = 0, steps = 0, bad = 0, merges = 0;
    onGame('merge', () => merges++);
    while (n < drops && !isGameOver && steps < 60000) {
        for (let i = 0; i < 45 && !isGameOver; i++) { Engine.update(engine, 1000 / 60); steps++; }
        if (isGameOver || gems().some(g => g.isDropping) && steps % 4) continue;
        const like = gems().filter(g => g.tier === currentTier && !g.isDropping && !g.isMerging)[0];
        dropX = clampX(like && rnd() < 0.7 ? like.position.x + like.velocity.x * 12 : 30 + rnd() * 390, currentTier);
        dropFruit(); n++;
        for (const g of gems()) if (!isFinite(g.position.x) || !isFinite(g.position.y) || Math.abs(g.position.x) > 2000 || Math.abs(g.position.y) > 4000) bad++;
    }
    for (let i = 0; i < 200 && !isGameOver; i++) Engine.update(engine, 1000 / 60);
    return { drops: n, merges, bad, over: isGameOver, score, items: gems().length, skin: SKIN ? SKIN.id : MODE, sprites: SPRITES.length, shapes: SPRITES.every(sp => !!SHAPES[sp]),
        rule: ['SWIRL', 'WAVE', 'RUBBER', 'BLOCKS', 'WIRES', 'BEAT', 'HEAT', 'CALL', 'TWINS', 'FLOAT', 'WATER', 'GLITCH'].filter(k => { try { return !!eval(k); } catch (e) { return false; } }).join('+') || '-' };
}

(async () => {
    const browser = await chromium.launch();
    const skins = ['rocks', 'crystal', 'ocean', 'royal', 'cosmic', 'volcano', 'pixel', 'odd', 'cyber', 'neon', 'pets', 'atoms'];
    for (const skin of skins) {
        if (!mine()) continue;
        const p = await open(browser, skin);
        const r = await p.evaluate(playSome, DROPS);
        // the game is saved and comes back as it was
        const saved = await p.evaluate(() => { if (isGameOver) return null; saving = true; saveGame(); return { score, items: gems().filter(g => !g.isMerging).map(g => g.tier).sort().join('') }; });
        let back = null;
        if (saved) { await p.goto(BASE + '/gems/?again'); await p.waitForFunction(() => typeof engine !== 'undefined'); await p.waitForTimeout(800); await play(p); await helpers(p);
            back = await p.evaluate(() => ({ score, items: gems().map(g => g.tier).sort().join('') })); await p.waitForTimeout(700); }
        // (the game runs on as soon as it is back, so a merge or two may have followed: then the score is higher and the items fewer)
        const same = !saved || (!!back && (back.score === saved.score ? back.items === saved.items : back.score > saved.score && back.items.length < saved.items.length && back.items.length > 0));
        ok(`${skin}: ${r.drops} drops, ${r.merges} merges, ${r.items} items, score ${r.score}${r.over ? ', over' : ''} (${r.rule})`,
            r.skin === skin && r.sprites === 12 && r.shapes && r.bad === 0 && r.drops > 5 && r.merges > 0 && same && p.errs.length === 0 && p.bad.length === 0,
            [p.errs.join('|'), p.bad.join('|'), same ? '' : `saved ${JSON.stringify(saved)} back ${JSON.stringify(back)}`].filter(Boolean).join(' ; '));
        await p.context().close();
    }
    // the modes: Gem Rush, the Daily Challenge, Gem Mine stages (one early, one late), each with a plain set and with the atoms
    for (const [skin, query] of [['rocks', '?rush'], ['atoms', '?rush'], ['rocks', '?daily'], ['atoms', '?daily'], ['rocks', '?mine=1'], ['volcano', '?mine=9'], ['atoms', '?mine=17']]) {
        if (!mine()) continue;
        const p = await open(browser, skin, { query });
        const r = await p.evaluate(playSome, 30);
        ok(`${skin} ${query}: ${r.drops} drops, ${r.merges} merges, score ${r.score}${r.over ? ', over' : ''} (${r.rule})`, r.skin === skin && r.bad === 0 && r.drops > 3 && p.errs.length === 0 && p.bad.length === 0, p.errs.concat(p.bad).join('|'));
        await p.context().close();
    }
    // the menu, the Collection and the settings open without a hitch
    if (mine()) {
    const p = await open(browser, 'rocks');
    const ui = await p.evaluate(() => { Meta.openMenu(); renderSets(); return { cards: document.querySelectorAll('.set-card').length, notes: [...document.querySelectorAll('.set-card .set-note')].filter(n => n.textContent.length > 10).length, menu: !!document.getElementById('menu-play') }; });
    ok(`the menu and the Collection: ${ui.cards} sets, ${ui.notes} with a note`, ui.cards === 12 && ui.notes === 11 && ui.menu && p.errs.length === 0, p.errs.join('|'));
    await p.context().close();
    }
    // the fruit game at the root of the site shares the code
    if (mine()) {
    const p = await open(browser, 'rocks', { path: '/' });
    const f = await p.evaluate(playSome, 30);
    ok(`the fruit game: ${f.drops} drops, ${f.merges} merges, score ${f.score} (${f.rule})`, f.skin === 'fruit' && f.rule === '-' && f.bad === 0 && f.merges > 0 && p.errs.length === 0 && p.bad.length === 0, p.errs.concat(p.bad).join('|'));
    await p.context().close();
    }
    await browser.close();
    process.exit(ok.done() ? 1 : 0);
})();
