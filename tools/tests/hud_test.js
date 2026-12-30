// The HUD (hud.js): the fire that a combo feeds and that starts Fever, the line when the jar is full, the way to the best.
//   node tools/tests/hud_test.js [gauge] [line] [crown] [places]          (nothing named: all)
const { chromium, open, checker } = require('./lib.js');
const ok = checker();

async function gauge(browser) {
    const p = await open(browser, 'rocks', { storage: { 'told.fever': '1' } });
    const r = await p.evaluate(() => {
        Runner.stop(runner); clearJar(); combo = 0; score = 0;
        const g = document.getElementById('gauge'), out = {}, said = [], ended = [];
        const old = showToast; showToast = t => { said.push(t); old(t); };
        onGame('comboBreak', n => ended.push(n));
        const merge = n => { for (let i = 0; i < n; i++) { mergeGems(put(120, 300, 1), put(170, 300, 1)); gems().forEach(b => Composite.remove(engine.world, b)); run(1); } };
        const at = () => ({ cls: [...g.classList].filter(c => !['fed', 'lit', 'gone'].includes(c)).join(' '), worth: document.getElementById('worth').textContent, arc: parseFloat(g.querySelector('.arc').getAttribute('stroke-dasharray')) });
        document.querySelectorAll('#mission-card').forEach(e => e.classList.remove('mi-on'));   // (nothing is explained beside the card with the missions)
        run(1); out.cold = at(); merge(3); out.three = at(); merge(5); out.eight = at();
        dropsWithoutMerge = 1; run(1); out.low = at(); dropsWithoutMerge = 2; run(1); out.last = at(); dropsWithoutMerge = 0;
        merge(2); out.fever = at(); run(FEVER.steps / 2); out.half = at(); run(FEVER.steps / 2 + 2); out.after = at();
        const x = at; breakCombo(); run(1); out.over = x(); out.ended = ended.join(); merge(1); breakCombo(); out.one = ended.join();
        merge(5); breakCombo(); run(1); merge(5); breakCombo(); run(1); merge(5); out.said = said.filter(t => /Fever/.test(t));
        out.told = localStorage.getItem('gemJar.told.fever');
        return out;
    });
    ok('no combo: a cold fire, no number', r.cold.cls === 'cold' && r.cold.worth === '' && r.cold.arc === 0, JSON.stringify(r.cold));
    ok('three merges: a third of the ring, what the next is worth', r.three.arc === 30 && r.three.worth === '\u00d71.4' && r.three.cls === '', JSON.stringify(r.three));
    ok('near the end it stirs', r.eight.cls === 'near' && r.eight.arc === 80 && r.eight.worth === '\u00d72.4', JSON.stringify(r.eight));
    ok('drops that merge nothing make it small, then smaller', r.low.cls === 'low' && r.last.cls === 'last', `${r.low.cls}, ${r.last.cls}`);
    ok('Fever: the doubled number, the ring runs out', r.fever.cls === 'fever' && r.fever.worth === '\u00d75.6' && r.fever.arc >= 98 && Math.abs(r.half.arc - 50) <= 3, JSON.stringify([r.fever, r.half]));
    ok('after it the ring begins again', r.after.arc === 0 && r.after.worth === '\u00d72.8', JSON.stringify(r.after));
    ok('a combo that ends puts it out, and says how long it was', r.over.cls === 'cold' && r.ended === '10' && r.one === '10', `${r.ended} | ${r.one}`);
    ok('it is explained at half way, three times in all', r.said.length === 2 && r.said[0] === '5 more in a row: Fever!' && r.told === '3', JSON.stringify([r.said, r.told]));
    ok('no errors', !p.errs.length, p.errs.join('|'));
    await p.context().close();
}

async function line(browser, skin) {
    const p = await open(browser, skin);
    const r = await p.evaluate(() => {
        Runner.stop(runner); clearJar(); score = 0;
        const out = { k: [], saved: [], beats: [] }, d = document.getElementById('danger');
        const play = Sound.play; Sound.play = (n, ...a) => { if (n === 'danger') out.beats.push(a[0]); if (n === 'saved') out.beats.push('saved'); play(n, ...a); };
        onGame('danger', k => out.k.push(k)); onGame('saved', k => out.saved.push(+k.toFixed(2)));
        const hold = steps => { const g = put(225, FLOAT ? GAME_HEIGHT - 60 : 60, 3); for (let i = 0; i < steps; i++) { Body.setPosition(g, { x: 225, y: FLOAT ? GAME_HEIGHT - 60 : 60 }); Body.setVelocity(g, { x: 0, y: 0 }); run(1); } const on = d.classList.contains('on'); Composite.remove(engine.world, g); run(2); return on; };
        out.on = hold(40); out.off = !d.classList.contains('on'); out.first = [...out.beats]; out.beats.length = 0;
        run(700); hold(120); out.late = [...out.beats]; out.word = d.classList.contains('saved');
        out.max = Math.max(...out.k); out.end = out.k[out.k.length - 1]; out.over = isGameOver;
        put(225, FLOAT ? 640 - 190 : 190, 3); run(13); out.near = +board.style.getPropertyValue('--near');
        return out;
    });
    ok(`${skin}: the line shows how the time runs, and is calm again`, r.on && r.off && r.max > 0.6 && r.end === 0 && !r.over, JSON.stringify([r.on, r.off, r.max, r.end]));
    ok(`${skin}: a heartbeat at each third; got out late: saved`, r.first.length === 1 && r.late.length === 3 && r.late[2] === 'saved' && r.word && r.saved.length === 2, JSON.stringify([r.first, r.late, r.saved]));
    ok(`${skin}: the line shows more as the pile comes near`, r.near >= 0.8, r.near);
    ok(`${skin}: no errors`, !p.errs.length, p.errs.join('|'));
    await p.context().close();
}

