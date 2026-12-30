// --- HUD ---
// What the game is doing right now, to be read at a glance: a fire that every merge of a combo feeds and that starts
// Fever when it is full; the line and how long is left when the jar is full; how far the best score is.
// It is all read from the game's own numbers after a step and written to the page only when something has changed, so
// it is right after an Undo, a saved game or a new one as well, and costs next to nothing.
// (GAME.fever: Gem Jar. The fire is not in the Gem Mine, which has no Fever, nor in the fruit game.)
const Hud = (() => {
    const ON = !!GAME.fever;
    const $ = id => document.getElementById(id);
    const GRACE = SWIRL ? SWIRL.grace : 180;   // the steps a full jar is given (game.js dangerTimer)
    // (an animation on an element from its start again)
    const replay = (el, name) => { el.classList.remove(name); void el.offsetWidth; el.classList.add(name); };

    // ---------- the fire: the combo, what it is worth, the way to Fever ----------
    // Each merge feeds the flame and lights a piece of the ring around it. A drop that merges nothing makes it small,
    // the second one smaller, and the third puts it out (COMBO_BREAK). The number is what a merge is worth just now:
    // the combo's multiplier, doubled in Fever, when the ring is the ten seconds running out.
    let gauge = null, arc = null, worth = null, told = 0, telling = '';
    const shown = { combo: -1, miss: -1, fill: -1, left: -1, fever: null, worth: '' };
    const TOLD = `${GAME.id}.told.fever`, TELL = 3;   // (how often a player is told what the fire is for)
    function makeGauge() {
        const place = $('row-left');
        if (!FEVER || !place) return;
        const cuts = Array.from({ length: FEVER.every }, (_, i) => `<path d="M32 3v7" transform="rotate(${360 * i / FEVER.every} 32 32)"/>`).join('');
        place.innerHTML = `<div id="gauge" class="cold" role="img" aria-label="Combo">
            <svg viewBox="0 0 64 64" aria-hidden="true">
                <circle class="disc" cx="32" cy="32" r="30"/>
                <circle class="track" cx="32" cy="32" r="25.5"/>
                <circle class="arc" cx="32" cy="32" r="25.5" pathLength="100" stroke-dasharray="0 200" transform="rotate(-90 32 32)"/>
                <g class="cuts">${cuts}</g>
                <g class="flame"><use class="lick" href="#flame"/></g>
            </svg>
            <b id="worth"></b>
            <i class="puff"></i>
        </div>`;
        gauge = $('gauge'); worth = $('worth'); arc = gauge.querySelector('.arc');
        try { told = Math.max(0, localStorage.getItem(TOLD) | 0); } catch (e) {}
        fire();
    }
    function fire() {
        const hot = fever > 0, fill = feverFill(), left = hot ? Math.ceil(feverLeft() * 50) / 50 : 0, miss = SWIRL ? 0 : Math.min(COMBO_BREAK, combo ? dropsWithoutMerge : 0);
        if (combo === shown.combo && miss === shown.miss && fill === shown.fill && left === shown.left && hot === shown.fever) return;
        const grew = combo > shown.combo && shown.combo >= 0, was = shown.fever;
        if (combo !== shown.combo || hot !== shown.fever) {
            const times = comboMultiplier() * (hot ? FEVER.times : 1), text = times > 1 ? `×${+times.toFixed(1)}` : '';
            if (text !== shown.worth) { worth.textContent = text; shown.worth = text; }
            gauge.setAttribute('aria-label', combo ? `Combo ${combo}, points ${text || '×1'}${hot ? ', Fever' : ''}` : 'Combo');
        }
        Object.assign(shown, { combo, miss, fill, left, fever: hot });
        gauge.classList.toggle('cold', !combo && !hot);
        gauge.classList.toggle('fever', hot);
        gauge.classList.toggle('near', !hot && fill >= 0.7 && !miss);
        gauge.classList.toggle('low', !hot && miss === 1);
        gauge.classList.toggle('last', !hot && miss >= COMBO_BREAK && miss > 0);
        gauge.style.setProperty('--fire', (hot ? 1 : combo ? 0.5 + 0.5 * fill : 0).toFixed(2));
        arc.setAttribute('stroke-dasharray', `${((hot ? left : fill) * 100).toFixed(1)} 200`);
        if (grew && was === hot) replay(gauge, 'fed');
        if (hot && !was) replay(gauge, 'lit');
        // the first few times: what it is for, when Fever is not far (it counts along, and goes when the combo is over or Fever is there)
        const toGo = `${Math.max(1, Math.round((1 - fill) * FEVER.every))} more in a row: Fever!`;
        if (toastEl.textContent !== telling || performance.now() > toastUntil) telling = '';
        else if (hot || !combo) { hideToast(); telling = ''; }
        else toastEl.textContent = telling = toGo;
        if (told < TELL && !hot && fill >= 0.5 && fill < 0.6 && grew && !DAILY && !document.querySelector('#mission-card.mi-on')) {
            showToast(telling = toGo);
            told++;
            try { localStorage.setItem(TOLD, told); } catch (e) {}
        }
    }

    // ---------- the jar is full: the line fills with red, from both sides to the middle ----------
    // As long as a gem lies wholly above the line the time runs; it is over when the two ends meet. Got out of it late:
    // a sigh of relief. The line itself shows more clearly the nearer the pile comes to it.
    const BEATS = [0.03, 0.36, 0.69];   // a heartbeat at each (of the time that has run)
    const LATE = 0.5;                   // got out of it after this much: that was close
    let danger = null, alarm = 0, alarmShown = 0, beat = 0, near = -1, tick = 0, relief = 0;
    function makeDanger() {
        danger = document.createElement('div');
        danger.id = 'danger';
        danger.innerHTML = '<i></i><i></i>';
        board.appendChild(danger);
        if (!CLASH && !SWIRL && typeof FX === 'object' && FX.dangerGlow) FX.dangerGlow(over);
    }
    // the gems that lie above the line, while the time runs: [x, y, r] (fx.js rings them in red)
    function over() {
        if (!(alarm > 0) || isGameOver) return [];
        return Matter.Composite.allBodies(engine.world).filter(b => b.tier !== undefined && !b.isMerging && !b.isDropping && !b.isGrowing
            && (FLOAT ? b.bounds.min.y > GAME_HEIGHT - DANGER_Y : b.bounds.max.y < DANGER_Y)).map(b => [b.position.x, b.position.y, b.currentRadius]);
    }
    function line() {
        const k = isGameOver ? 0 : Math.max(0, Math.min(1, dangerTimer / GRACE));
        if (k < alarm - 0.001 && !isGameOver) {   // the player got out of it
            emitGame('saved', alarm);
            if (alarm >= LATE && steps - relief > 600) {   // (not every time a pile trembles at the line)
                relief = steps;
                Sound.play('saved');
                FX.word('PHEW!', true, 0.9);
                if (!SWIRL) replay(danger, 'saved');
            }
        }
        if (k > 0 && k < alarm) beat = 0;
        if (k === 0) beat = 0;
        else while (beat < BEATS.length && k >= BEATS[beat]) { Sound.play('danger', BEATS[beat]); Haptics.play('danger', BEATS[beat]); beat++; }
        alarm = k;
        if (Math.abs(k - alarmShown) >= 0.015 || (k === 0) !== (alarmShown === 0)) {
            alarmShown = k;
            emitGame('danger', k);
            if (!SWIRL) { danger.style.setProperty('--k', k.toFixed(3)); danger.classList.toggle('on', k > 0.04); }
        }
        if (SWIRL || ++tick % 12) return;
        // how near the pile is to the line: 0 (more than a hand below) to 1 (at it)
        let top = GAME_HEIGHT;
        for (const b of Matter.Composite.allBodies(engine.world)) if (b.tier !== undefined && !b.isDropping && !b.isMerging) top = Math.min(top, FLOAT ? GAME_HEIGHT - b.bounds.max.y : b.bounds.min.y);
        const n = Math.round(Math.max(0, Math.min(1, 1 - (top - DANGER_Y) / 110)) * 10) / 10;
        if (n !== near) { near = n; board.style.setProperty('--near', n); }
    }

    // ---------- the best score, and round numbers ----------
    // A thin bar under the crown fills up as the score comes near the best; the crown stirs when it is close.
    const ROUND = 5000;
    const EARLY = 2000;   // (a best score lower than this is passed without a word)
    let bar = null, barAt = -1, close = false, passed = false, rounds = 0;
    function makeCrown() {
        const box = $('best-box');
        if (!box || MINE) return;
        box.insertAdjacentHTML('beforeend', '<span id="best-bar"><i></i></span>');
        bar = box.querySelector('#best-bar i');
    }
    function crown(fresh) {
        if (MINE) return;
        const k = startBest > 0 ? Math.min(1, score / startBest) : 1, at = Math.round(k * 100);
        if (at !== barAt && bar) { barAt = at; bar.parentElement.style.display = startBest > 0 ? '' : 'none'; bar.style.transform = `scaleX(${at / 100})`; }   // (no best yet: nothing to chase)
        const c = k >= 0.8 && k < 1;
        if (c !== close) { close = c; $('best-box').classList.toggle('close', c); }
        const p = startBest >= EARLY && score > startBest;
        if (p && !passed && !fresh) { FX.word('NEW BEST!', false, 1.2); FX.confetti(26); }   // (the sound is the crown's: game.js tickScore)
        passed = p;
        const r = Math.floor(score / ROUND);
        if (r > rounds && !fresh && !p) { replay(scoreEl, 'round'); Sound.play('multiplier', Math.min(10, r)); }
        rounds = r;
        scoreEl.classList.toggle('long', score >= 100000);
    }

    // ---------- Gem Rush: the three stars, and the points the next one takes ----------
    let goal = null, got = -1;
    function makeGoal() {
        if (!RUSH || !window.rushStars) return;
        $('row-right').innerHTML = `<div id="rush-goal"><span>${'<img src="assets/ui/icon_star.webp" alt="">'.repeat(3)}</span><b></b></div>`;
        goal = $('rush-goal');
    }
    function stars(fresh) {
        const n = rushStars.filter(t => score >= t).length;
        if (n === got) return;
        const won = n > got && !fresh;
        got = n;
        goal.querySelectorAll('img').forEach((im, i) => im.classList.toggle('on', i < n));
        goal.querySelector('b').textContent = n < rushStars.length ? rushStars[n].toLocaleString('en-US') : 'All three!';
        if (won) { replay(goal, 'won'); Sound.play('star', n - 1); Haptics.play('merge', 4 + n, 0); }
    }

    // ---------- together ----------
    let steps = 0, seen = -1;
    function look() {
        steps++;
        if (gauge) fire();
        line();
        if (score !== seen) { crown(score < seen); if (goal) stars(score < seen); seen = score; }
    }
    function fresh() {   // a new game, or one that was saved: nothing is announced
        alarm = alarmShown = beat = tick = steps = 0; near = -1; relief = -600;
        danger.classList.remove('on', 'saved');
        danger.style.setProperty('--k', 0);
        Object.assign(shown, { combo: -1, miss: -1, fill: -1, left: -1, fever: null, worth: null });
        if (gauge) { gauge.classList.remove('fed', 'lit', 'gone'); fire(); }
        barAt = -1; passed = false; close = false;
        $('best-box').classList.remove('close');
        scoreEl.classList.remove('round');
        crown(true); got = -1; if (goal) { goal.classList.remove('won'); stars(true); }
        seen = score;
    }
    window.addEventListener('DOMContentLoaded', () => {
        if (!ON) return;
        makeGauge(); makeDanger(); makeCrown(); makeGoal(); fresh();
        Matter.Events.on(engine, 'afterUpdate', look);
        onGame('restart', fresh);
        onGame('comboBreak', n => { if (gauge && n >= 3) { replay(gauge, 'gone'); if (n >= 5) Sound.play('comboLost'); } });
        onGame('gameOver', () => { danger.classList.remove('on'); });
        window.addEventListener('load', fresh);   // (a saved game may come back in Fever: game.js)
    });
    return {};
})();
