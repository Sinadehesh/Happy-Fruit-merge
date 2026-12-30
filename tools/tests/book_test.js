// THE GEM BOOK (book.js): what was made is kept for every set, the first time ever has its NEW!, long-time players are not
// flooded, and nothing of it is in the way.   node tools/tests/book_test.js
const { chromium, BASE, open, play, helpers, checker } = require('./lib.js');
const ok = checker();
const only = process.argv[2];   // (part of the name of a page: only that one)

(async () => {
    const browser = await chromium.launch();
    const part = async (name, skin, opt, fn) => {
        if (only && !name.includes(only)) return;
        const p = await open(browser, skin, opt);
        await fn(p);
        ok(`${name}: no errors`, p.errs.length === 0 && p.bad.length === 0, p.errs.concat(p.bad).join('|'));
        await p.context().close();
    };
    // two gems side by side on the floor become one of level t + 1 (counted from 0): make(t) on the page
    const tools = p => p.evaluate(() => {
        Runner.stop(runner); clearJar(); saving = false;
        window.make = (t, x = 225, y = 560) => { const r = TIERS[t - 1], a = put(x - r * 0.7, y, t - 1), b = put(x + r * 0.7, y, t - 1); return mergeGems(a, b); };
        window.stored = k => localStorage.getItem('gemJar.' + k);
        window.heard = []; onGame('discover', t => heard.push(t));
        window.until = (fn, ms = 4000) => new Promise(done => { const t0 = performance.now(), look = () => { const v = fn(); if (v || performance.now() - t0 > ms) done(v); else requestAnimationFrame(look); }; look(); });
        document.querySelectorAll('.mi-fly').forEach(e => e.remove());
    });

    // ---------- a new player ----------
    await part('new player', 'rocks', { sound: true, storage: { unlock: { opened: 0, made: [], all: true } } }, async p => {
        await p.waitForTimeout(3600);   // (the missions' card and its tokens have gone)
        await tools(p);
        const s = await p.evaluate(async () => {
            const out = { start: [Book.found, stored('found.rocks'), stored('found.ocean'), Book.news.length], next: Book.next() };
            [1, 2, 3, 4].forEach(t => make(t, 60 + t * 80, 500));
            out.low = { events: heard.join(), waits: Book.waiting, counts: Book.record('rocks').n.join() };
            clearJar(); FX.clear(); combo = 0;
            const xpNow = () => JSON.parse(stored('profile')).xp, xp = xpNow();
            window.snd.length = 0;
            const g = make(5);
            out.six = { found: Book.found, stored: stored('found.rocks'), made: JSON.parse(stored('made.rocks')), events: heard.join(), xp: xpNow() - xp, waits: Book.waiting, saying: !!Book.saying };
            const t0 = performance.now();
            await until(() => Book.saying);
            out.came = Math.round(performance.now() - t0);
            const at = Book.saying, box = at && at.boxes.map(b => b.slice());
            out.where = at && { tier: at.tier, dx: Math.abs(box[1][0] - g.position.x), above: box[0][1] < g.position.y, under: box[1][1] > g.position.y };
            dropX = 60; const before = gems().length; dropFruit(); out.drops = gems().length === before + 1;   // (a drop goes on as ever)
            await until(() => !Book.saying);
            out.long = Math.round(performance.now() - t0 - out.came);
            out.snd6 = window.snd.filter(n => ['claim', 'discover'].includes(n)).join();
            out.again = (clearJar(), make(5), [heard.join(), Book.waiting, Book.record('rocks').n[5]].join('|'));
            clearJar(); FX.clear(); combo = 0; window.snd.length = 0;
            make(6); await until(() => Book.saying); await new Promise(r => setTimeout(r, 60));
            out.seven = { snd: window.snd.includes('discover'), paper: FX.count().paper, next: Book.next(), now: Book.madeNow().map(g => g.name).join() };
            return out;
        });
        ok('a new player knows the five kinds that are dropped, and nothing is new about them', s.start.join('|') === '4|4|4|0' && s.low.events === '' && s.low.waits === null, JSON.stringify([s.start, s.low]));
        ok('Book.next(): the first one never made, with its name and picture', s.next.tier === 5 && s.next.name === 'Amethyst Geode' && s.next.img.endsWith('06_amethyst_geode.webp') && s.next.found === 5 && s.next.of === 12, JSON.stringify(s.next));
        ok('a level made for the first time ever is kept at once, with its count, and gives its XP', s.six.found === 5 && s.six.stored === '5' && s.six.made.n.join() === '0,1,1,1,1,1,0,0,0,0,0,0' && s.six.events === '5' && s.six.xp >= 1500, JSON.stringify(s.six));
        ok('...and its NEW! comes a moment later, on the gem, for 1.2 s, while the game goes on', !s.six.saying && s.six.waits === 5 && s.came > 200 && s.came < 1500 && s.where.tier === 5 && s.where.dx < 20 && s.where.above && s.where.under && s.long < 1450 && s.drops, JSON.stringify([s.came, s.long, s.where]));
        ok('made again it is counted, and nothing more', s.again === '5||2', s.again);
        ok('from level 7 up there is the fanfare and confetti, below that a small sound', s.snd6 === 'claim' && s.seven.snd && s.seven.paper > 10, JSON.stringify([s.snd6, s.seven]));
        ok('Book.madeNow(): what this game has made for the first time ever', s.seven.now === 'Amethyst Geode,Turquoise' && s.seven.next.tier === 7, JSON.stringify(s.seven));

        const w = await p.evaluate(async () => {
            const out = {}, frames = n => new Promise(r => { const f = () => n-- ? requestAnimationFrame(f) : r(); f(); });
            // it waits for a big word, for FEVER! and for a message; a gem that merges on leaves the word to the greater one
            clearJar(); combo = 0; await until(() => !Book.saying); FX.clear(); FX.word('FEVER!', false, 0.9, 'gold');
            const t0 = performance.now(); make(7); await until(() => Book.saying); out.word = Math.round(performance.now() - t0); out.spoke = FX.speaks();
            await until(() => !Book.saying); await frames(2);
            clearJar(); FX.clear(); combo = 0; make(8); make(9, 300); await until(() => Book.saying); out.greater = Book.saying && Book.saying.tier; await frames(2);
            const name = FX.texts().find(t => t[4]), tag = Book.saying && Book.saying.boxes, layer = document.querySelector('.fx-over'), sizes = new Set();
            out.named = !!name && !!tag && tag.length === 1 && (tag[0][1] + tag[0][3] < name[1] - name[3] + 16 || tag[0][1] - tag[0][3] > name[1] + name[3] - 16);
            await until(() => { sizes.add(layer.width + 'x' + layer.height); return !Book.saying; }); out.sizes = [...sizes].join(); await frames(30); out.once = !Book.saying && Book.waiting === null;
            // the gem in hand has its place to itself
            clearJar(); FX.clear(); combo = 0; Book.record('rocks').top = 5; make(6, 225, 90); await until(() => Book.saying); await frames(3);
            const hand = 2 * TIERS[4] * SPRITE_FIT + 10; out.hand = Book.saying.boxes.every(b => b[1] - b[3] >= hand); out.top = Math.min(...Book.saying.boxes.map(b => b[1] - b[3])) - hand;
            // Undo takes back the count, not the find
            clearJar(); lastDrop = null; currentTier = 3; dropX = 225; dropFruit(); make(6); const n1 = Book.record('rocks').n[6]; undoLastDrop(); out.undo = [Book.record('rocks').n[6] - n1, Book.found].join();
            // the Star lifts a gem, it makes none; what a stage starts with is not made either
            clearJar(); Book.record('rocks').top = 5; heard.length = 0; const g = put(200, 500, 5); stars = 1; setStarArmed(true);
            const b = board.getBoundingClientRect(); starAt({ clientX: b.left + 200 * b.width / 450, clientY: b.top + 500 * b.height / 640 });
            out.star = [gems()[0].tier, Book.found, heard.length].join();
            const s1 = put(100, 400, 6), s2 = put(130, 400, 6); s1.seeded = true; mergeGems(s1, s2); out.seeded = [Book.found, heard.length].join();
            // a new game: nothing new yet, and what was found stays
            Book.record('rocks').top = 9; newGame(); out.fresh = [Book.news.length, Book.found, Book.waiting].join();
            return out;
        });
        ok('NEW! waits until a big word like FEVER! is over', w.word > 750 && !w.spoke, JSON.stringify(w));
        ok('two new ones at once: only the greater has its word', w.greater === 9 && w.once, String(w.greater));
        ok('a great gem has its name in big letters already: NEW! stands at their corner, not on them', w.named, JSON.stringify(w));
        ok('the layer it is drawn on keeps its size while the points come in (it would be empty for a frame)', !w.sizes.includes(','), w.sizes);
        ok('it never stands where the gem in hand hangs', w.hand, `${Math.round(w.top)} px to spare`);
        ok('Undo takes back the count of a level, not that it was found', w.undo === '-1,6', w.undo);
        ok('the Star and what a stage starts with make nothing', w.star === '6,5,0' && w.seeded === '5,0', `${w.star} ${w.seeded}`);
        ok('a new game has made nothing new yet, and what was found stays', w.fresh === '0,9,', w.fresh);
    });

    // The others do not measure time: they run side by side
    const jobs = [];

    // ---------- a player of weeks: no flood ----------
    jobs.push(() => part('long-time player', 'rocks', { storage: { best: '21000', 'best.set.crystal': '9900', 'best.set.volcano': '900', 'best.set.neon': '300', 'found.atoms': '7', 'best.set.atoms': '40000', unlock: { opened: 5, made: [] } } }, async p => {
        const s = await p.evaluate(() => ({ now: ['rocks', 'crystal', 'ocean', 'volcano', 'neon', 'atoms'].map(id => Book.record(id).top).join(), stored: ['rocks', 'crystal', 'ocean', 'atoms'].map(id => localStorage.getItem('gemJar.found.' + id)).join(), old: ['rocks', 'ocean', 'atoms'].map(id => Book.record(id).old).join(), waits: Book.waiting }));
        ok('what a player must have made by the best scores counts as found, quietly, and the record of the atoms stays as it was', s.now === '9,8,4,6,4,7' && s.stored === '9,8,4,7' && s.old === '9,-1,7' && s.waits === null, JSON.stringify(s));
        await tools(p);
        const t = await p.evaluate(() => { for (let t = 5; t < 10; t++) make(t, 100 + t * 25, 300); const known = heard.length; make(10); return { known, then: heard.join(), found: localStorage.getItem('gemJar.found.rocks') }; });
        ok('...so nothing they have made before is NEW!, and the next one is', t.known === 0 && t.then === '10' && t.found === '10', JSON.stringify(t));
    }));

    // ---------- the ladder: where it stands ----------
    // It takes nothing from the jar, and it is clear of the gems, of NEXT and of the boosters, on every screen and in every mode.
    const places = [['rocks', 360, 640], ['royal', 360, 640], ['cosmic', 360, 640], ['atoms', 412, 915], ['neon', 360, 560], ['cosmic', 320, 568], ['atoms', 320, 568], ['royal', 360, 612], ['rocks', 1200, 800], ['pets', 360, 640, '?mine=9'], ['ocean', 360, 740, '?rush'], ['pixel', 360, 640, '?size=reverse']];
    const seen = [];
    for (let i = 0; i < places.length; i += 4) await Promise.all(places.slice(i, i + 4).map(([set, w, h, query]) => part(`ladder ${set} ${w}x${h}${query || ''}`, set, { query: query || '' }, async p => {
        await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250);
        seen.push(Object.assign({ at: `${set} ${w}x${h}${query || ''}` }, await p.evaluate(() => {
            const el = Book.ladder.el, rect = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, size = () => rect(board).map(v => Math.round(v * 10) / 10).join();
            const me = rect(el), over = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.5 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.5;
            const seen = [...document.querySelectorAll('.booster, .tray-label, #next-img, #next2-img, #score, .topbar > *')].filter(e => e.offsetParent && getComputedStyle(e).visibility !== 'hidden');
            const jarIn = rect(board), out = { cls: el.className, on: !!el.offsetParent, touch: getComputedStyle(el).pointerEvents, hits: seen.filter(e => over(me, rect(e))).map(e => e.id || e.className).join(),
                jar: over(me, jarIn), inView: me[0] >= 0 && me[1] >= 0 && me[2] <= innerWidth && me[3] <= innerHeight, rung: Math.round(Book.ladder.rungs[3].firstChild.getBoundingClientRect().width) };
            const with_ = size(); el.style.display = 'none'; out.same = size() === with_; el.style.display = ''; return out;
        })));
    })));
    if (seen.length) {
        const bad = f => seen.filter(f).map(s => `${s.at}: ${JSON.stringify(s)}`).join(' ');
        ok('the ladder is there on every screen, whole, and a finger goes through it', !bad(s => !s.on || !s.inView || s.touch !== 'none'), bad(s => !s.on || !s.inView || s.touch !== 'none') || seen.map(s => s.cls).join());
        ok('...it takes no room from the jar, and does not stand before the gems in it', !bad(s => !s.same || s.jar), bad(s => !s.same || s.jar));
        ok('...it is clear of the score, of NEXT and of the boosters, and never smaller than 16 px', !bad(s => s.hits || s.rung < 16), bad(s => s.hits || s.rung < 16) || seen.map(s => s.rung).join());
    }

    // ---------- the ladder: what it shows ----------
    jobs.push(() => part('rungs', 'neon', { storage: { 'found.neon': '6', best: '100' } }, async p => {
        await p.waitForTimeout(3600); await tools(p);
        const s = await p.evaluate(async () => {
            const out = {}, L = Book.ladder, look = () => L.rungs.map(r => r.className.split(' ').map(c => ({ made: 'M', known: 'k', unknown: '?', top: '*', next: '>' })[c]).join('')).join(' ');
            const frames = n => new Promise(r => { const f = () => n-- ? requestAnimationFrame(f) : r(); f(); });
            newGame(); clearJar(); saving = false; out.fresh = look(); out.words = L.el.getAttribute('aria-label');
            currentTier = 1; dropX = 100; dropFruit(); out.drop = look();
            make(4); out.merge = look();
            currentTier = 0; dropFruit(); make(5, 300); out.higher = look(); undoLastDrop(); out.undone = look();
            clearJar(); const g = put(200, 500, 4); stars = 1; setStarArmed(true); const b = board.getBoundingClientRect(); starAt({ clientX: b.left + 200 * b.width / 450, clientY: b.top + 500 * b.height / 640 }); out.star = look();
            // a new one: dark until its NEW!, then a star flies to its place, and the question mark turns over
            clearJar(); FX.clear(); combo = 0; make(7); out.held = look(); await until(() => Book.saying); out.said = look(); await until(() => document.querySelector('.book-star')); const star = document.querySelector('.book-star'); out.flies = !!star && getComputedStyle(star).pointerEvents === 'none';
            await until(() => L.rungs[7].className.startsWith('made')); out.shown = look(); out.saying = !!Book.saying; await until(() => !document.querySelector('.book-star')); out.gone = !document.querySelector('.book-star');
            await until(() => !Book.saying);
            // merged on before its word: the ladder shows both, with one star
            clearJar(); FX.clear(); combo = 0; const a = make(8), c = put(a.position.x + 20, a.position.y, 8); mergeGems(a, c); out.both = look(); await until(() => L.hold > 11); await frames(3); out.bothShown = look();
            // the page is left while one waits: nothing is lost
            newGame(); out.again = look();
            return out;
        });
        ok('the ladder in a new game: found before pale, never made dark', s.fresh === 'k k k k k k k ? ? ? ? ?' && s.words === '7 of 12 gems found', `${s.fresh} | ${s.words}`);
        ok('a drop, a merge and the Star light it up, the next one is ringed; Undo takes it back', s.drop === 'M M* k> k k k k ? ? ? ? ?' && s.merge === 'M M M M M* k> k ? ? ? ? ?' && s.higher === 'M M M M M M* k> ? ? ? ? ?' && s.undone === s.merge && s.star === s.higher, JSON.stringify(s));
        ok('a new gem stays dark until a star brings its light', s.held === 'M M M M M M M* ?> ? ? ? ?' && s.said === s.held && s.flies && s.shown === 'M M M M M M M M* ?> ? ? ?' && s.gone, JSON.stringify([s.held, s.said, s.shown, s.flies, s.gone]));
        ok('one that has merged on is shown with the greater one', s.bothShown === 'M M M M M M M M M M* ?> ?', `${s.both} -> ${s.bothShown}`);
        ok('a new game puts the light out, and what was found stays', s.again === 'k k k k k k k k k k ? ?', s.again);
    }));
    jobs.push(() => part('calm ladder', 'neon', { storage: { 'found.neon': '6', best: '100' } }, async p => {
        await p.emulateMedia({ reducedMotion: 'reduce' }); await p.goto(BASE + '/gems/'); await p.waitForTimeout(900); await play(p); await helpers(p); await p.waitForTimeout(3000); await tools(p);
        const s = await p.evaluate(async () => { let stars = 0; const look = setInterval(() => { stars += document.querySelectorAll('.book-star').length; }, 20); make(7); await until(() => Book.saying); await until(() => Book.ladder.rungs[7].className.startsWith('made')); clearInterval(look);
            return { stars, shown: Book.ladder.rungs[7].className, ring: getComputedStyle(Book.ladder.rungs[8], '::after').animationName, paper: FX.count().paper }; });
        ok('with reduced motion nothing flies and nothing pulses; the light just goes on', s.stars === 0 && s.shown === 'made top' && s.ring === 'none' && s.paper === 0, JSON.stringify(s));
    }));

    // ---------- the gem book in the Collection ----------
    const shelf = { unlock: { opened: 6, made: [] }, mine: { stars: [], seen: 1 }, profile: { tutorial: true, level: 30, xp: 2160000, seen: 99 }, 'found.rocks': '8', 'made.rocks': { n: [0, 412, 36, 21, 12, 6, 3, 1, 1, 0, 0, 0], old: 5, paid: false }, 'found.crystal': '5',
        'found.ocean': '11', 'made.ocean': { n: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2], old: 10, paid: false }, 'found.cosmic': '11', 'made.cosmic': { n: [], old: 11, paid: true } };
    jobs.push(() => part('book', 'rocks', { sound: true, storage: shelf }, async p => {
        await p.evaluate(() => { saving = false; goHome(); }); await p.waitForTimeout(400); await p.click('#tile-gems'); await p.waitForTimeout(500);
        const xp = () => p.evaluate(() => JSON.parse(localStorage.getItem('gemJar.profile')).xp), card = i => `#sets > :nth-child(${i + 1})`;
        const a = await p.evaluate(() => {
            const cards = [...document.querySelectorAll('#sets > *')], open = SKINS.map((_, i) => skinOpen(i));
            return { n: cards.length, open: open.filter(Boolean).length, chips: cards.map((c, i) => { const chip = c.querySelector('.gb-chip'); return chip ? chip.textContent.trim() : '-'; }).join(' '),
                right: cards.every((c, i) => { const known = open[i] ? Book.record(SKINS[i].id).top + 1 : SKINS[i].swirl ? 1 : 5; return c.querySelectorAll('.set-gems img').length === known && c.querySelectorAll('.set-gems canvas').length === 12 - known; }),
                use: cards.every((c, i) => !!c.querySelector('.pill.green') === (open[i] && SKINS[i] !== SKIN)), gold: cards.map((c, i) => c.classList.contains('complete') ? SKINS[i].id : '').filter(Boolean).join(), words: document.getElementById('sets-found').innerText.replace(/\s+/g, ' ').trim(),
                sum: SKINS.reduce((s, sk, i) => s + (open[i] ? Book.record(sk.id).top + 1 : 0), 0) };
        });
        ok('the Collection: on each open set how many of its twelve were found, the others as shapes', a.n === 12 && a.open === 7 && a.right && a.chips.startsWith('9/12 6/12 12/12 5/12 12/12') && a.chips.split(' ').filter(c => c === '-').length === 5, JSON.stringify(a));
        ok('...and at the top how many in all, and how many sets are complete; those have a gold mark', a.words === `${a.sum} of 144 gems found 2 of 12 sets complete` && a.gold === 'ocean,cosmic', `${a.words} | ${a.gold}`);
        ok('...with the button that chooses a set where it was', a.use);
        await p.evaluate(() => { document.querySelector('#collection .scroll').scrollTop = 60; });
        await p.click(`${card(0)} .set-gems`); await p.waitForTimeout(300);
        const text = () => p.evaluate(() => ({ title: document.querySelector('#gem-book h2').textContent, state: document.querySelector('.gb-state').innerText.replace(/\s+/g, ' ').trim(), plaque: document.querySelector('.gb-plaque').innerText.split('\n').map(s => s.trim()).filter(Boolean), cells: [...document.querySelectorAll('.gb-gem')].map(c => (c.querySelector('img') ? (c.innerText.trim() || '0') : '?') + (c.classList.contains('on') ? '*' : '') + (c.classList.contains('next') ? '>' : '')).join(' '),
            shown: document.getElementById('gem-book').classList.contains('show'), under: collection.classList.contains('show'), page: SKINS[Book.page.at].id, pics: document.querySelectorAll('.gb-how > *').length }));
        const b = await text();
        ok('a tap on its gems opens the page of a set: twelve gems, how often each was made, and the best one on the plaque', b.shown && !b.under && b.title === 'Rocks & Gems' && b.cells === '0 ×412 ×36 ×21 ×12 ×6 ×3 ×1 ×1* ?> ? ?' && b.plaque.join('|') === 'Ruby|A ruby is a sapphire that is red|Made once' && b.state === '9 of 12 found All 12: 10,000 XP', JSON.stringify(b));
        await p.click('.gb-gem:nth-child(2)'); const c = await text();
        await p.click('.gb-gem:nth-child(10)'); const d = await text();
        ok('...a tap shows another; what was made before the book is said', c.plaque.join('|') === 'Sandstone|Sand that held hands and became stone|Made 412 times since this book began' && c.cells.includes('×412*'), JSON.stringify(c.plaque));
        ok('...and one never made: a shape, what makes it, and what the first time brings', d.plaque.join('|') === 'Not found yet|Two of these make it:|The first time: 2,500 XP' && d.pics === 2, JSON.stringify(d.plaque));
        const xp0 = await xp(); await p.click('.gb-turn.back'); await p.waitForTimeout(100); const last = await text(); await p.click('.gb-turn:not(.back)'); await p.click('.gb-turn:not(.back)'); await p.waitForTimeout(100); const two = await text(), xp1 = await xp();
        await p.click('.gb-turn:not(.back)'); await p.waitForTimeout(150); const three = await text(), xp2 = await xp(), kept = await p.evaluate(() => JSON.parse(localStorage.getItem('gemJar.made.ocean')).paid);
        ok('the arrows turn the pages of the open sets, round and round', last.page === 'atoms' && two.page === 'crystal' && three.page === 'ocean', [last.page, two.page, three.page].join());
        ok('a set that is complete: a crown on its page, and 10,000 XP, written down', three.state === 'Complete +10,000 XP' && xp1 === xp0 && xp2 - xp1 === 10000 && kept, JSON.stringify([three.state, xp2 - xp1, kept]));
        for (let i = 0; i < 2; i++) await p.click('.gb-turn:not(.back)'); await p.waitForTimeout(100); const five = await text(); for (let i = 0; i < 2; i++) await p.click('.gb-turn.back'); const again = await text();
        ok('...paid only once', five.page === 'cosmic' && five.state === 'Complete 10,000 XP earned' && again.state === 'Complete 10,000 XP earned' && await xp() === xp2, JSON.stringify([five.state, again.state]));
        await p.click('#gem-book .btn-close'); await p.waitForTimeout(100);
        ok('the page closes back to the shelves, where they were', await p.evaluate(() => collection.classList.contains('show') && !document.getElementById('gem-book').classList.contains('show') && document.querySelector('#collection .scroll').scrollTop === 60));
        await p.goto(BASE + '/gems/'); await p.waitForTimeout(700); await p.evaluate(() => { const i = SKINS.findIndex(s => s.id === 'ocean'); renderSets(); collection.classList.add('show'); Book.turnTo(i, 0); });
        ok('...nor after a reload', await xp() === xp2 && (await text()).state === 'Complete 10,000 XP earned');
        const fits = []; for (const [w, h] of [[320, 568], [360, 560], [360, 640], [412, 915], [1200, 800]]) { await p.setViewportSize({ width: w, height: h }); await p.evaluate(() => Book.turnTo(1, 0)); await p.waitForTimeout(260); fits.push(await p.evaluate(() => { const r = document.querySelector('#gem-book .panel').getBoundingClientRect(), c = document.querySelector('.gb-gem').getBoundingClientRect(), t = document.querySelector('.gb-text'); return [r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && t.scrollWidth <= t.clientWidth + 1 && t.offsetHeight <= t.parentNode.clientHeight - 4, Math.round(c.width)]; })); }
        ok('the page fits every screen whole, and its gems are easy to touch', fits.every(f => f[0] && f[1] >= 44), JSON.stringify(fits));
        const lines = await p.evaluate(() => { const out = []; SKINS.forEach((sk, i) => { Book.record(sk.id).top = 11; for (let t = 0; t < 12; t++) { Book.turnTo(i, 0); Book.pick(t); const q = document.querySelector('.gb-text'); out.push([sk.id, t, q.children[0].textContent, q.children[1].textContent, q.offsetHeight <= q.parentNode.clientHeight - 4]); } }); return out; });
        const poor = lines.filter(l => !l[2] || l[3].length < 8 || l[3].length > (l[0] === 'atoms' ? 48 : 45) || !l[4]);
        ok('all 144 gems have a name and a short line of their own, and it fits the plaque', lines.length === 144 && !poor.length && new Set(lines.map(l => l[3])).size === 144, JSON.stringify(poor));
        await p.evaluate(() => document.querySelector('#gem-book .btn-close').click()); await Promise.all([p.waitForNavigation(), p.evaluate(() => document.querySelectorAll('#sets > *')[1].querySelector('.pill.green').click())]); await p.waitForTimeout(700);
        ok('one tap on Use chooses a set, as before', await p.evaluate(() => SKIN.id) === 'crystal');
    }));
    jobs.push(() => part('the twelfth', 'pets', { sound: true, storage: { 'found.pets': '10', profile: { tutorial: true, level: 30, xp: 2160000, seen: 99 } } }, async p => {
        await p.waitForTimeout(3600); await tools(p);
        const s = await p.evaluate(async () => { const xp = () => JSON.parse(stored('profile')).xp, x0 = xp(), m = MISSION_XP(); function MISSION_XP() { return 0; } clearJar(); FX.clear(); combo = 0; make(11); const x1 = xp(); await until(() => Book.saying); const quiet = !toastEl.classList.contains('show') || !toastEl.textContent.startsWith('All 12'); await until(() => toastEl.textContent.startsWith('All 12'), 5000);
            const out = { won: x1 - x0, quiet, toast: toastEl.textContent, paid: JSON.parse(stored('made.pets')).paid, next: Book.next(), rungs: Book.ladder.rungs.filter(r => r.className.startsWith('made')).length }; clearJar(); combo = 0; const x2 = xp(); make(11); out.more = xp() - x2; return out; });
        ok('the last of the twelve in a game: 10,000 XP more, once, and a word about it after its NEW!', s.won >= 13000 && s.won < 14500 && s.more < 1500 && s.quiet && s.toast === 'All 12 gems found: +10,000 XP' && s.paid && s.next === null && s.rungs === 12, JSON.stringify(s));
    }));

    // ---------- a saved game, broken storage, no storage ----------
    jobs.push(() => part('storage', 'pets', { storage: { 'found.pets': 'what?', 'made.pets': '{"n":[1,', 'made.rocks': { n: [1, 'x', -4, 2.5], old: 99, paid: 1 } } }, async p => {
        await tools(p);
        const s = await p.evaluate(() => { const a = [Book.found, Book.record('pets').n.join(''), Book.record('rocks').n.slice(0, 5).join(), Book.record('rocks').old]; make(5); make(6, 150, 300); saving = true; saveGame(); return { a, kept: [stored('found.pets'), JSON.parse(stored('made.pets')).n.join(), JSON.parse(localStorage.getItem(SAVE_KEY)).news.join()] }; });
        ok('broken records are nothing worse than new ones', s.a.join('|') === '4|000000000000|1,0,0,2,0|11', JSON.stringify(s.a));
        await p.goto(BASE + '/gems/'); await p.waitForTimeout(900);
        const b = await p.evaluate(() => ({ news: Book.news.join(), found: Book.found, n: Book.record('pets').n.join(), old: Book.record('pets').old }));
        ok('a reload keeps the finds, the counts and what the saved game had found first', s.kept[0] === '6' && b.news === '5,6' && b.found === 6 && b.n === '0,0,0,0,0,1,1,0,0,0,0,0', JSON.stringify([s.kept, b]));
        await p.addInitScript(() => { for (const f of ['getItem', 'setItem', 'removeItem']) Storage.prototype[f] = () => { throw new Error('no storage'); }; });
        await p.goto(BASE + '/gems/'); await p.waitForTimeout(900);
        await p.evaluate(() => { const m = document.getElementById('menu-play'); if (m && m.offsetParent) m.click(); });
        const n = await p.evaluate(() => { Runner.stop(runner); const a = spawnItem(180, 560, 4, false), b = spawnItem(260, 560, 4, false); a.isDropping = b.isDropping = false; mergeGems(a, b); return [Book.on, Book.found, Book.news.join(), Book.waiting].join('|'); });
        ok('it works when the browser keeps nothing at all', n === 'true|5|5|5', n);
    }));
    jobs.push(() => part('fruit game', 'rocks', { path: '/' }, async p => {
        const s = await p.evaluate(() => [Book.on, Book.found, Book.next(), Book.madeNow().length, Object.keys(localStorage).filter(k => /\.(found|made)\./.test(k) && !k.startsWith('gemJar')).length].join('|'));
        ok('the fruit game has no book', s === 'false|-1||0|0', s);
    }));
    for (let i = 0; i < jobs.length; i += 4) await Promise.all(jobs.slice(i, i + 4).map(job => job()));
    await browser.close();
    process.exit(ok.done() ? 1 : 0);
})();
