// The sounds, measured (sound_lab.js records them): every set is about equally loud, nothing clips, clicks or shrieks,
// everything starts at once and ends in silence, the notes are in tune and in the key, the worst storm of merges costs
// no frames, the music follows the game, and the settings do what they say.
//   node tools/tests/sound_test.js [quick] [settings] [music] [beat] [storm] [names] [sets | rocks neon ...]
const { chromium, open, checker } = require('./lib.js'), lab = require('./sound_lab.js');
const { one, merge } = lab;
const SETS = ['rocks', 'crystal', 'ocean', 'royal', 'cosmic', 'volcano', 'pixel', 'odd', 'cyber', 'neon', 'pets', 'atoms', 'fruit'];
const KEYS = { rocks: 0, crystal: 4, ocean: 5, royal: 2, cosmic: 8, volcano: 9, pixel: 0, odd: 7, cyber: 9, neon: 5, pets: 7, atoms: 2, fruit: 0 };
const NAMES = ['drop', 'land', 'pop', 'combo', 'bigMerge', 'danger', 'saved', 'comboLost', 'multiplier', 'discover', 'finale', 'countUp', 'whoosh', 'start', 'gameOver', 'feverStart', 'feverEnd', 'rainbow', 'rainbowMerge', 'mission',
    'missionSet', 'levelUp', 'claim', 'star', 'fill', 'tap', 'newBest', 'praise', 'maxMerge', 'tick', 'hop', 'boing', 'kick', 'beatHit', 'offBeat', 'seat', 'lastSeat', 'count', 'found', 'zap', 'bombReady', 'boom', 'melt', 'calm', 'clash', 'cinder', 'glitch', 'stageClear', 'outOfDrops'];
const SMALL = [one('drop', 0.5, ['drop', 0]), one('land 1', 0.6, ['land', 0, 1]), one('land 8', 0.8, ['land', 7, 1]), ...[2, 4, 6].map(l => one(`merge to ${l}`, 1.9, ...merge(l - 1))), ...[3, 10, 20].map(n => one(`chain ${n}`, 2.6, ...merge(2, n)))];
const TUNE = [2, 3, 5, 9, 15].map(n => ({ ...one(`note ${n}`, 2.7, ['combo', n - 2]), from: 0.2 }));
const GREAT = [one('merge to 8', 2.8, ...merge(7)), one('merge to 11', 3.2, ...merge(10)), one('fever', 3, ['feverStart']), one('last of the finale', 3, ['finale', 9, 10])];