async function crown(browser) {
    const p = await open(browser, 'rocks', { storage: { 'best.set.rocks': '9000', best: '9000' } });
    const r = await p.evaluate(() => {
        Runner.stop(runner); clearJar();
        const out = { words: [], best: startBest }, box = document.getElementById('best-box'), bar = box.querySelector('#best-bar i'), word = FX.word;
        FX.word = (t, ...a) => { out.words.push(t); word(t, ...a); };
        const to = s => { score = s; run(1); return [bar.style.transform, box.classList.contains('close')].join(); };
        out.a = to(4500); out.b = to(8000); out.none = out.words.length; out.c = to(9100); to(9200); out.d = [...out.words];
        score = 123456; run(1); out.long = scoreEl.classList.contains('long');
        return out;
    });
    ok('a bar shows the way to the best, the crown stirs when it is close', r.a === 'scaleX(0.5),false' && r.b === 'scaleX(0.89),true' && r.c === 'scaleX(1),false', JSON.stringify(r));
    ok('past it: said once', r.none === 0 && r.d.join() === 'NEW BEST!', r.d.join());
    await p.context().close();
}

async function places(browser) {   // nothing covers the score, on small and tall phones; and where the gauge is not
    for (const [w, h] of [[360, 560], [360, 640], [412, 915], [1280, 800]]) {
        const p = await open(browser, 'rocks');
        await p.setViewportSize({ width: w, height: h });
        const r = await p.evaluate(async () => {
            const box = id => document.getElementById(id).getBoundingClientRect(), y0 = box('board').y;
            Runner.stop(runner); score = shownScore = 288888; scoreEl.textContent = score; run(1);
            await new Promise(done => setTimeout(done, 200));
            const g = box('gauge'), s = document.createRange(); s.selectNodeContents(scoreEl);
            return { gap: Math.round(s.getBoundingClientRect().x - g.right), high: g.height <= box('score-row').height + 0.5, moved: Math.round(box('board').y - y0) };
        });
        ok(`${w}x${h}: six figures fit beside the gauge, the jar stays where it is`, r.gap >= 4 && r.high && r.moved === 0, JSON.stringify(r));
        await p.context().close();
    }
    const g = await open(browser, 'rocks', { query: '?rush' });
    const s = await g.evaluate(() => { Runner.stop(runner); clearJar(); const at = x => { score = x; run(1); return document.querySelectorAll('#rush-goal img.on').length + ' ' + document.querySelector('#rush-goal b').textContent; }; return [at(0), at(rushStars[0]), at(rushStars[1] + 5), at(rushStars[2])].join(', '); });
    ok('Gem Rush: the stars, and what the next one takes', s === '0 10,000, 1 14,000, 2 18,000, 3 All three!' && !g.errs.length, s + g.errs.join('|'));
    await g.context().close();
    const m = await open(browser, 'rocks', { query: '?mine=3' });
    ok('the Gem Mine has the line, but no fire', await m.evaluate(() => !document.getElementById('gauge') && !!document.getElementById('danger')) && !m.errs.length, m.errs.join('|'));
    await m.context().close();
    const f = await open(browser, 'rocks', { path: '/' });
    ok('the fruit game is as it was', await f.evaluate(() => !document.getElementById('gauge') && !document.getElementById('danger') && !document.getElementById('best-bar')) && !f.errs.length, f.errs.join('|'));
    await f.context().close();
}

(async () => {
    const browser = await chromium.launch();
    const only = process.argv.slice(2), parts = { gauge: [() => gauge(browser)], line: [() => line(browser, 'rocks'), () => line(browser, 'cosmic')], crown: [() => crown(browser)], places: [() => places(browser)] };
    const jobs = Object.keys(parts).filter(k => !only.length || only.includes(k)).flatMap(k => parts[k]);
    await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await jobs.shift()(); }));
    await browser.close();
    process.exit(ok.done() ? 1 : 0);
})();
