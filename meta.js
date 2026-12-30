// --- META: levels, quests, Gem Rush, home menu, tutorial (GAME.meta; Gem Jar) ---
//
// Built to be fair: every timer is real, nothing in the game is rigged, rewards are exactly what they say,
// and the only ads are ones the player chooses to watch (plus the full-screen ad between games, at most
// once a minute in the app). The engagement ideas used, in the open:
// - endowed progress and early wins: Level 2 comes in the first game, the first levels are quick
// - goal gradient: the XP bar is always in sight, glows when a level is close, and the game-over panel
//   says how close it is
// - progressive disclosure: the Daily Challenge (Level 2), Quests (3), Gem Rush (4) and the Star booster (6)
//   open one at a time, each a small event
// - variable rewards: a level up sometimes brings a lucky bonus Zap
// - Zeigarnik effect: unfinished quests and the next gem set stay in view
// - peak-end rule: a game ends on the XP gained and the best gem made, then the level-up card if one came
// - streaks and time windows: the Daily streak, quests that change every 8 hours, a 90-second Rush
// - flow: calm Classic play and fast Gem Rush to switch between; soft sounds and buzzes for every reward
// - a reason to come back each day: the Daily Gift and the Lucky Wheel (bonus.js), and in the app a 2x XP
//   boost for 10 minutes that the player can choose to watch an ad for
(() => {
    if (!GAME.meta) return;
    const $ = id => document.getElementById(id);
    const fmt = n => Math.round(n).toLocaleString();
    const short = n => n >= 1000 ? (n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(n);
    const inApp = !!window.AndroidApp;
    const ICON = { zap: 'assets/ui/icon_bolt.webp', star: 'assets/ui/icon_star.webp', daily: 'assets/ui/icon_coin.webp', quests: 'assets/ui/btn_check.webp', gem: 'assets/ui/icon_gem.webp', mine: 'assets/mine/icon_pickaxe.webp',
        wheel: 'assets/ui/icon_wheel.webp', gift: 'assets/ui/icon_gift.webp', undo: 'assets/ui/icon_undo.webp' };
    const img = (src, cls) => { const i = document.createElement('img'); i.src = src; i.alt = ''; if (cls) i.className = cls; return i; };
    const watch = () => document.querySelector('#tile-rush .icon-watch').cloneNode(true);
    const flame = () => { const i = document.createElement('span'); i.className = 'icon-flame'; i.innerHTML = '<svg viewBox="16 8 32 42"><use href="#flame"/></svg>'; return i; };

    // ---------- profile ----------
    const PROFILE_KEY = `${GAME.id}.profile`;
    const BLANK = { xp: 0, level: 1, tutorial: false, quests: 0, rushStars: 0, bestStreak: 0, theme: 'default', seen: -1, boostUntil: 0 };
    const P = Object.assign({}, BLANK, (() => { try { return JSON.parse(localStorage.getItem(PROFILE_KEY)) || {}; } catch (e) { return {}; } })());
    const saveProfile = () => { try { localStorage.setItem(PROFILE_KEY, JSON.stringify(P)); } catch (e) {} };

    // ---------- 200 levels ----------
    // Total XP to reach a level, 1 XP per point scored plus bonuses. About 330,000 points are scored in an
    // hour (measured), so Level 2 comes in the first minute, Level 10 after about three quarters of an hour,
    // Level 50 after about 17 hours and Level 200 after about 230.
    const MAX_LEVEL = 200;
    const xpFor = n => n <= 1 ? 0 : Math.round(250000 * Math.pow((n - 1) / 9, 1.84) / 100) * 100;
    const levelOf = xp => { let n = 1; while (n < MAX_LEVEL && xpFor(n + 1) <= xp) n++; return n; };
    // a saved value that cannot be right starts anew, and the others stay (the XP from the level, which still says how far it was)
    const noXP = typeof P.xp !== 'number';
    for (const k in BLANK) if (typeof P[k] !== typeof BLANK[k]) P[k] = BLANK[k];
    P.level = Math.max(1, Math.min(MAX_LEVEL, P.level | 0));
    if (noXP) P.xp = xpFor(P.level);
    const TITLES = [[1, 'Pebble Picker'], [10, 'Rock Hound'], [20, 'Stone Polisher'], [30, 'Crystal Seeker'], [40, 'Gem Hunter'],
        [50, 'Jewel Crafter'], [60, 'Treasure Finder'], [70, 'Geode Cracker'], [80, 'Opal Charmer'], [90, 'Ruby Royal'],
        [100, 'Sapphire Sage'], [110, 'Emerald Expert'], [120, 'Topaz Titan'], [130, 'Amethyst Ace'], [140, 'Prism Master'],
        [150, 'Star Gazer'], [160, 'Moonstone Mystic'], [170, 'Crown Keeper'], [180, 'Diamond Duke'], [190, 'Gem Grandmaster'], [200, 'Gem Legend']];
    const titleFor = n => TITLES.filter(([l]) => l <= n).pop()[1];
    // what opens at which level
    const FEATURES = { daily: 2, mine: 2, gift: 2, quests: 3, wheel: 3, rush: 4, undo: 5, star: 6 };
    const FEATURE_NAME = { daily: 'Daily Challenge', mine: 'Gem Mine', gift: 'Daily Gift', quests: 'Quests', wheel: 'Lucky Wheel', rush: 'Gem Rush', undo: 'Undo booster', star: 'Star booster' };
    const featureOpen = f => P.level >= FEATURES[f];
    // jar colours: most open with levels, three with challenges (colours match index.html)
    const THEMES = [
        { id: 'default', name: 'Amethyst', c: ['#6a46c2', '#4b2f9c'] },
        { id: 'ocean', name: 'Ocean', level: 5, c: ['#2f86de', '#1b4f9c'] },
        { id: 'mint', name: 'Mint', level: 8, c: ['#2bbf9f', '#137565'] },
        { id: 'sunset', name: 'Sunset', level: 12, c: ['#ff8a5c', '#c2456e'] },
        { id: 'rose', name: 'Rose', level: 16, c: ['#ff74ac', '#b83b78'] },
        { id: 'midnight', name: 'Midnight', level: 22, c: ['#2c3f86', '#111a42'] },
        { id: 'gold', name: 'Gold', level: 30, c: ['#f0b232', '#b06a12'] },
        { id: 'aurora', name: 'Aurora', level: 40, c: ['#27c7a8', '#6a3fc8'] },
        { id: 'candy', name: 'Candy', level: 55, c: ['#ff7ac6', '#8b5cf6'] },
        { id: 'cosmos', name: 'Cosmos', level: 75, c: ['#3d1f72', '#0c0a2c'] },
        { id: 'lava', name: 'Lava', level: 100, c: ['#d0362a', '#4c0d0d'] },
        { id: 'royal', name: 'Royal', level: 140, c: ['#7b22a6', '#3a0c5a'] },
        { id: 'diamond', name: 'Diamond', level: 200, c: ['#8fcdf2', '#4f74b8'] },
        { id: 'ember', name: 'Ember', rush3: true, c: ['#ffa34a', '#e04848'] },     // 3 stars in a Gem Rush
        { id: 'frost', name: 'Frost', streak: 7, c: ['#a5e9ff', '#4a8fd9'] },       // the Daily Challenge 7 days in a row
        { id: 'lagoon', name: 'Lagoon', quests: 25, c: ['#22d6c4', '#1f6fbf'] },    // 25 quests done
        { id: 'copper', name: 'Copper', mine: 20, c: ['#e08a4c', '#8f4a24'] }       // the Gem Mine's stage 20 cleared
    ];
    const themeOpen = t => t.level ? P.level >= t.level : t.rush3 ? P.rushStars >= 3 : t.streak ? P.bestStreak >= t.streak
        : t.quests ? P.quests >= t.quests : t.mine ? Mine.cleared() >= t.mine : true;
    const themeNeed = t => t.level ? `Opens at Level ${t.level}` : t.rush3 ? 'Get 3 stars in Gem Rush' : t.streak ? `Finish the Daily Challenge ${t.streak} days in a row`
        : t.mine ? `Clear stage ${t.mine} of the Gem Mine` : `Finish ${t.quests} quests`;
    function applyTheme(id) {
        if (id && id !== 'default') document.documentElement.dataset.theme = id;
        else delete document.documentElement.dataset.theme;
    }

    // a level's rewards: Zaps every level (more every 5th and 10th), a Star every 10th once Stars are open,
    // a new title every 10th, and the features and colours that open there
    function rewardsFor(n) {
        const r = { zaps: n % 10 === 0 ? 3 : n % 5 === 0 ? 2 : 1, stars: 0, opens: [] };
        if (n === FEATURES.star) r.stars++;
        if (n > FEATURES.star && n % 10 === 0) r.stars++;
        for (const [f, l] of Object.entries(FEATURES)) if (l === n) r.opens.push({ feature: f });
        for (const t of THEMES) if (t.level === n) r.opens.push({ theme: t });
        for (const sk of SKINS) if (sk.level === n) r.opens.push({ set: sk });   // (a gem set that opens with a level, game.js)
        const title = TITLES.find(([l]) => l === n && l > 1);
        if (title) r.title = title[1];
        return r;
    }

    // ---------- 2x XP (Android app): the player may watch an ad to double all XP for 10 minutes ----------
    const BOOST_MS = 10 * 60000;
    const boostLeft = () => Math.max(0, Math.min(BOOST_MS, (P.boostUntil || 0) - Date.now()));   // (never longer, whatever the clock says)
    const boostOn = () => boostLeft() > 0;
    const canBoost = () => inApp && !boostOn() && Ads.rewardedReady();
    function startBoost() {
        P.boostUntil = Date.now() + BOOST_MS;
        saveProfile();
        boostUI();
        Sound.play('levelUp');
        Haptics.play('praise', 2);
        (menuOpen ? showToastMenu : showToast)('2× XP for 10 minutes!');
    }
    const offerBoost = then => { if (canBoost()) Ads.showRewarded(watched => { if (watched) { startBoost(); if (then) then(); } }); };
    function boostUI() {
        const left = boostLeft(), on = left > 0;
        const clock = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, '0')}`;
        $('lvl-chip').classList.toggle('boost', on);
        $('lvl-boost').textContent = on ? `2× ${clock}` : '';
        const chip = $('menu-boost');
        chip.style.display = on || canBoost() ? '' : 'none';
        chip.classList.toggle('on', on);
        chip.textContent = on ? `2× XP ${clock}` : '▶ 2× XP';
        if (on) $('go-boost').style.display = 'none';
    }

    let pending = null;   // levels gained since the last level-up card
    let toastUp = false;  // one of the game's messages is on the screen (game.js showToast)
    function addXP(n) {
        if (!(n > 0)) return;
        P.xp += Math.round(n * (boostOn() ? 2 : 1));
        const target = levelOf(P.xp);
        while (P.level < target) {
            P.level++;
            const r = rewardsFor(P.level);
            const lucky = Math.random() < 0.25 ? 1 : 0;   // a lucky bonus Zap, now and then
            addZaps(r.zaps + lucky);
            if (r.stars) addStars(r.stars);
            pending = pending || { from: P.level - 1, zaps: 0, stars: 0, opens: [], lucky: 0 };
            pending.to = P.level;
            pending.zaps += r.zaps;
            pending.stars += r.stars;
            pending.lucky += lucky;
            pending.opens.push(...r.opens);
            if (r.title) pending.title = r.title;
            levelUpNow(P.level, r.zaps + lucky);
        }
        saveProfile();
        updateChip();
    }
    // One thing at a time: a level that comes in the middle of a game is counted at once, but its big words wait until those
    // that are up have gone (Fever, a praise word, a message, the missions' card), for some seconds at most.
    let loudUntil = 0, sayLevel = 0;
    const loud = ms => { loudUntil = Math.max(loudUntil, performance.now() + ms); };
    onGame('fever', on => { if (on) loud(1700); });
    onGame('merge', (t, p, n) => { if (praiseFor(n) !== undefined) loud(1250); });
    const quiet = () => performance.now() > loudUntil && !toastUp && !(window.Book && Book.saying) && !document.querySelector('#mission-card.mi-on');
    let zapsSaid = 0;   // (several levels at once: said once, together)
    function levelUpNow(n, zapsGot) {
        if (n >= FEATURES.star) setStarOpen(true);
        if (n >= FEATURES.undo) setUndoOpen(true);
        wrap();
        const no = gameNo, since = performance.now();
        zapsSaid += zapsGot;
        clearTimeout(sayLevel);
        const say = () => {
            const here = no === gameNo && !menuOpen && !isGameOver;   // (after the game, and on the menu, its card says it)
            if (here && !quiet() && performance.now() - since < 7000) { sayLevel = setTimeout(say, 200); return; }
            if (here) {
                loud(2000);
                FX.banner('word_levelup');
                Sound.play('levelUp');
                Haptics.play('maxMerge');
                showToast(`Level ${n}! +${zapsSaid} Zap${zapsSaid > 1 ? 's' : ''}`);
            }
            zapsSaid = 0;
            const chip = $('lvl-chip');
            chip.classList.remove('bump'); void chip.offsetWidth; chip.classList.add('bump');
        };
        sayLevel = setTimeout(say, 0);
    }

    function updateChip() {
        const n = P.level, lo = xpFor(n), hi = xpFor(n + 1);
        const pct = n >= MAX_LEVEL ? 100 : Math.min(100, (P.xp - lo) / (hi - lo) * 100);
        $('lvl-num').textContent = n;
        $('lvl-fill').style.width = pct + '%';
        $('lvl-chip').querySelector('.xp-bar').classList.toggle('near', pct >= 80 && n < MAX_LEVEL);
    }

    // ---------- the level-up card ----------
    // After a game or on the menu, once for all the levels gained since the last one: the star with the old number bursts into the
    // new one, what the levels brought drops in one by one, and a tap anywhere sends it to its places and goes on. (It has all been
    // given when the level came: a quick tap loses nothing.) The timing is in the CSS; here are its sounds and the flights.
    const BURST = 480;
    const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    let cardTimers = [];
    function paintRays() {      // the light behind the star, painted once
        const c = $('lu-rays'), g = c.getContext('2d'), r = c.width / 2, light = g.createRadialGradient(r, r, r * 0.15, r, r, r);
        if (c.dataset.painted) return;
        c.dataset.painted = 1;
        light.addColorStop(0, 'rgba(255, 224, 130, 0.7)');
        light.addColorStop(1, 'rgba(255, 190, 90, 0)');
        g.fillStyle = light;
        for (let i = 0; i < 14; i++) { const a = i / 7 * Math.PI; g.beginPath(); g.moveTo(r, r); g.arc(r, r, r, a, a + (i % 2 ? 0.16 : 0.27)); g.fill(); }
    }
    // a picture flies from its place on the page to another, in a bow, and what it reaches gives a little hop
    function flyTo(pic, to, wait) {
        const a = pic.getBoundingClientRect(), b = to.getBoundingClientRect(), s = a.width;
        if (!s || !b.width || calm() || !pic.animate) return;
        const e = pic.cloneNode(true), at = (x, y, k) => `translate(${x - s / 2}px, ${y - s / 2}px) scale(${k})`;
        const x = a.left + s / 2, y = a.top + a.height / 2, x2 = b.left + b.width / 2, y2 = b.top + b.height / 2;
        e.classList.add('flies');
        e.style.width = e.style.height = s + 'px';
        document.body.append(e);
        e.animate([{ transform: at(x, y, 1) }, { transform: at((x + x2) / 2 + (x2 < x ? 36 : -36), (y + y2) / 2, 1.15), offset: 0.45 }, { transform: at(x2, y2, 0.5) }], { duration: 430, delay: wait, easing: 'ease-in', fill: 'both' })
            .onfinish = () => { e.remove(); to.animate([{ scale: 1 }, { scale: 1.2, offset: 0.4 }, { scale: 1 }], { duration: 210 }); };
    }
    function showLevelCard(then) {
        if (!pending) { if (then) then(); return; }
        const p = pending, card = $('levelup'), num = $('lu-level'), list = $('lu-rewards'), shownAt = performance.now(), chips = [];
        pending = null;
        paintRays();
        const steps = Array.from({ length: p.to - p.from + 1 }, (_, i) => p.from + i), column = document.createElement('span');
        for (const n of steps.length > 5 ? [p.from, ...steps.slice(-3)] : steps) { const b = document.createElement('b'); b.textContent = n; column.append(b); }
        column.style.setProperty('--to', `${(1 - column.children.length) * 64}px`);
        num.replaceChildren(column);
        num.setAttribute('aria-label', `Level ${p.to}`);
        num.classList.toggle('long', p.to > 99);
        $('lu-star').querySelectorAll('i').forEach(i => i.remove());
        for (let k = 0; k < 14; k++) {
            const i = document.createElement('i'), a = (k + Math.random() * 0.7) / 14 * Math.PI * 2, r = 120 + Math.random() * 70;
            i.style.cssText = `--x:${Math.round(Math.cos(a) * r)}px;--y:${Math.round(Math.sin(a) * r)}px;--k:${(0.7 + Math.random() * 0.8).toFixed(2)}`;
            $('lu-star').append(i);
        }
        $('lu-rank').textContent = p.title ? `New title: ${p.title}` : titleFor(p.to);
        $('lu-rank').classList.toggle('new', !!p.title);
        // what it brought, and where each thing goes: the boosters beside the jar (on the menu: to Play), what opened to its place on
        // the menu (after a game: to Home). What the menu has not shown yet is a present still, here too.
        list.innerHTML = '';
        const booster = id => menuOpen ? $('menu-play') : $(id), onMenu = id => menuOpen ? $(id) : $('btn-go-home');
        const chip = (icon, text, to, cls = '') => {
            const s = document.createElement('span');
            s.className = cls;
            s.style.setProperty('--i', chips.length);
            s.append(icon, text);
            list.append(s);
            chips.push({ s, icon, to: [].concat(to) });
            return s;
        };
        const zaps = chip(img(ICON.zap), `×${p.zaps}`, booster('btn-zap'));
        if (p.lucky) chip(img(ICON.zap), `+${p.lucky} lucky`, booster('btn-zap'), 'lucky');
        const stars = p.stars && chip(img(ICON.star), `×${p.stars}`, booster('btn-star'));
        const wrapped = p.opens.filter(o => o.feature && !byTheJar(o.feature) && !P.shown.includes(o.feature)).map(o => o.feature);
        if (wrapped.length) chip(img(ICON.gift), `×${wrapped.length}`, menuOpen ? wrapped.map(f => $(PLACE[f])) : onMenu());
        for (const o of p.opens) {
            if (o.theme) chip(swatch(o.theme), `${o.theme.name} colours`, onMenu('tile-gems'), 'name');
            else if (o.set) chip(img(MODES[o.set.id].sprites[11]), `New gems: ${o.set.name}`, onMenu('tile-gems'), 'name');
            else if (!wrapped.includes(o.feature)) chip(featureIcon(o.feature), FEATURE_NAME[o.feature].replace(' booster', ''), byTheJar(o.feature) ? booster(PLACE[o.feature]) : onMenu(PLACE[o.feature]), 'name');
        }
        const dbl = $('lu-double');
        dbl.style.display = inApp && Ads.rewardedReady() ? '' : 'none';
        dbl.disabled = false;
        dbl.textContent = '▶ Double';
        dbl.onclick = () => Ads.showRewarded(watched => {
            if (!watched || dbl.disabled) return;
            addZaps(p.zaps);
            zaps.lastChild.textContent = `×${p.zaps * 2}`;
            if (p.stars) { addStars(p.stars); stars.lastChild.textContent = `×${p.stars * 2}`; }
            Sound.play('claim');
            dbl.disabled = true;
            dbl.textContent = 'Doubled!';
        });
        card.onclick = e => {   // a tap anywhere (but not one that was meant for what was there before the card)
            if (e.target === dbl || performance.now() - shownAt < 300 || card.classList.contains('out')) return;
            cardTimers.forEach(clearTimeout);
            let n = 0;
            for (const c of chips) for (const to of c.to) if (to) flyTo(c.icon, to, n++ * 45);
            Sound.play('claim');
            Haptics.play('tap');
            card.classList.add('out');
            cardTimers = [setTimeout(() => card.classList.remove('show', 'out'), 200)];
            if (menuOpen) { updateMenu(); wrap(); openPresents(900); }
            if (then) then();
        };
        cardTimers.forEach(clearTimeout);
        card.classList.remove('out');
        card.classList.add('show');
        cardTimers = [setTimeout(() => { Sound.play('levelUp'); Haptics.play('maxMerge'); }, BURST - 30), ...chips.map((c, i) => setTimeout(() => Sound.play('fill', i), 860 + i * 110))];
    }

    // ---------- after a game: the one goal that is nearest to done ----------
    // Everything the player is on the way to, and how far: { id, icon, text, have, need, once: it has to be done in one game, claim: it is done and
    // its reward waits }. How far each one was when the game began is kept (goalsBefore), so that the bar can go from there to where it is now.
    let goalsBefore = {};
    const count = n => n < 100000 ? fmt(n) : n < 1e6 ? short(n) : (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    function goals() {
        const list = [], n = P.level;
        if (n < MAX_LEVEL) list.push({ id: `level${n + 1}`, icon: () => { const b = document.createElement('b'); b.textContent = n + 1; return [img(ICON.star), b]; }, text: `Level ${n + 1}`, have: P.xp - xpFor(n), need: xpFor(n + 1) - xpFor(n) });
        const next = nextSetIndex(), needs = next < 0 ? [] : needsFor(next);
        if (needs.length) list.push({ id: `set${next}`, icon: () => [img(MODES[SKINS[next].id].sprites[11])], text: `New gems: ${SKINS[next].name}`,
            have: needs.reduce((s, [t, k]) => s + Math.min(k, UNLOCK.made[t] | 0), 0), need: needs.reduce((s, [, k]) => s + k, 0) });
        if (featureOpen('quests')) {
            ensureQuests();
            Q.list.forEach(s => { if (!s.claimed) list.push({ id: `quest${Q.period}${s.d}${s.q.k}`, icon: () => [questText(s.q)[0]], text: questText(s.q)[1], have: s.have, need: s.q.n, once: ['score1', 'combo', 'rush'].includes(s.q.k), claim: questDone(s) }); });
        }
        if (RUSH) { const i = rushStarsFor(score); if (i < RUSH_STARS.length) list.push({ id: `star${i}`, icon: () => [img(ICON.star)], text: `Star ${i + 1}: ${fmt(RUSH_STARS[i])}`, have: score, need: RUSH_STARS[i], once: true, first: true }); }
        if (DAILY && !doneToday()) { const [have, need] = goalProgress(GOAL); list.push({ id: 'daily', icon: () => [img(ICON.daily)], text: goalText(GOAL), have, need, once: true, first: true }); }
        return list.filter(g => g.need > 0);
    }
    const keepGoals = () => { goalsBefore = Object.fromEntries(goals().map(g => [g.id, g.have])); };
    // The goal to show: a mission first (missions.js), then a quest whose reward waits, then what belongs to this mode, then the one that another
    // game like this would bring furthest
    function nearestGoal() {
        const mission = typeof Missions !== 'undefined' && Missions.next ? Missions.next() : null;
        if (mission && !mission.done) return { id: `mission ${mission.text}`, icon: () => [typeof mission.icon === 'string' ? img(mission.icon) : mission.icon].filter(Boolean), text: mission.text, have: mission.have, was: mission.was, need: mission.need };
        const all = goals(), far = g => { const to = g.have / g.need; return g.once ? to : to + Math.max(0, to - (goalsBefore[g.id] || 0) / g.need); };
        return all.find(g => g.claim) || all.find(g => g.first) || all.sort((a, b) => far(b) - far(a))[0] || null;
    }
    function fillGoal(still) {   // still: only what it is now, without the bar moving
        const g = nearestGoal(), box = $('go-next'), fill = $('go-next-fill');
        box.style.display = g ? '' : 'none';
        if (!g) return;
        const part = have => Math.max(0, Math.min(100, have / g.need * 100)), from = Math.min(g.have, (g.was === undefined ? goalsBefore[g.id] : g.was) || 0), left = g.need - g.have;
        $('go-next-icon').replaceChildren(...g.icon());
        $('go-next-text').textContent = g.text;
        $('go-next-left').textContent = g.claim ? 'Claim' : g.need >= 1000 ? `${count(left)} to go` : `${fmt(g.have)}/${fmt(g.need)}`;
        box.classList.toggle('done', !!g.claim);
        fill.parentNode.classList.toggle('near', part(g.have) >= 80);
        fill.style.transition = 'none';
        fill.style.width = part(still ? g.have : from) + '%';
        void fill.offsetWidth;
        fill.style.transition = '';
        if (still) return;
        overLater(() => { fill.style.width = part(g.have) + '%'; }, 860);
        const steps = Math.min(8, Math.ceil((part(g.have) - part(from)) / 6));   // soft rising chimes as it fills, as many as it moves
        for (let k = 0; k < steps; k++) overLater(() => Sound.play('fill', k), 880 + k * 90);
    }

    // a new game in the same page (game.js newGame): what is counted for one game starts again
    onGame('restart', () => {
        keepGoals();
        loudUntil = 0;
        ['go-next', 'go-stars', 'go-boost', 'go-bonus', 'more-time', 'btn-go-home'].forEach(id => { $(id).style.display = 'none'; });
        if (RUSH) rushAgain();
        if (menuOpen) updateMenu();   // (begun in the settings over the menu: there is no game to go on with any more)
        if (tut) { endTutorial(true); const no = gameNo; setTimeout(() => { if (no === gameNo) maybeTutorial(); }, 300); }   // (it was in the middle of it: from the start)
    });

    // ---------- quests: three at a time, new ones every 8 hours ----------
    const QUEST_KEY = `${GAME.id}.quests`;
    const QUEST_HOURS = 8;
    const tzMs = () => new Date().getTimezoneOffset() * 60000;
    const periodNow = () => Math.floor((Date.now() - tzMs()) / (QUEST_HOURS * 3600000));
    const periodEnds = p => (p + 1) * QUEST_HOURS * 3600000 + tzMs();
    // targets from measured play (tools/bench.js, with Fever and the Rainbow gem): a game scores about 16,500 (1 in 4
    // beats 19,000, 1 in 10 beats 27,000), the best combo in a game is about 16, it has 2 Fevers and 2 Rainbow gems,
    // and an hour makes about 131 Turquoise, 49 Gold Nuggets, 13 Rubies and 1 Opal. Easy is about 10 minutes, medium
    // about half an hour, hard about an hour or more.
    const QUEST_POOL = {
        easy: [{ k: 'make', t: 6, n: 30 }, { k: 'make', t: 7, n: 10 }, { k: 'games', n: 4 }, { k: 'score1', n: 16000 }, { k: 'combo', n: 15 }, { k: 'fever', n: 5 }],
        medium: [{ k: 'make', t: 7, n: 25 }, { k: 'make', t: 8, n: 6 }, { k: 'score1', n: 25000 }, { k: 'total', n: 160000 }, { k: 'combo', n: 21 }, { k: 'rush', n: 2 }, { k: 'fever', n: 15 }, { k: 'rainbow', n: 12 }],
        hard: [{ k: 'make', t: 8, n: 14 }, { k: 'make', t: 9, n: 1 }, { k: 'total', n: 400000 }, { k: 'score1', n: 30000 }, { k: 'combo', n: 29 }, { k: 'rush', n: 3 }, { k: 'games', n: 20 }]
    };
    const QUEST_REWARD = { easy: { xp: 3000, zaps: 1, stars: 0 }, medium: { xp: 8000, zaps: 2, stars: 0 }, hard: { xp: 20000, zaps: 2, stars: 1 } };
    let Q = (() => { try { return JSON.parse(localStorage.getItem(QUEST_KEY)); } catch (e) { return null; } })();
    if (Q && !(Array.isArray(Q.list) && Q.list.every(s => s && QUEST_REWARD[s.d] && s.q && s.q.n > 0 && Number.isFinite(s.have)))) Q = null;   // (broken: new ones)
    const saveQuests = () => { try { localStorage.setItem(QUEST_KEY, JSON.stringify(Q)); } catch (e) {} };
    const poolFor = d => QUEST_POOL[d].filter(q => (q.k !== 'rush' || featureOpen('rush')) && (q.k !== 'make' || q.t < TIERS.length - 1));
    function newQuests(period) {
        const pick = seededRandom(period * 7919 + 101);
        return { period, list: ['easy', 'medium', 'hard'].map(d => {
            const pool = poolFor(d);
            return { d, q: pool[Math.floor(pick() * pool.length)], have: 0, claimed: false, swapped: false, told: false };
        }) };
    }
    function grantQuest(s, times) {
        const r = QUEST_REWARD[s.d];
        addZaps(r.zaps * times);
        if (r.stars) addStars(r.stars * times);
        addXP(r.xp);
        s.claimed = true;
        P.quests++;
        if (P.quests === 25) showToast('Lagoon colours opened!');
        saveProfile();
    }
    function ensureQuests() {
        const now = periodNow();
        if (Q && Q.period === now && Array.isArray(Q.list)) return;
        // quests finished but not collected before the change still pay out
        let paid = 0;
        if (Q && Array.isArray(Q.list)) for (const s of Q.list) if (!s.claimed && s.have >= s.q.n) { grantQuest(s, 1); paid++; }
        Q = newQuests(now);
        saveQuests();
        if (paid) showToast(`Quest rewards collected (${paid})`);
    }
    function questDone(s) { return s.have >= s.q.n; }
    function questUpdate(fn) {
        if (!featureOpen('quests')) return;
        ensureQuests();
        let changed = false;
        for (const s of Q.list) {
            if (s.claimed || questDone(s)) continue;
            const before = s.have;
            fn(s.q, s);
            if (s.have !== before) changed = true;
            if (questDone(s) && !s.told) {
                s.told = true;
                showToast('Quest complete!');
                Sound.play('claim');
            }
        }
        if (changed) saveQuests();
    }
    function questText(q) {
        if (q.k === 'make') return [img(SPRITES[q.t]), `Make ${q.n}`];
        if (q.k === 'games') return [img(ICON.quests), `Play ${q.n} games`];
        if (q.k === 'score1') return [img(ICON.daily), `Score ${fmt(q.n)} in one game`];
        if (q.k === 'total') return [img(ICON.daily), `Score ${fmt(q.n)} in all`];
        if (q.k === 'combo') return [img(ICON.zap), `Get a ${q.n}x combo`];
        if (q.k === 'fever') return [flame(), `Start Fever ${q.n} times`];
        if (q.k === 'rainbow') return [RAINBOW ? img(RAINBOW.url) : img(ICON.star), `Lift ${q.n} gems with a Rainbow gem`];
        return [watch(), `Get ${q.n} stars in Gem Rush`];
    }
    function timeLeft(ms) {
        const m = Math.max(0, Math.floor(ms / 60000));
        return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
    }
    function renderQuests() {
        ensureQuests();
        $('quests-timer').textContent = `New quests in ${timeLeft(periodEnds(Q.period) - Date.now())}`;
        const list = $('quest-list');
        list.innerHTML = '';
        for (const s of Q.list) {
            const q = s.q, done = questDone(s), r = QUEST_REWARD[s.d];
            const card = document.createElement('div');
            card.className = 'quest' + (done ? ' done' : '') + (s.claimed ? ' claimed' : '');
            const head = document.createElement('div');
            head.className = 'quest-head';
            const [icon, text] = questText(q);
            const label = document.createElement('span');
            label.textContent = text;
            const diff = document.createElement('span');
            diff.className = 'diff';
            diff.textContent = s.d.toUpperCase();
            head.append(icon, label, diff);
            const bar = document.createElement('span');
            bar.className = 'xp-bar';
            const fill = document.createElement('i');
            fill.style.width = Math.min(100, s.have / q.n * 100) + '%';
            bar.append(fill);
            const foot = document.createElement('div');
            foot.className = 'quest-foot';
            const reward = (icon2, t) => { const e = document.createElement('span'); e.className = 'reward'; e.append(icon2, t); foot.append(e); };
            reward(img(ICON.zap), `×${r.zaps}`);
            if (r.stars) reward(img(ICON.star), `×${r.stars}`);
            reward('', `+${short(r.xp)} XP`);
            const button = (cls, t, fn) => { const b = document.createElement('button'); b.className = `pill small ${cls}`; b.textContent = t; b.onclick = fn; foot.append(b); return b; };
            if (s.claimed) button('grey', 'Done ✓').disabled = true;
            else if (done) {
                if (inApp && Ads.rewardedReady()) button('yellow', '▶ ×2', () => Ads.showRewarded(w => { if (w && !s.claimed) { grantQuest(s, 2); afterClaim(); } }));
                button('green', 'Claim', () => { if (!s.claimed) { grantQuest(s, 1); afterClaim(); } });
            } else {
                const prog = document.createElement('span');
                prog.textContent = q.k === 'total' || q.k === 'score1' ? `${short(Math.min(s.have, q.n))}/${short(q.n)}` : `${Math.min(s.have, q.n)}/${q.n}`;
                foot.append(prog);
                if (inApp && !s.swapped && Ads.rewardedReady()) button('', '▶ Swap', () => Ads.showRewarded(w => {
                    if (!w) return;
                    const pool = poolFor(s.d).filter(x => JSON.stringify(x) !== JSON.stringify(q));
                    s.q = pool[(pool.indexOf(q) + 1 + Math.floor(Math.random() * pool.length)) % pool.length];
                    s.have = 0; s.swapped = true; s.told = false;
                    saveQuests(); renderQuests();
                }));
            }
            card.append(head, bar, foot);
            list.append(card);
        }
    }
    function afterClaim() {
        saveQuests();
        Sound.play('claim');
        Haptics.play('praise', 2);
        renderQuests();
        updateMenu();
        if (pending && !menuOpen) showLevelCard();
    }

    // ---------- Gem Rush: 90 seconds, stars for the score ----------
    const RUSH_MS = 90000;
    // measured 90-second runs (tools/bench.js): about 1 in 5 below 10,000, 6 in 10 above 14,000, 1 in 3 above 18,000. In a round
    // jar the gems come together one pair at a time, and a run scores about a quarter of that.
    const RUSH_STARS = SWIRL ? [3000, 5000, 9000] : [10000, 14000, 18000];
    window.rushStars = RUSH_STARS;   // (hud.js shows the next one)
    const RUSH_REWARD = [{ xp: 1000 }, { xp: 3000, zaps: 1 }, { xp: 6000, zaps: 1, stars: 1 }];   // for each star reached
    let rushLeft = RUSH_MS, rushStarted = false, rushExtended = false, rushPaid = 0, lastTick = 0, last = performance.now();
    const rushStarsFor = sc => RUSH_STARS.filter(t => sc >= t).length;
    let rushAgain = () => {};   // the clock back at the start (initRush)
    function rushUI() {
        const sec = Math.ceil(rushLeft / 1000);
        $('rush-time').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
        $('rush-fill').style.width = (rushLeft / RUSH_MS * 100) + '%';
        $('rush-timer').classList.toggle('urgent', rushStarted && sec <= 10);
    }
    function rushTick() {
        const now = performance.now(), dt = Math.min(250, now - last);   // (the page stood still, behind a phone call or another app: that time is not the player's)
        last = now;
        if (!rushStarted || isGameOver || menuOpen || document.hidden || Ads.isShowing() || document.querySelector('.overlay.show')) return;
        rushLeft -= dt;
        if (rushLeft <= 0) { rushLeft = 0; rushUI(); gameOver('time'); return; }
        const sec = Math.ceil(rushLeft / 1000);
        if (sec <= 10 && sec !== lastTick) { lastTick = sec; Sound.play('tick', sec <= 5); Haptics.play('tap'); }
        rushUI();
    }
    function rushEnd(reason, sc) {
        const stars = rushStarsFor(sc);
        const box = $('go-stars');
        box.style.display = 'flex';
        [...box.children].forEach((st, i) => {
            st.classList.remove('on');
            if (i < stars) overLater(() => { st.classList.add('on'); Sound.play('star', i); Haptics.play('merge', 4 + i, 0); }, countTime(RUSH_STARS[i] / sc));   // (as the score counts past it)
        });
        // rewards for the stars reached that weren't paid yet (an extended run can reach more)
        for (let i = rushPaid; i < stars; i++) {
            const r = RUSH_REWARD[i];
            if (r.zaps) addZaps(r.zaps);
            if (r.stars) addStars(r.stars);
            addXP(r.xp);
        }
        rushPaid = Math.max(rushPaid, stars);
        if (stars >= 3 && P.rushStars < 3) setTimeout(() => showToast('Ember colours opened!'), 1600);
        P.rushStars = Math.max(P.rushStars, stars);
        saveProfile();
        questUpdate((q, s) => { if (q.k === 'rush') s.have = Math.max(s.have, stars); });
        $('more-time').style.display = reason === 'time' && inApp && !rushExtended && Ads.rewardedReady() ? '' : 'none';
    }
    function initRush() {
        document.getElementById('best-box').style.display = 'none';
        $('rush-timer').style.display = '';
        const exit = $('btn-exit-daily');
        exit.style.display = '';
        exit.onclick = () => goHome();
        rushUI();
        const say = () => { const no = gameNo; setTimeout(() => { if (no === gameNo && !rushStarted) showToast('Hold to start the clock!'); }, 400); };
        say();
        rushAgain = () => { rushLeft = RUSH_MS; rushStarted = rushExtended = false; rushPaid = 0; lastTick = 0; rushUI(); say(); };
        onGame('pickup', () => { if (!rushStarted) { rushStarted = true; last = performance.now(); } });
        setInterval(rushTick, 100);
        $('btn-more-time').onclick = () => Ads.showRewarded(watched => {
            if (!watched) return;
            rushExtended = true;
            rushLeft = 15000;
            lastTick = 0;
            goOn();   // (game.js: the jar as it was when the time was up)
            ['go-stars', 'go-next', 'more-time', 'revive', 'go-boost', 'go-bonus'].forEach(id => { $(id).style.display = 'none'; });
            rushUI();
        });
    }

    // ---------- home menu ----------
    const SESSION = `${GAME.id}.session`, MENU_NEXT = `${GAME.id}.menuNext`;
    let menuOpen = false;
    function openedCount() { return THEMES.filter(themeOpen).length + SKINS.filter((sk, i) => skinOpen(i)).length; }
    // one of the row under Play: its name, and how it stands in two or three words (news: it is ready now, and says so brightly)
    function tile(id, feature, sub, news) {
        const t = $(id), locked = feature && !featureOpen(feature);
        t.classList.toggle('locked', !!locked);
        t.classList.toggle('has-news', !locked && !!news);
        t.querySelector('small').textContent = locked ? `Level ${FEATURES[feature]}` : news || sub;
    }
    const swatch = t => { const i = document.createElement('i'); i.className = 'swatch'; i.style.background = `linear-gradient(${t.c[0]}, ${t.c[1]})`; return i; };
    const featureIcon = f => f === 'rush' ? watch() : img(ICON[f] || ICON.star);
    const openName = o => o.feature ? FEATURE_NAME[o.feature] : o.theme ? `${o.theme.name} colours` : `${o.set.name} gems`;
    // The app stays open for days. On another day than the one the page began on it begins anew behind the menu: the Daily
    // Challenge said "Done today" all day long, and a streak was lost by believing it.
    function newDay() {
        if (!menuOpen || localDate(0) === TODAY || document.hidden || document.querySelector('.overlay.show')) return;
        saveGame();
        try { sessionStorage.setItem(MENU_NEXT, '1'); } catch (e) {}
        goTo(location.href);
    }
    document.addEventListener('visibilitychange', () => { if (menuOpen && !document.hidden) updateMenu(); });
    function updateMenu() {
        newDay();
        const n = P.level, lo = xpFor(n), hi = xpFor(n + 1), last = n >= MAX_LEVEL;
        $('menu-level').textContent = n;
        $('menu-rank-name').textContent = titleFor(n);
        const pct = last ? 100 : Math.min(100, (P.xp - lo) / (hi - lo) * 100);
        $('menu-xp-fill').style.width = pct + '%';
        $('menu-xp-fill').parentNode.classList.toggle('near', pct >= 80 && !last);
        $('menu-xp-text').textContent = last ? 'Max level' : `${short(P.xp - lo)} / ${short(hi - lo)} XP`;
        // at the end of the bar: what the next level brings
        const next = last ? null : rewardsFor(n + 1), o = next && next.opens[0];
        $('menu-next').style.display = next ? '' : 'none';
        if (next) $('menu-next').replaceChildren(!o ? img(ICON.zap) : o.feature ? featureIcon(o.feature) : o.theme ? swatch(o.theme) : img(MODES[o.set.id].sprites[11]));
        let best = 0, rushBest = 0;
        try { best = parseInt(localStorage.getItem(SET_BEST), 10) || 0; rushBest = parseInt(localStorage.getItem(`${GAME.id}.best.rush`), 10) || 0; } catch (e) {}
        $('menu-best').style.display = best ? '' : 'none';
        $('menu-best-val').textContent = fmt(best);
        $('menu-play-sub').textContent = score > 0 && !isGameOver ? `Your game: ${fmt(score)}` : '';
        fillMenuGoal();
        ensureQuests();
        const claims = featureOpen('quests') ? Q.list.filter(s => questDone(s) && !s.claimed).length : 0;
        tile('tile-daily', 'daily', 'Done ✓', doneToday() ? '' : 'Ready');
        tile('tile-rush', 'rush', rushBest ? fmt(rushBest) : '90 sec');
        $('tile-mine').style.display = GAME.mine ? '' : 'none';
        if (GAME.mine) tile('tile-mine', 'mine', Mine.tileText().split(' · ')[0], Mine.hasNews() ? Mine.tileText().split(' · ')[0] : '');
        tile('tile-quests', 'quests', timeLeft(periodEnds(Q.period) - Date.now()), claims ? `${claims} to claim` : '');
        tile('tile-gems', null, `${SKINS.filter((sk, i) => skinOpen(i)).length} of ${SKINS.length}`, openedCount() > P.seen ? 'New' : '');
        boostUI();
        if (window.Bonus) Bonus.refresh();   // the Lucky Wheel and the Daily Gift (bonus.js)
    }
    // the one next thing to do: a reward that waits, or else the goal that the end of a game shows too
    let menuGoal = null;
    function fillMenuGoal() {
        const g = menuGoal = goals().find(g => g.claim) || nearestGoal(), box = $('menu-goal');
        box.style.display = g ? '' : 'none';
        if (!g) return;
        $('menu-goal-icon').replaceChildren(...g.icon());
        $('menu-goal-text').textContent = g.text;
        $('menu-goal-left').textContent = g.claim ? 'Claim' : g.need >= 1000 ? `${count(g.need - g.have)} to go` : `${fmt(g.have)}/${fmt(g.need)}`;
        $('menu-goal-fill').style.width = Math.min(100, g.have / g.need * 100) + '%';
        box.classList.toggle('done', !!g.claim);
    }
    // a tap on the level: what comes with the next one, and what opens after that
    function nextWords() {
        const n = P.level, r = n >= MAX_LEVEL ? null : rewardsFor(n + 1);
        if (!r) return 'The highest level there is';
        const now = [`+${r.zaps} Zap${r.zaps > 1 ? 's' : ''}`, r.stars ? `+${r.stars} Star` : '', ...r.opens.map(openName)].filter(Boolean).join(', ');
        if (r.opens.length) return `Level ${n + 1}: ${now}`;
        for (let k = n + 2; k <= MAX_LEVEL; k++) { const o = rewardsFor(k).opens[0]; if (o) return `Level ${n + 1}: ${now}. Level ${k}: ${openName(o)}`; }
        return `Level ${n + 1}: ${now}`;
    }
    // The gems of the set in use: its biggest in a heap behind Play, each with its own little life, and a few that float by, near and far.
    // (Placed once when the menu opens or the page changes its size; from there on it is CSS that moves them.)
    function gemsOnMenu() {
        const heap = $('menu-heap'), sky = $('menu-floaters'), w = heap.clientWidth, h = heap.clientHeight, W = sky.clientWidth, H = sky.clientHeight;
        const put = (box, tier, x, y, size, css) => {
            const g = document.createElement('span');
            g.style.cssText = `left:${Math.round(x - size / 2)}px;top:${Math.round(y - size / 2)}px;width:${Math.round(size)}px;height:${Math.round(size)}px;${css}`;
            g.append(img(SPRITES[Math.min(SPRITES.length - 1, tier)]));
            box.append(g);
        };
        heap.innerHTML = sky.innerHTML = '';
        const u = Math.min(h, w * 0.56, 240);   // (how high the heap is)
        if (u > 54) [[9, -0.62, 0.52, 0.62], [8, 0.62, 0.54, 0.6], [10, -0.34, 0.4, 0.78], [11, 0.3, 0.38, 0.84], [7, -0.96, 0.8, 0.46], [6, 0.95, 0.82, 0.44], [5, -0.02, 0.78, 0.5]].forEach(([tier, x, y, size], i) =>
            put(heap, tier, w / 2 + x * u, h - u + y * u + 6, size * u, `--dur:${2.4 + i * 0.37}s;--turn:${i % 2 ? 3 : -3}deg;animation-delay:${-i * 0.7}s`));
        // [level, x, y (% of the page), size, how clear]: the far ones small and pale, the near ones big and half outside (where there is room)
        [[2, 12, 18, 26, 0.5], [4, 89, 21, 32, 0.55], [1, 24, 36, 22, 0.45], [3, 78, 33, 26, 0.5], ...(H > 700 ? [[6, 0, 28, 84, 0.95], [9, 101, 39, 92, 0.95]] : [])].forEach(([tier, x, y, size, a], i) =>
            put(sky, tier, x / 100 * Math.min(W, 620) + Math.max(0, W - 620) / 2, y / 100 * H, size, `opacity:${a};--dur:${5 + i * 0.9}s;animation-delay:${-i * 1.3}s`));
    }
    const page = document.documentElement;
    // the loading screen (#boot, gems/index.html) may still be in front of the menu: what is worth seeing waits until it has gone
    const boot = $('boot'), afterBoot = [];
    const whenSeen = fn => { if (boot && boot.isConnected) afterBoot.push(fn); else fn(); };
    let leaving = 0;
    function openMenu() {
        menuOpen = true;
        Runner.stop(runner);
        clearTimeout(leaving);
        const menu = $('menu');
        menu.classList.remove('out', 'in');
        menu.style.display = 'flex';
        page.classList.add('menu-on');
        void menu.offsetWidth;
        menu.classList.add('in');
        updateMenu();
        wrap();
        gemsOnMenu();
        whenSeen(() => setTimeout(() => { if (menuOpen) showLevelCard(); }, 400));   // (if a level was reached; a mission's reward that is paid as the page opens may bring one too)
        openPresents(700);
    }
    function closeMenu() {
        menuOpen = false;
        clearTimeout(presenting);
        const menu = $('menu');
        menu.classList.remove('in');
        menu.classList.add('out');
        page.classList.remove('menu-on');
        leaving = setTimeout(() => { menu.style.display = 'none'; menu.classList.remove('out'); }, 200);   // (the game is there at once, and takes the finger)
        Runner.run(runner, engine);
    }
    function lockedTap(feature) {
        if (!feature || featureOpen(feature)) return false;
        showToastMenu(`${FEATURE_NAME[feature]} opens at Level ${FEATURES[feature]}`);
        return true;
    }
    // the board's message bubble is behind the menu; show menu messages on the menu itself
    function showToastMenu(text, ms = 2200) {
        const t = $('menu-toast');
        t.textContent = text;
        $('menu').classList.add('says');   // (the goal makes room for it)
        clearTimeout(showToastMenu.timer);
        showToastMenu.timer = setTimeout(() => $('menu').classList.remove('says'), ms);
    }

    // ---------- presents ----------
    // What opens with a level is a present that unwraps in the place where it will be from now on: on the menu (the modes, the
    // gift, the wheel) or beside the jar (Undo, Star). One at a time, each once: P.shown keeps which. For a player from before
    // there were presents all that is open has been shown.
    const PLACE = { daily: 'tile-daily', mine: 'tile-mine', gift: 'side-gift', quests: 'tile-quests', wheel: 'side-wheel', rush: 'tile-rush', undo: 'btn-undo', star: 'btn-star' };
    const SAYS = { daily: 'a new goal every day', mine: 'dig down, stage by stage', gift: 'one is waiting every day', quests: 'small jobs, good rewards', wheel: 'one free spin a day', rush: '90 seconds, no time to think',
        undo: 'it takes back your last drop', star: 'it lifts a gem one level' };
    if (!Array.isArray(P.shown)) P.shown = P.tutorial || P.level > 1 ? Object.keys(FEATURES).filter(featureOpen) : [];
    const byTheJar = f => PLACE[f].startsWith('btn');
    const presents = jar => Object.keys(FEATURES).filter(f => featureOpen(f) && byTheJar(f) === !!jar && !P.shown.includes(f)).sort((x, y) => FEATURES[x] - FEATURES[y]);
    let presenting = 0;
    const wrap = () => {
        for (const f of Object.keys(PLACE)) $(PLACE[f]).classList.toggle('wrapped', featureOpen(f) && !P.shown.includes(f));
        $('btn-go-home').classList.toggle('has-present', !!GAME.menu && presents().length > 0);   // (the end panel's button to the menu says that some wait there)
    };
    const covered = () => !!document.querySelector('.overlay.show') || $('mine-map').style.display === 'flex' || !!boot && boot.isConnected;
    function unwrapOne(f) {
        const e = $(PLACE[f]);
        P.shown.push(f);
        saveProfile();
        wrap();
        e.classList.remove('unwrapped');
        void e.offsetWidth;
        e.classList.add('unwrapped');
        setTimeout(() => e.classList.remove('unwrapped'), 700);
        (byTheJar(f) ? showToast : showToastMenu)(`${FEATURE_NAME[f].replace(' booster', '')}: ${SAYS[f]}`);
        Sound.play('claim');
        Haptics.play('praise', 1);
    }
    function openPresents(ms) {      // one after the other, once no panel is up
        clearTimeout(presenting);
        if (presents().length) presenting = setTimeout(() => {
            if (!menuOpen) return;
            const f = !covered() && presents()[0];
            if (f) unwrapOne(f);
            openPresents(f ? 1700 : 500);
        }, ms);
    }
    function wrappedTap(f) {         // a tap on a present opens it at once
        if (!$(PLACE[f]).classList.contains('wrapped')) return false;
        unwrapOne(f);
        openPresents(1700);
        return true;
    }
    // What the game has to say beside the jar, one thing a drop, and only when nothing else is being said (a drop may bring the
    // Rainbow gem with its own words): the line, when the pile first comes near it; a booster that has opened.
    onGame('drop', () => setTimeout(() => {
        if (tut || isGameOver || menuOpen || !quiet()) return;
        const line = P.line && !FLOAT && !SWIRL && nearLine(), present = presents(true)[0];
        if (line || present) loud(2400);
        if (line) teachLine();
        else if (present) unwrapOne(present);
    }, 300));

    function initMenu() {
        const on = (id, f, go) => { $(id).onclick = () => { if (f && (wrappedTap(f) || lockedTap(f))) return; go(); }; };
        on('menu-play', '', () => { closeMenu(); maybeTutorial(); });
        on('menu-settings', '', () => settings.classList.add('show'));
        on('tile-daily', 'daily', () => { saveGame(); goTo(location.pathname + '?daily'); });
        on('tile-rush', 'rush', () => { saveGame(); goTo(location.pathname + '?rush'); });
        on('tile-mine', 'mine', () => Mine.openMap());
        on('tile-quests', 'quests', () => { renderQuests(); $('quests').classList.add('show'); });
        on('tile-gems', '', () => openCollection(true));
        on('menu-goal', '', () => { if (menuGoal && menuGoal.claim) { renderQuests(); $('quests').classList.add('show'); } else if (menuGoal && /^set/.test(menuGoal.id)) openCollection(true); else { closeMenu(); maybeTutorial(); } });
        document.querySelector('.menu-profile').onclick = () => showToastMenu(nextWords(), 3200);
        $('btn-close-quests').onclick = () => { $('quests').classList.remove('show'); updateMenu(); if (overReady()) fillGoal(true); if (!menuOpen) Runner.run(runner, engine); showLevelCard(); };   // (a reward may have brought a level)
        // the settings panel opened from the menu: keep the game paused behind the menu when it closes
        $('btn-close-settings').addEventListener('click', () => { if (menuOpen) Runner.stop(runner); });
        $('menu-boost').onclick = () => { if (!boostOn()) offerBoost(); };
        window.addEventListener('resize', () => { if (menuOpen) gemsOnMenu(); });
        setInterval(() => { if (menuOpen) updateMenu(); if ($('quests').classList.contains('show')) $('quests-timer').textContent = `New quests in ${timeLeft(periodEnds(Q.period) - Date.now())}`; }, 30000);
    }
    goHome = () => {
        if (DAILY || RUSH || MINE) {
            try { sessionStorage.setItem(MENU_NEXT, '1'); if (MINE) sessionStorage.setItem(`${GAME.id}.mapNext`, '1'); } catch (e) {}   // a stage: back to the map
            goTo(location.pathname);
        } else {
            settings.classList.remove('show');
            openMenu();
        }
    };

    // the Collection (gem sets and jar colours), from the menu or the settings
    function openCollection(fromMenu) {
        renderSets();
        renderThemes();
        P.seen = openedCount();
        saveProfile();
        const c = $('collection');
        c.dataset.from = fromMenu ? 'menu' : 'settings';
        if (!fromMenu) settings.classList.remove('show');
        c.classList.add('show');
    }
    function renderThemes() {
        $('themes-title').style.display = '';
        const box = $('themes');
        box.innerHTML = '';
        for (const t of THEMES) {
            const open = themeOpen(t);
            const b = document.createElement('button');
            b.className = 'theme' + (open ? '' : ' locked') + ((P.theme || 'default') === t.id ? ' on' : '');
            const sw = document.createElement('i');
            sw.style.background = `linear-gradient(${t.c[0]}, ${t.c[1]})`;
            const label = document.createElement('span');
            if (open) label.textContent = t.name;
            else {
                label.className = 'need-chip';
                if (t.level) label.append(img(ICON.star), String(t.level));
                else if (t.rush3) label.append(watch(), '3★');
                else if (t.streak) label.append(img(ICON.daily), String(t.streak));
                else if (t.mine) label.append(img(ICON.mine), String(t.mine));
                else label.append(img(ICON.quests), String(t.quests));
            }
            b.append(sw, label);
            b.onclick = () => {
                if (!open) { showToast(themeNeed(t)); if (menuOpen) showToastMenu(themeNeed(t)); return; }
                P.theme = t.id;
                saveProfile();
                applyTheme(t.id);
                renderThemes();
            };
            box.append(b);
        }
    }

    // ---------- the first game: a lesson that is played ----------
    // A new player begins in the jar, not on the menu, with the first gem in hand. The first gems come in a row made by hand,
    // the same for every new player: it is a lesson (nothing after it is arranged). Three alike, then always the like of what
    // has just been made, twice over, so that a player who drops each gem on its like sees the first Fever after some twenty
    // seconds (tried on simulated players: 9 in 10 of those). The hints are a hand, a ring on the gem to aim at and a few
    // words. One at a time, never while one of the game's own messages is up, gone when the gem is let go, and fewer and
    // fewer: after the first gems the ring only comes to a player who takes long.
    // As long as the lesson lasts (`tut` > 0) the missions wait (missions.js), so nothing else asks for attention.
    const LESSON = [1, 1, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5].map(n => n - 1), HELP = 7;   // (the ring is there at once for so many drops)
    let tut = 0;                // 1: hold and let go, 2: two alike, 3: merges in a row, 4: the player knows it (0: no lesson)
    let tutDrops = 0, tutNext = 0, target = null, follow = 0;
    const words = $('lesson'), ring = $('tut-ring'), show = $('tut-show'), logo = $('tut-logo'), skip = $('tut-skip');
    const jarGems = () => Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.isMerging);
    const like = () => rainbow.now ? null : jarGems().filter(b => b.tier === currentTier && !b.isDropping).sort((a, c) => a.position.y - c.position.y)[0] || null;
    function aimAt(gem) {       // the ring, on a gem of the jar (it goes with it if it rolls)
        target = gem;
        clearInterval(follow);
        ring.classList.toggle('on', !!gem);
        if (!gem) return;
        const at = () => {
            if (!target || target.isMerging || target.gone) { aimAt(null); return; }
            ring.style.left = target.position.x / GAME_WIDTH * 100 + '%';
            ring.style.top = target.position.y / GAME_HEIGHT * 100 + '%';
        };
        ring.style.setProperty('--r', `${(TIERS[gem.tier] + 7) * board.clientWidth / GAME_WIDTH}px`);
        at();
        follow = setInterval(at, 60);
    }
    function hint(text, gem) {
        aimAt(gem || null);
        if (text && toastUp) text = '';
        if (text) words.textContent = text;
        words.classList.toggle('on', !!text);
    }
    function showHow(on) {      // the hand: it presses, slides, lets go, to one side and then to the other
        show.style.display = on ? '' : 'none';
        if (!on) return;
        const k = board.clientWidth / GAME_WIDTH, r = TIERS[currentTier], ghost = $('tut-ghost');
        ghost.src = SPRITES[currentTier];
        ghost.style.cssText = `width:${2 * r * k}px;margin-left:${-r * k}px;top:${(spawnY(currentTier) - r) * k}px`;
        show.style.setProperty('--go', `${125 * k}px`);
        show.style.setProperty('--fall', `${(GAME_HEIGHT - r - spawnY(currentTier)) * k}px`);
        $('tut-hand').onanimationiteration = () => show.style.setProperty('--side', show.style.getPropertyValue('--side') === '-1' ? '1' : '-1');
    }
    function nextHint() {       // the gem that was let go has landed, and what came of it is seen
        if (!tut || isGameOver) return;
        const hot = fever > 0 || combo >= FEVER.every - 3;
        if (tutDrops >= LESSON.length && (!hot || tutDrops > LESSON.length + 12)) { endTutorial(); return; }
        const gem = like();
        if (!gem) return;
        if (tut === 2) hint('Two alike make a better one', gem);
        else if (tut === 3) hint('Merges in a row pay more', gem);
        else if (tutDrops < HELP) hint('', gem);
        else tutNext = setTimeout(() => hint('', like()), 2400);   // (it takes a while: where would it go?)
    }
    const hintIn = ms => { clearTimeout(tutNext); tutNext = setTimeout(nextHint, ms); };
    function maybeTutorial() {
        if (P.tutorial || DAILY || RUSH || MINE || isGameOver) return;
        if (jarGems().length || score > 0 || P.level > 1) { P.tutorial = true; saveProfile(); return; }   // somebody who knows the game
        tut = 1;
        tutDrops = 0;
        if (!SET_HINT) {        // (a set with a rule of its own begins with its own hint, and its own gems)
            [currentTier, nextTier] = LESSON;
            dropRow = [...LESSON.slice(2), randomDropTier()];   // (and one that is drawn, so that the row is over before a Rainbow gem may come)
            updateUI();
        }
        skip.style.display = '';
        hint('Slide, then let go');
        showHow(true);
    }
    function endTutorial(again) {   // (again: only put away, it will come again)
        clearTimeout(tutNext);
        tut = 0;
        dropRow = [];
        if (again !== true) { P.tutorial = true; P.line = true; saveProfile(); }
        hint('');
        showHow(false);
        logo.classList.add('off');
        skip.style.display = 'none';
    }
    // The line is taught when it matters: the first time the pile comes near it (P.line: this player still has to hear it)
    const nearLine = () => jarGems().some(b => !b.isDropping && b.position.y - b.currentRadius < DANGER_Y + 120);
    function teachLine() {
        P.line = false;
        saveProfile();
        const line = document.querySelector('.danger-line');
        line.classList.add('highlight');
        setTimeout(() => line.classList.remove('highlight'), 3200);
        showToast('Keep the gems under this line');
    }
    function initTutorial() {
        skip.onclick = () => endTutorial();
        // (a message of the game goes first: ours steps aside)
        toastEl.addEventListener('animationstart', () => { toastUp = true; words.classList.remove('on'); });
        for (const e of ['animationend', 'animationcancel']) toastEl.addEventListener(e, () => { toastUp = false; });
        onGame('pickup', () => {
            if (!tut) return;
            clearTimeout(tutNext);
            if (tut > 1) return;
            logo.classList.add('off');
            hint('');
            showHow(false);
            tutNext = setTimeout(() => { if (tut === 1 && holding !== null) hint('Now let go'); }, 1300);
        });
        onGame('drop', () => {
            if (!tut) return;
            hint('');
            tut = Math.max(2, tut);
            tutDrops++;
            hintIn(1500);
        });
        onGame('land', () => { if (tut > 1) hintIn(160); });
        onGame('merge', () => { if (tut > 1) { hint(''); tut = Math.min(4, tut + 1); hintIn(420); } });
        onGame('fever', on => { if (tut && !on) hintIn(900); });
        onGame('gameOver', () => { if (tut) endTutorial(); });
    }

    // ---------- listening to the game ----------
    onGame('merge', (tier, points, comboNow, seeded) => {
        addXP(points);
        questUpdate((q, s) => {
            if (q.k === 'make' && q.t === tier) { if (!seeded) s.have++; }   // (not gems made from ones a stage gave)
            else if (q.k === 'total') s.have += points;
            else if (q.k === 'score1') s.have = Math.max(s.have, score);
            else if (q.k === 'combo') s.have = Math.max(s.have, comboNow);
        });
    });
    onGame('fever', on => { if (on && fever === FEVER.steps) questUpdate((q, s) => { if (q.k === 'fever') s.have++; }); });   // (not one that comes back with the saved game or a drop taken back: only a new one is whole)
    onGame('rainbow', what => { if (what === 'merge') questUpdate((q, s) => { if (q.k === 'rainbow') s.have++; }); });
    onGame('discover', tier => addXP(250 * (tier + 1)));   // (game.js THE SWIRL: a level made for the first time ever)
    onGame('gameOver', (reason, sc) => {
        questUpdate((q, s) => { if (q.k === 'games') s.have++; });
        if (RUSH) rushEnd(reason, sc);
        fillGoal();
        // 2x XP for the next games: offered here only when no other ad is (Keep Going, more time, more drops)
        const otherOffer = ['revive', 'more-time', 'more-drops'].some(id => $(id).style.display !== 'none');
        $('go-boost').style.display = canBoost() && !otherOffer ? '' : 'none';
        if (window.Bonus) Bonus.onGameOver();
        $('btn-go-home').style.display = '';
        overLater(() => { if (!document.querySelector('#quests.show, #gift.show, #wheel.show')) showLevelCard(); }, 1900);   // (when the bar has filled; if the next game has begun by then it waits for its end)
    });
    onGame('revive', () => { ['go-next', 'go-stars', 'go-boost', 'go-bonus'].forEach(id => { $(id).style.display = 'none'; }); });
    onGame('daily', streak => {
        addXP(10000);
        if (streak >= 7 && P.bestStreak < 7) setTimeout(() => showToast('Frost colours opened!'), 2600);
        P.bestStreak = Math.max(P.bestStreak, streak);
        saveProfile();
    });

    // ---------- every button and panel ----------
    // Each button answers in the same way: it dips (CSS), ticks, and is felt in the finger. (The settings do that on their own, game.js.)
    document.addEventListener('click', e => {
        const b = e.target.closest && e.target.closest('button, a.pill');
        if (!b || b.closest('#settings')) return;
        Sound.unlock();
        Sound.play('tap');
        Haptics.play('tap');
    }, true);
    // A tap beside a panel closes it: nothing is lost by it (the settings, the missions and a stage's card do that already)
    for (const id of ['quests', 'wheel', 'gift', 'collection']) $(id).addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.querySelector('.btn-close').click(); });

    // ---------- start ----------
    if (P.seen < 0) { P.seen = openedCount(); saveProfile(); }   // a new player: nothing new to see yet
    applyTheme(themeOpen(THEMES.find(t => t.id === P.theme) || THEMES[0]) ? P.theme : 'default');
    if (levelOf(P.xp) > P.level) addXP(0.0001);   // catch up on levels from an older save
    setStarOpen(featureOpen('star'));
    setUndoOpen(featureOpen('undo'));
    wrap();
    $('btn-go-boost').onclick = () => offerBoost();
    setInterval(boostUI, 1000);
    boostUI();
    // home after a game: the menu comes up in the same page, with a new game waiting behind it
    $('btn-go-home').onclick = () => overReady() && Ads.showInterstitial(() => {
        if (DAILY || RUSH) { goHome(); return; }   // (from another mode, which is a page of its own)
        newGame();
        if (GAME.menu) openMenu();
    });
    if (GAME.menu) {
        $('btn-home').style.display = '';
        $('btn-home').onclick = () => goHome();
        initMenu();
    }
    // the Collection from the settings also shows the jar colours
    $('btn-gems').addEventListener('click', () => { renderThemes(); P.seen = openedCount(); saveProfile(); });
    $('go-next').onclick = () => { if (overReady() && $('go-next').classList.contains('done')) { renderQuests(); $('quests').classList.add('show'); } };
    initTutorial();
    if (RUSH) initRush();
    else if (!DAILY && !MINE) {
        $('lvl-chip').style.display = '';
        $('lvl-chip').onclick = () => { if (!ending) goHome(); };   // (not in the finale: the panel after the game would come over the menu)
        updateChip();
    }
    let showMenu = false;
    try {
        showMenu = GAME.menu && !DAILY && !RUSH && !MINE && (!sessionStorage.getItem(SESSION) || !!sessionStorage.getItem(MENU_NEXT));
        sessionStorage.setItem(SESSION, '1');
        sessionStorage.removeItem(MENU_NEXT);
    } catch (e) {}
    keepGoals();
    // the very first time there is nothing to choose yet: straight into the jar, with the game's name over it until the first touch
    const brandNew = !P.tutorial && P.level === 1 && !P.xp && !bestScore && !score && !jarGems().length;
    if (showMenu && !brandNew) { openMenu(); window.addEventListener('DOMContentLoaded', () => { if (menuOpen) updateMenu(); }); }   // (again: the missions are in a later file)
    else {
        maybeTutorial();
        if (tut && brandNew) logo.style.display = '';
    }

    // The loading screen goes once the first screen and its gems are in, or 4 seconds after the game is ready, whatever
    // still comes: its name flies to its place in the menu or in the jar
    function unboot() {
        if (!boot || boot.className) return;
        const from = boot.querySelector('img'), to = menuOpen ? $('menu-logo') : logo.style.display !== 'none' ? logo : null;
        boot.className = 'off';
        const a = from.getBoundingClientRect(), b = to && to.getBoundingClientRect();
        const move = from.animate && !calm() && b && b.width && a.width ? { transform: `translateY(-50%) translate(${b.x + b.width / 2 - a.x - a.width / 2}px, ${b.y + b.height / 2 - a.y - a.height / 2}px) scale(${b.width / a.width})` } : null;
        const end = () => { if (move) to.style.visibility = ''; boot.remove(); afterBoot.splice(0).forEach(fn => fn()); };
        setTimeout(end, 600);
        if (move) { to.style.visibility = 'hidden'; from.animate([{ transform: 'translateY(-50%)' }, move], { duration: 380, easing: 'cubic-bezier(0.3, 0, 0.2, 1)', fill: 'forwards' }).onfinish = end; }
        else { from.style.transition = 'opacity 0.25s'; from.style.opacity = 0; }
    }
    window.addEventListener('load', unboot);
    window.addEventListener('DOMContentLoaded', () => setTimeout(unboot, 4000));

    // for tests, the console and the Gem Mine (mine.js)
    window.Meta = { P, xpFor, levelOf, addXP, openMenu, renderQuests, get quests() { ensureQuests(); return Q; }, rushStarsFor, THEMES, applyTheme,
        refreshMenu: () => { updateMenu(); wrap(); if (menuOpen) openPresents(500); }, unwrap: wrappedTap, featureOpen, FEATURES, ICON, showLevelCard, showToastMenu, timeLeft,
        boostOn, boostLeft, startBoost,
        get tutorialStep() { return tut; }, get loud() { return performance.now() < loudUntil; }, get rushLeft() { return rushLeft; }, set rushLeft(v) { rushLeft = v; }, get menuOpen() { return menuOpen; } };
})();