(async () => {
    const args = process.argv.slice(2), some = args.filter(a => SETS.includes(a)), wanted = n => !args.length || args.includes(n) || (n === 'sets' && some.length);
    const browser = await chromium.launch(), check = checker(), each = async (list, n, job) => { const q = list.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await job(q.shift()); })); };
    const rows = {}, errs = [], shut = async page => { errs.push(...new Set(page.errs)); await page.context().close(); };

    // every set
    const played = some.length ? some : SETS, sets = () => each(played, 2, async set => {
        const { pieces, seconds } = lab.layOut([...SMALL, ...GREAT, ...TUNE]), page = await lab.openStudio(browser, set === 'fruit' ? 'rocks' : set, seconds, { path: set === 'fruit' ? '/' : undefined });
        await lab.record(page, pieces);
        rows[set] = await lab.measure(page, pieces);
        await shut(page);
    });

    // the rest, on one set each
    const storm = async () => {   // twenty great merges a second, for two seconds, over the music, with everything else on top
        const cues = [], page = await lab.openStudio(browser, 'volcano', 8, { audio: { music: 0, voice: true }, song: 'carefree' });
        for (let i = 0; i < 40; i++) cues.push({ at: 1 + i * 0.05, play: [...merge(i % 5 ? 4 + i % 4 : 11, i + 2), ['land', 9, 1], ['multiplier', i], ...(i % 10 ? [] : [['feverStart'], ['maxMerge'], ['discover'], ['praise', 3]])] });
        await page.evaluate(() => { const start = AudioBufferSourceNode.prototype.start; window._sounds = 0; AudioBufferSourceNode.prototype.start = function (...a) { _sounds++; return start.apply(this, a); }; });
        await lab.record(page, cues);
        const r = await page.evaluate(() => { let peak = 0, flat = 0, jump = 0; for (let ch = 0; ch < 2; ch++) { const d = take.getChannelData(ch); for (let i = 1; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; if (v > 0.965 && Math.abs(d[i] - d[i - 1]) < 1e-5) flat++; jump = Math.max(jump, Math.abs(d[i] - d[i - 1])); } } return { peak, flat, jump, sounds: _sounds }; });
        check('the worst storm of merges never clips', r.peak <= 0.971 && r.flat < 40, `peak ${(20 * Math.log10(r.peak)).toFixed(2)} dB, ${r.flat} flat samples, biggest step ${r.jump.toFixed(2)}, ${r.sounds} sounds in 2 s`);
        await shut(page);
    };
    const names = async () => {
        const { pieces, seconds } = lab.layOut(NAMES.map(n => one(n, 1.2, n === 'finale' ? [n, 3, 9] : n === 'land' ? [n, 4, 1] : n === 'maxMerge' ? [n] : [n, 1])), 0.1), page = await lab.openStudio(browser, 'atoms', seconds);
        await lab.record(page, pieces);
        const got = await lab.measure(page, pieces);
        check('every sound the game asks for is there', got.every(r => r.loud > -48), got.filter(r => !(r.loud > -48)).map(r => `${r.label} ${r.loud}`).join(', ') || `${got.length} names`);
        check('...and none of them is too loud', got.every(r => r.peak <= -0.2 && r.loud < -10), got.filter(r => !(r.peak <= -0.2 && r.loud < -10)).map(r => `${r.label} ${r.loud}`).join(', '));
        await shut(page);
    };
    const music = async () => {   // the song: steps back, closes down, opens again, plays on
        const at = { quiet: 1.5, dip: 3, danger: 5.5, saved: 8, fever: 11, restart: 15 }, page = await lab.openStudio(browser, 'rocks', 19, { audio: { music: 0 }, song: 'carefree' });
        await lab.record(page, [{ at: at.dip, play: [], emit: [] }, { at: at.danger, emit: [['danger', 0.5]] }, { at: at.danger + 0.5, emit: [['danger', 1]] }, { at: at.saved, emit: [['saved', 1]] }, { at: at.fever, emit: [['fever', true]] }, { at: at.fever + 3, emit: [['fever', false]] }, { at: at.restart, emit: [['restart']] }]);
        const r = await page.evaluate(async () => {   // against the file itself, played on from the same place: what is left of its low part (below 350 Hz) and of its high part (above 2 kHz)
            const file = await new OfflineAudioContext(2, 1, take.sampleRate).decodeAudioData(await (await fetch('assets/music/carefree.mp3')).arrayBuffer());
            const parts = d => { const lows = [], highs = [], n = take.sampleRate / 5; let low = 0, x = 0, y = 0, z = 0; for (let i = 0, a = 0, b = 0; i < d.length; i++) { low += (d[i] - low) * 0.05; x += (d[i] - x) * 0.25; const u = d[i] - x; y += (u - y) * 0.25; const v = u - y; z += (v - z) * 0.25; a += low * low; b += (v - z) ** 2; if (i % n === n - 1) { lows.push(a); highs.push(b); a = b = 0; } } return [lows, highs]; };
            const [l, h] = parts(take.getChannelData(0)), [fl, fh] = parts(file.getChannelData(0).subarray(0, take.length));
            const level = (x, y, t, s) => { let p = 0, q = 0; for (let i = Math.round(t * 5); i < Math.round((t + s) * 5); i++) { p += x[i]; q += y[i]; } return 10 * Math.log10(p / q); };
            const of = (t, s = 1) => [+level(l, fl, t, s).toFixed(1), +level(h, fh, t, s).toFixed(1)];
            return { open: of(1.6), shut: of(6.8), again: of(9.2), fever: of(12), after: of(16.5), across: of(14.8, 0.8) };
        });
        check('the music closes down as the jar gets full', r.shut[1] < r.open[1] - 12 && r.shut[0] > r.open[0] - 9, `low and high part, dB: open ${r.open}, in danger ${r.shut}`);
        check('...and opens again when it is saved', Math.abs(r.again[1] - r.open[1]) < 1.5, `${r.again}`);
        check('Fever lifts the music', r.fever[1] > r.open[1] + 2 && r.fever[1] < r.open[1] + 7, `${r.fever}`);
        check('a new game does not stop it', Math.abs(r.across[1] - r.open[1]) < 2.5 && Math.abs(r.after[1] - r.open[1]) < 1.5, `across the restart ${r.across}, after ${r.after}`);
        await shut(page);
        const p2 = await lab.openStudio(browser, 'rocks', 8, { audio: { music: 0 }, song: 'carefree' });
        await p2.evaluate(() => { const g = GainNode.prototype; window.dips = []; const old = AudioParam.prototype.setTargetAtTime; AudioParam.prototype.setTargetAtTime = function (v, t, c) { dips.push(+v.toFixed(3)); return old.call(this, v, t, c); }; });
        await lab.record(p2, [{ at: 2, play: [['bigMerge', 10]] }]);
        const dips = await p2.evaluate(() => dips);
        check('the music steps back under a great merge, and comes up again', dips.some(v => v > 0.05 && v < 0.2) && dips.some(v => Math.abs(v - 0.35) < 0.01), dips.join(' '));
        await shut(p2);
    };
    const beat = async () => {   // the notes of a chain fall on the sixteenths of the song's beat (no song is heard here, but its clock runs)
        const cues = [], page = await lab.openStudio(browser, 'neon', 30, { audio: { music: 2 } });
        for (let i = 0; i < 18; i++) cues.push({ label: 'n', at: Math.round((1 + i * 1.537) * 44100 / 128) * 128 / 44100, len: 1.4, play: [['combo', i % 8]] });
        await lab.record(page, cues);
        const got = await lab.measure(page, cues), grid = 60 / 93 / 4, off = got.map(r => { const t = r.at + (r.start - 6.1) / 1000, x = ((t / grid) % 1 + 1) % 1; return { by: Math.round(Math.min(x, 1 - x) * grid * 1000), wait: r.start }; });
        check('in THE BEAT a chain plays in time with the song', off.every(o => o.by <= 36) && off.filter(o => o.by <= 4).length >= 12 && off.every(o => o.wait < 170), 'ms off the beat: ' + off.map(o => o.by).join(' ') + '; ms waited: ' + off.map(o => Math.round(o.wait)).join(' '));
        await shut(page);
    };
    const quick = async () => {   // for real, on a CPU four times as slow
        const page = await open(browser, 'rocks', { storage: { audio: { sfx: true, music: 0, voice: true } } }), cdp = await page.context().newCDPSession(page);
        await page.evaluate(async () => { Runner.stop(runner); Sound.unlock(); await Sound.ready(); });
        await cdp.send('Performance.enable');
        const nodes = async () => (await cdp.send('Performance.getMetrics')).metrics.find(m => m.name === 'AudioHandlers').value;
        // (the desk, and all that the voices hang on, is built with the first sounds: so a few of them first, and what is there when they are over is there for good)
        const settled = async () => { await page.waitForTimeout(3500); await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(300); return nodes(); };
        await page.evaluate(() => { for (let i = 0; i < 9; i++) { Sound.play('pop', 2 + i, i + 1); Sound.play('combo', i); } });
        const before = await settled();
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
        const ms = await page.evaluate(async () => { const all = []; for (let i = 0; i < 60; i++) { const t = performance.now(); Sound.play('pop', i % 9 === 8 ? 10 : 2 + i % 6, i % 24 + 1); if (i % 24) Sound.play('combo', i % 24 - 1); Sound.play('land', 5, 1); all.push(performance.now() - t); await new Promise(r => setTimeout(r, 60)); } return all.sort((a, b) => a - b); });
        const during = await nodes(); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        const after = await settled(), mid = ms[30], worst = ms[54];   // (one in ten may take longer: other programs run on this machine too)
        check('a storm of merges costs no frames, on a CPU four times as slow', mid < 3 && worst < 9, `script for a merge with all its sounds: ${mid.toFixed(2)} ms, ${worst.toFixed(2)} for nine in ten`);
        check('nothing piles up', after <= before + 12, `audio nodes: ${before} before, ${during} during, ${after} after`);
        await shut(page);
    };
    const settings = async () => {
        const page = await open(browser, 'rocks', { storage: { audio: { sfx: false, music: -1, voice: false } } });
        const r = await page.evaluate(async () => {
            Sound.unlock(); let ran = 0; Sound.play('praise', 1, () => ran++); Sound.play('maxMerge', () => ran++); Sound.play('no such sound', 1);
            const kept = () => JSON.parse(localStorage.getItem('gemJar.audio')), was = kept();
            Sound.setSfx(true); Sound.setVoice(true); Sound.nextMusic(); const on = kept(), title = Sound.songTitle(); Sound.play('praise', 1, () => ran++);
            await new Promise(r => setTimeout(r, 50));
            for (let i = 0; i < 4; i++) Sound.nextMusic();
            return { ran, was, on, title, off: kept().music, last: Sound.songTitle(), made: Object.keys(await Sound.ready()).length };
        });
        check('the words on screen come with the sound off too', r.ran >= 2, `${r.ran}`);
        check('Sound, Music and Voice are remembered', !r.was.sfx && r.on.sfx && r.on.voice && r.on.music === 0 && r.title === 'Carefree' && r.off === -1 && r.last === null, JSON.stringify(r));
        check('sounds switched on later are there', r.made > 20, `${r.made} takes`);
        await shut(page);
    };
    if (wanted('quick')) await quick();   // (alone: it is about time)
    const rest = Object.entries({ settings, music, beat, storm, names, sets }).filter(([n]) => wanted(n)).map(([, job]) => job);
    await each(rest, 3, job => job());
    if (!wanted('sets')) { check('no errors', !errs.length, errs.join(' | ')); await browser.close(); process.exit(check.done() ? 1 : 0); }

    const all = Object.entries(rows).flatMap(([set, list]) => list.map(r => ({ ...r, set }))), small = all.filter(r => SMALL.some(s => s.label === r.label)), great = all.filter(r => GREAT.some(s => s.label === r.label)), chains = all.filter(r => /note/.test(r.label));
    const bad = (list, ok) => list.filter(r => !ok(r)).map(r => `${r.set} ${r.label}: peak ${r.peak}, ${r.loud} LUFS, phone ${r.phone}, starts ${r.start}, ${r.note} ${r.cents}, sore ${r.sore}, rest ${r.rest}`).slice(0, 5).join(' | ');
    const range = (list, k) => `${Math.min(...list.map(r => r[k]))} to ${Math.max(...list.map(r => r[k]))}`;
    check('all sets sound', all.length === played.length * (SMALL.length + GREAT.length + TUNE.length), `${all.length}`);
    check('nothing is louder than the speaker takes', all.every(r => r.peak < -0.2), bad(all, r => r.peak < -0.2) || `peaks ${range(all, 'peak')} dB`);
    for (const [label, lo, hi] of [['drop', -36, -29], ['land 1', -36, -28], ['land 8', -28, -21], ['merge to 2', -23, -17], ['merge to 6', -21, -15], ['chain 3', -22, -16], ['chain 20', -20, -14], ['merge to 8', -18, -12], ['merge to 11', -16, -10.5]]) {
        const list = all.filter(r => r.label === label); check(`${label}: as loud in every set`, list.every(r => r.loud >= lo && r.loud <= hi), bad(list, r => r.loud >= lo && r.loud <= hi) || `${range(list, 'loud')} LUFS, on a phone ${range(list, 'phone')}`);
    }
    check('a great merge is louder than a small one', played.every(s => rows[s].find(r => r.label === 'merge to 11').loud > rows[s].find(r => r.label === 'merge to 2').loud + 3));
    check('all are there within 10 ms', small.every(r => r.start < 10), bad(small, r => r.start < 10) || `${range(small, 'start')} ms`);
    check('nothing heard all the time is shrill', small.every(r => r.sore < -15), bad(small, r => r.sore < -15) || `2.5 to 5 kHz: at most ${Math.max(...small.map(r => r.sore))} dB of the whole`);
    check('all end in silence', all.every(r => r.rest < -50), bad(all, r => r.rest < -50));
    const scale = [0, 2, 4, 5, 7, 9, 11];
// (many sets ring with two voices some cents apart, which beat against each other: that moves what is measured by up to 21 cents. A wrong note is 100 off)
    check('the notes of a chain are in tune, and in the key of the set', chains.every(r => Math.abs(r.cents) <= 25 && scale.includes(((Math.round(r.midi) - KEYS[r.set]) % 12 + 12) % 12)), bad(chains, r => Math.abs(r.cents) <= 25 && scale.includes(((Math.round(r.midi) - KEYS[r.set]) % 12 + 12) % 12)));
    check('no errors', !errs.length, errs.join(' | '));
    await browser.close();
    process.exit(check.done() ? 1 : 0);
})();
