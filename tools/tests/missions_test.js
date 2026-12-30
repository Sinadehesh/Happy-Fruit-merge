// MISSIONS (missions.js): every kind counts right, the reward comes once, what is saved lasts (and nothing wrong gets in
// from it), a set in which a mission cannot be done gets another, and the modes with goals of their own have none.
//   node tools/tests/missions_test.js
const { chromium, open, checker } = require('./lib.js');
const ok = checker();
const ALL = ['rocks', 'crystal', 'ocean', 'royal', 'cosmic', 'volcano', 'pixel', 'odd', 'cyber', 'neon', 'pets', 'atoms'];
const m = (k, n, more = {}) => ({ k, n, have: 0, from: 0, done: false, ...more });
const save = (list, more = {}) => ({ missions: { v: 1, sets: 0, step: 5, due: null, list, ...more } });
const list = p => p.evaluate(() => Missions.list().map(x => ({ text: x.text, have: x.have, need: x.need, done: x.done })));

(async () => {
    const browser = await chromium.launch(), errs = [];
    const page = async (skin, opt) => { const p = await open(browser, skin, opt); p.ended = async () => { errs.push(...p.errs.map(e => `${skin} ${opt && opt.query || ''}: ${e}`)); await p.context().close(); }; return p; };
    const drops = p => p.evaluate(() => {   // drop one of a level on the gem at x, or where there is none; then let it settle
        window.drop = (tier, x) => { currentTier = tier; dropX = x; dropFruit(); run(110); };
        window.evs = []; onGame('mission', i => evs.push(`one ${i}`)); onGame('missions', n => evs.push(`all ${n}`));
        window.M = Missions._; window.give = (...l) => { M.list = l.map(([k, n, t]) => ({ k, n, t, have: 0, from: 0, done: false })); };
        window.have = i => M.list[i].have; window.fresh = () => { clearJar(); score = 0; combo = 0; dropsWithoutMerge = 0; emitGame('restart'); };
    });

    // ---- counting
    let p = await page('rocks');
    await drops(p);
    let r = await p.evaluate(() => {
        const out = {};
        fresh(); give(['chain', 9], ['row', 9], ['combo', 40]);
        const [a, b, c] = TIERS, floor = GAME_HEIGHT;   // one on the other in the corner: one drop sets off three merges
        put(c, floor - c, 2); put(b, floor - 2 * c - b, 1); put(a, floor - 2 * c - 2 * b - a, 0); run(40);
        drop(0, a); out.chain = have(0); out.row1 = have(1); out.combo = have(2);
        drop(0, 400); out.rowBreaks = M.game.row; out.chainAfter = M.game.chain;   // (it merges nothing: the drop after it begins a new row)
        drop(1, 300); out.row0 = M.game.row; out.best = [have(0), have(1), have(2)];
        fresh(); give(['row', 9], ['make', 3, 1], ['score', 5000]);
        put(100, 620, 0); run(30); drop(0, 100); drop(1, 100); drop(2, 100); out.row3 = have(0);
        out.made = have(1); out.score = have(2) === score;   // (one of level 2 was made; the ones of other levels do not count)
        M.list[1].have = 2; fresh(); out.keeps = [have(1), have(0), have(2)];   // a new game: gems are counted across games, the rest starts again
        fresh(); give(['fever', 2], ['make', 9, 5], ['score', 90000]);
        for (let i = 0; i < FEVER.every; i++) { put(225, 620, 0); run(8); drop(0, 225); gems().forEach(g => Composite.remove(engine.world, g)); }   // (clearJar() would end the combo)
        out.fever = have(0);
        return out;
    });
    ok('merges from one drop, and the best combo', r.chain === 3 && r.combo === 3 && r.row1 === 1, JSON.stringify(r));
    ok('drops in a row: one that merges nothing ends it, the best stays', r.row0 === 0 && r.best[1] === 1 && r.row3 === 3, JSON.stringify(r));
    ok('only gems of its own level count, and the score of this game', r.made === 1 && r.score, JSON.stringify(r));
    ok('a new game: gems are counted on, the rest begins again', r.keeps.join() === '2,0,0', JSON.stringify(r));
    ok('Fever is counted when it starts', r.fever === 1, JSON.stringify(r));
    r = await p.evaluate(() => {
        const out = {};
        fresh(); give(['empty', 5], ['make', 9, 5], ['score', 90000]);
        for (let i = 0; i < 20; i++) { drop(0, 40 + (i % 5) * 90); if (i < 18) clearJar(); if (i === 17) out.early = M.list[0].done; }
        out.empty = M.list[0].done; out.drops = M.game.drops;
        fresh(); give(['rainbow', 2], ['make', 9, 5], ['score', 90000]);
        put(225, 600, 3); run(40); rainbow.now = true; currentTier = 0; dropX = gems()[0].position.x; dropFruit(); run(140); out.rainbow = have(0);
        const kinds = s => { const k = new Set(); for (let i = 0; i < 300; i++) M.threeFor(s, []).forEach(x => k.add(x.k)); return k; };
        out.before = kinds(M.TOP).has('saved'); emitGame('saved', 0.1); out.tremble = kinds(M.TOP).has('saved');
        emitGame('saved', 0.8); out.after = kinds(M.TOP).has('saved');
        fresh(); give(['saved', 1], ['make', 9, 5], ['score', 90000]); emitGame('saved', 0.2); out.no = M.list[0].done; emitGame('saved', 0.7); out.yes = M.list[0].done;
        return out;
    });
    ok('an emptied jar counts after 20 drops, not before', !r.early && r.empty && r.drops === 20, JSON.stringify(r));
    ok('a Rainbow gem that is used counts', r.rainbow === 1, JSON.stringify(r));
    ok('"save a full jar" is offered only once there is such a thing, and only a real one counts', !r.before && !r.tremble && r.after && !r.no && r.yes, JSON.stringify(r));

    // ---- undo: what the drop counted is taken back, what it finished stays
    r = await p.evaluate(() => {
        const out = {};
        fresh(); give(['row', 2], ['make', 5, 1], ['score', 90000]); evs.length = 0;
        put(100, 620, 0); run(30); drop(0, 100); out.one = [have(0), have(1)];
        undoLastDrop(); run(5); out.back = [have(0), have(1), M.game.row, M.game.drops];
        run(110); drop(0, 100); out.again = [have(0), have(1)];
        drop(1, 100); out.done = M.list[0].done; undoLastDrop(); run(5); out.stays = M.list[0].done;
        run(110); drop(1, 100); out.told = evs.filter(e => e === 'one 0').length;
        return out;
    });
    ok('a drop taken back counts nothing, and once when it is done again', r.one.join() === '1,1' && r.back.join() === '0,0,0,0' && r.again.join() === '1,1', JSON.stringify(r));
    ok('what it finished stays finished, and is told once', r.done && r.stays && r.told === 1, JSON.stringify(r));

    // ---- all three: new ones at once, the reward once, a Zap with the fifth
    r = await p.evaluate(async () => {
        const out = {}, wait = ms => new Promise(f => setTimeout(f, ms));
        fresh(); run(60); M.sets = 3; M.step = 2; give(['row', 1], ['make', 1, 1], ['score', 5]); evs.length = 0;
        const old = M.list, xp = Meta.P.xp;
        put(100, 620, 0); run(30); drop(0, 100);
        out.told = evs.join(); out.fresh = M.list !== old && M.list.every(x => !x.done); out.step = M.step; out.set = Missions.set;
        out.from = M.list.every(x => x.have === 0) && M.list.filter(x => x.k === 'score').every(x => x.from === score); out.due = M.due && M.due.xp; out.early = Meta.P.xp - xp < 100;
        const at = Meta.P.xp; window.dispatchEvent(new Event('pagehide')); out.paid = Meta.P.xp - at;   // (the page is left before the picture of the reward has arrived)
        window.dispatchEvent(new Event('pagehide')); await wait(300); M.pay(); out.once = Meta.P.xp - at;
        give(['row', 1], ['make', 1, 1], ['score', 5]); M.list.forEach(x => x.have = x.n - 1); M.game.row = 1; score += 50; M.list[1].have = 1; M.check();
        out.zapDue = M.due && M.due.zaps; const z0 = zaps; M.pay(); out.zap = zaps - z0; out.sets = M.sets;
        return out;
    });
    ok('one after the other they are told, then all three; new ones are there at once and begin at nothing', r.told.split(',').length === 4 && r.told.endsWith('all 4') && r.fresh && r.step === 3 && r.set === 5 && r.from, JSON.stringify(r));
    ok('the reward is kept until it is paid, and paid once', r.due === 2000 && r.early && r.paid === 2000 && r.once === 2000, JSON.stringify(r));
    ok('with every fifth three a Zap', r.sets === 5 && r.zapDue === 1 && r.zap === 1, JSON.stringify(r));

    // ---- the card in words: the game stands still, and there is never a wrong word or number in it
    r = await p.evaluate(() => {
        const out = { bad: [] };
        for (let s = 0; s <= M.TOP; s++) for (let i = 0; i < 12; i++) {
            M.step = s; M.list = M.threeFor(s, []);
            Missions.open(); const words = document.getElementById('mission-panel').innerText + Missions.list().map(x => x.text + x.have + x.need + x.part).join();
            if (/NaN|undefined|null|Infinity|\[object/.test(words)) out.bad.push(words);
            if (new Set(M.list.map(x => x.k)).size < 3) out.bad.push('two of a kind');
        }
        out.open = document.getElementById('mission-panel').classList.contains('show');
        document.querySelector('#mission-panel .btn-close').click(); out.shut = !document.getElementById('mission-panel').classList.contains('show');
        out.next = (() => { give(['score', 100], ['make', 4, 5], ['row', 5]); M.list[1].have = 3; return Missions.next().text; })();
        return out;
    });
    ok('the card in words at every step: no wrong number, three kinds', !r.bad.length && r.open && r.shut, r.bad.slice(0, 2).join(' / '));
    ok('next() is the one that is nearest', r.next === 'Make 4 of these', r.next);

    r = await p.evaluate(async () => {
        const wait = ms => new Promise(f => setTimeout(f, ms)); let n = 0; Events.on(engine, 'beforeUpdate', () => n++);
        Runner.run(runner, engine); await wait(200); const runs = n; Missions.open(); await wait(60); const at = n; await wait(250); const still = n - at;
        document.querySelector('#mission-panel .btn-close').click(); await wait(200); const on = n - at; Runner.stop(runner); return { runs, still, on };
    });
    ok('the game stands still behind the card, and goes on after it', r.runs > 0 && r.still === 0 && r.on > 0, JSON.stringify(r));

    // ---- the game in progress goes on after a reload; a broken value, or no storage, is no harm
    r = await p.evaluate(() => { fresh(); give(['row', 5], ['make', 5, 1], ['score', 9000]); put(100, 620, 0); run(30); drop(0, 100); drop(1, 100); Runner.stop(runner); window.dispatchEvent(new Event('pagehide')); return [have(0), have(1), have(2), M.game.drops].join(); });
    await p.reload(); await p.waitForFunction(() => typeof engine !== 'undefined' && window.Missions); await p.waitForTimeout(500);
    const back = await p.evaluate(() => [...Missions._.list.map(x => x.have), Missions._.game.drops].join());
    ok('a reload in the middle of a game keeps how far they are', r === back && r.startsWith('2,1,'), `${r} / ${back}`);
    await p.ended();
    const BROKEN = ['{', 'null', '7', '"x"', '[]', '{}', { v: 1 }, { v: 1, step: 'a', sets: -4, list: 'x', due: 5 }, { v: 1, step: null, sets: null, list: [m('score', NaN), m('make', 3), m('row', 2)] },
        { v: 1, step: 99, sets: 1e99, list: [m('score', 9e8), m('make', 3, { t: 77 }), m('row', 2)], due: { xp: 'x', zaps: null } }, { v: 1, step: 4, sets: 2, list: [m('toString', 1), m('make', 3, { t: 4 }), m('row', 2)] },
        { v: 1, step: 4.5, sets: 2, list: [m('rainbow', 5000), m('make', 3, { t: 4 }), m('row', 2)] }, { v: 1, step: 4, sets: 2, list: [null, 3, {}] }, { v: 1, step: 4, sets: 2, list: [m('score', 4000, { have: 'x' }), m('make', 3, { t: 4 }), m('row', 2)] }];
    p = await page('rocks', { storage: { missions: '{' } });
    r = await p.evaluate(async broken => {
        const src = await (await fetch('../missions.js')).text(), bad = [];
        for (const b of broken) {   // the module again, on its own, with each of these saved
            localStorage.setItem('gemJar.missions', typeof b === 'string' ? b : JSON.stringify(b));
            const M = new Function(src.replace('const Missions = window.Missions =', 'return') + '')(), words = JSON.stringify(M.list()) + M.set + M._.step + M._.xpOf(M._.step);
            M.open(); const card = [...document.querySelectorAll('#mission-panel')].pop(), says = card.innerText; card.remove();
            if (M.list().length !== 3 || /NaN|undefined|Infinity/.test(words + says) || !/\+[1-4],\d00 XP/.test(says) || M.list().some(x => !(x.need > 0) || x.done || !(x.have >= 0))) bad.push(JSON.stringify(b) + ' -> ' + words);
        }
        return bad;
    }, BROKEN);
    ok('a broken value leaves three good missions and right numbers', !r.length, r.join(' | ').slice(0, 500));
    r = await p.evaluate(async () => {
        const src = await (await fetch('../missions.js')).text(), set = Storage.prototype.setItem, get = Storage.prototype.getItem;
        Storage.prototype.setItem = Storage.prototype.getItem = () => { throw new Error('off'); };
        try { const M = new Function(src.replace('const Missions = window.Missions =', 'return'))(); M._.list = [{ k: 'saved', n: 1, have: 0, from: 0, done: false }, ...M._.list.slice(1)]; emitGame('saved', 1); return M.list().length === 3 && M._.list[0].done; } catch (e) { return e.message; } finally { Storage.prototype.setItem = set; Storage.prototype.getItem = get; }
    });
    ok('without storage they work all the same', r === true, String(r));
    await p.ended();

    // ---- another set: what cannot be done there makes room for one that can; the rest stays
    p = await page('volcano', { storage: save([m('score', 24000, { have: 9000 }), m('make', 2, { t: 8, have: 1 }), m('fever', 2, { have: 2, done: true })]) });
    r = await p.evaluate(() => ({ l: Missions._.list, here: Missions._.HERE, fits: Missions._.list.every(x => x.done || Missions._.KINDS[x.k].fits(x)) }));
    ok('the Volcano: a score that is out of reach there is changed, a gem that is half made stays, and so does what is done', r.fits && r.l[0].n <= 12000 && r.l[1].k === 'make' && r.l[1].t === 8 && r.l[1].have === 1 && r.l[2].k === 'fever' && r.l[2].done, JSON.stringify(r.l));
    await p.ended();
    p = await page('atoms', { storage: save([m('combo', 40, { have: 30 }), m('make', 3, { t: 5, have: 2 }), m('empty', 6)]) });
    r = await p.evaluate(() => ({ l: Missions._.list, fits: Missions._.list.every(x => Missions._.KINDS[x.k].fits(x)) }));
    ok('from the Twins to the Atoms: the combo is changed, the gems that are made stay', r.fits && r.l[0].n !== 40 && r.l[1].have === 2 && r.l[1].n === 3, JSON.stringify(r));
    await p.ended();

    // ---- a new player: the first three; they are shown after the lesson, and a player with a level starts higher up
    p = await page('rocks', { storage: { profile: null, unlock: null, mine: null, skin: 'rocks' } });
    r = await p.evaluate(() => ({ l: Missions.list().map(x => x.text).join(), tut: Meta.tutorialStep }));
    await p.evaluate(() => { run(60); }); await p.waitForTimeout(300);
    r.hidden = await p.evaluate(() => !(Meta.tutorialStep > 0) || (!Missions._.Show.ready && document.querySelectorAll('#missions .mi-out').length === 3 && !document.querySelector('#mission-card.mi-on')));
    ok('a new player: a gem, a combo, 500 points, and nothing of it over the first lesson', r.l === 'Make this gem,Get a ×3 combo,Score 500' && r.hidden, JSON.stringify(r));
    await p.ended();

    // ---- every set: no errors, and the start card and a message never lie over each other
    for (let i = 0; i < ALL.length; i += 6) await Promise.all(ALL.slice(i, i + 6).map(async skin => {
        const p = await page(skin);
        await p.setViewportSize({ width: 360, height: ALL.indexOf(skin) % 2 ? 740 : 560 });
        await drops(p);
        await p.evaluate(() => { const st = setTimeout; window.setTimeout = (f, ms, ...a) => st(f, ms > 2000 ? 60000 : ms, ...a); M.list = M.threeFor(M.TOP, M.list); emitGame('restart'); run(60); });   // (a new game with three that were not seen; and the card stays up for as long as this takes)
        await p.waitForFunction(() => document.querySelector('#mission-card.mi-on'), null, { timeout: 9000 }).catch(() => {});
        await p.waitForTimeout(400);
        const a = await p.evaluate(() => {
            showToast('Quest complete!');
            const box = e => e.getBoundingClientRect(), c = box(document.getElementById('mission-card')), t = box(document.getElementById('toast')), j = box(board), w = box(document.getElementById('missions'));
            const g = j.top + spawnY(4) / GAME_HEIGHT * j.height, r = TIERS[4] / GAME_WIDTH * j.width;
            return { up: document.getElementById('mission-card').classList.contains('mi-on'), clear: c.bottom <= t.top + 1 || t.bottom <= c.top + 1, inside: c.top >= j.top && c.bottom <= j.bottom && c.left >= j.left && c.right <= j.right, hand: FLOAT ? c.bottom <= g - r : c.top >= g + r, wide: w.width, high: w.height };
        });
        ok(`${skin}: the start card is up, clear of messages and of the gem in hand; the tokens fit (${Math.round(a.wide)} x ${Math.round(a.high)})`, a.up && a.clear && a.inside && a.hand && a.wide <= 80 && a.high <= 62, JSON.stringify(a));
        await p.evaluate(() => { for (let i = 0; i < 8; i++) drop(i % 3, 60 + (i * 97) % 330); });
        await p.ended();
    }));

    // ---- a start again: the same three only say hello
    p = await page('rocks', { storage: save([m('score', 9000), m('make', 6, { t: 5 }), m('row', 3)]) });
    await p.evaluate(() => { run(60); }); await p.waitForFunction(() => document.querySelector('#mission-card.mi-on'), null, { timeout: 9000 }); await p.waitForFunction(() => !Missions._.Show.busy, null, { timeout: 9000 });
    r = await p.evaluate(() => ({ card: !document.querySelector('#mission-card.mi-on'), fly: document.querySelectorAll('.mi-fly').length, tokens: document.querySelectorAll('#missions .mi:not(.mi-out)').length }));
    ok('the start card is gone after a moment, and the tokens are in their place', r.card && !r.fly && r.tokens === 3, JSON.stringify(r));
    r = await p.evaluate(async () => { emitGame('restart'); run(60); await new Promise(f => setTimeout(f, 250)); return { card: !!document.querySelector('#mission-card.mi-on'), hop: document.querySelectorAll('.mi-hop').length }; });
    ok('the same three a moment later: no card, only a short hello', !r.card && r.hop === 3, JSON.stringify(r));
    await p.ended();

    // ---- the modes with goals of their own, and the fruit game
    await Promise.all([['?rush'], ['?daily'], ['?mine=2'], ['', '/']].map(async ([query, path]) => {
        const p = await page('rocks', { query, path });
        const r = await p.evaluate(() => ({ none: Missions.list().length === 0 && Missions.next() === null && Missions.set === 0, el: !!document.getElementById('missions'), key: Object.keys(localStorage).filter(k => k.endsWith('.missions')).length, open: (Missions.open(), !document.getElementById('mission-panel')) }));
        ok(`${path ? 'the fruit game' : query}: nothing of it`, r.none && !r.el && !r.key && r.open, JSON.stringify(r));
        await p.ended();
    }));
    ok('no errors on any page', !errs.length, errs.slice(0, 4).join(' | '));
    await browser.close();
    process.exit(ok.done() ? 1 : 0);
})();
