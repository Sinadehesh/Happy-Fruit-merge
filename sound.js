// --- SOUND ---
// Everything you hear:
// - the songs (assets/music, by Kevin MacLeod, CC BY 4.0, credited in the settings and assets/music/CREDITS.txt) and
//   the narrator (assets/voice, see CREDITS.txt there);
// - a few recorded sounds (assets/sfx, CC0: Kenney + OpenGameArt pops, see assets/sfx/CREDITS.txt);
// - and all the rest, which the browser makes itself out of tones and noise (THE WORKSHOP): each gem set is made of a
//   material of its own (THE SETS), and every note is in the key and on the chord of the song that is playing at that
//   moment (HARMONY), so a chain of merges is a tune.
// Everything goes through one limiter (THE MIX). Sound, Music and Voice are switched in the settings and remembered.
// tools/tests/sound_lab.js records, measures and draws every sound.

const Sound = (() => {
    const KEY = `${GAME.id}.audio`;
    // music = index into SONGS, or -1 for off
    let prefs = { sfx: true, music: 0, voice: true };
    try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(KEY)) }; } catch (e) {}
    if (typeof prefs.music !== 'number') prefs.music = prefs.music === false ? -1 : 0;   // older saves stored true/false
    const savePrefs = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) {} };

    const mix = (a, b, k) => a + (b - a) * k;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const semitones = n => Math.pow(2, n / 12);
    const pitch = m => 440 * semitones(m - 69);   // of note m, in Hz (69 is the A of a tuning fork, 12 notes to an octave)
    const pick = (...names) => names[Math.floor(Math.random() * names.length)];
    const jitter = (r, amount = 0.04) => r * (1 + (Math.random() * 2 - 1) * amount);   // so repeats don't sound identical

    // ---------- recordings ----------

    const SAMPLES = ['pop_1', 'pop_2', 'pop_3', 'pop_4', 'pop_5', 'pop_6', 'bubble_1', 'bubble_2', 'bubble_3', 'bubble_big', 'tap',
        ...(GAME.mine ? ['crate_break_1', 'crate_break_2', 'crate_bits', 'crate_hit'] : [])]   // Gem Mine crates
        .map(n => [n, `assets/sfx/${n}.wav`]);
    const FIRST = SAMPLES.length;   // (these are parts of the sounds the workshop makes, so it waits for them)
    // The narrator (assets/voice): the combo words in ladder order, matching the words on screen,
    // plus the lines for the biggest item, a new best and game over.
    const PRAISE_VOICES = GAME.praise;   // config.js
    PRAISE_VOICES.forEach(n => SAMPLES.push([`praise_${n}`, `assets/voice/${n}.mp3`]));
    ['congratulations', 'new_highscore', 'game_over'].forEach(n => SAMPLES.push([`voice_${n}`, `assets/voice/${n}.mp3`]));

    // Downloaded and decoded (off stage, so it needs no tap) as soon as the first screen is there, or at the first tap
    // if that comes first: so the first sounds are ready.
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const RATE = 44100, buffers = {};
    let decoded = null;
    function download() {
        if (decoded) return decoded;
        const decoder = new Offline(1, 1, RATE);
        return decoded = SAMPLES.map(([name, url]) => fetch(url).then(r => r.ok ? r.arrayBuffer() : null)
            .then(data => data && new Promise(done => { const p = decoder.decodeAudioData(data, b => { buffers[name] = b; done(); }, done); if (p && p.catch) p.catch(done); }))
            .catch(() => null));
    }
    GAME.later(download);

    // ---------- THE MIX ----------
    // every sound -> sfxBus (the Sound switch) --+
    // the song -> its filters and volume (Music) +--> mixBus -> limiter -> speaker
    // The limiter leaves ordinary sounds as they are and holds back what would be too much at once, so that twenty
    // merges in a second never crackle: a compressor that looks 6 ms ahead, then a last step that bends over what is
    // still left rather than cutting it off. Nothing can come out louder than 0.97 of what the speaker takes.

    let ac = null, sfxBus = null, mixBus = null;
    let desk = null;   // where the building blocks of the workshop put a sound: { c: which audio context, out: into what }

    function plugIn() {
        mixBus = ac.createGain(); sfxBus = ac.createGain();
        const limit = ac.createDynamicsCompressor(), trim = ac.createGain(), bend = ac.createWaveShaper();
        limit.threshold.value = -7; limit.knee.value = 4; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.1;
        mixBus.gain.value = 0.74;          // (the compressor makes everything 3.3 dB louder by itself: 2.6 of them are taken off before it,
        trim.gain.value = 0.92 / 2;        // 0.7 after it. Halved, because the curve below runs from -2 to 2)
        const curve = new Float32Array(4097);
        for (let i = 0; i < curve.length; i++) { const x = i / 1024 - 2, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.17 * Math.tanh((a - 0.8) / 0.17)); }
        bend.curve = curve;
        sfxBus.gain.value = prefs.sfx ? 1 : 0;
        sfxBus.connect(mixBus); mixBus.connect(limit); limit.connect(trim); trim.connect(bend); bend.connect(ac.destination);
        desk = { c: ac, out: sfxBus };
    }

    // Start audio on the first tap (browsers block sound until then)
    function unlock() {
        if (!ac) {
            try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
            plugIn();
            openWorkshop();
        }
        if (ac.state !== 'running') ac.resume();
        Music.play();
    }
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) { if (ac) ac.suspend(); Music.pause(); }
        else { if (ac) ac.resume(); Music.play(); }
    });

    // At most VOICES sounds at the same time. When one more comes, the one that matters least by now (the quietest, so
    // mostly the oldest) fades out in a blink to make room.
    const VOICES = 40;
    let voices = [];
    function voice(src, g, at, end, gain) {
        const t = ac.currentTime;
        if (voices.length >= VOICES) voices = voices.filter(v => v.end > t);
        if (voices.length >= VOICES) {
            let least = 0, how = Infinity;
            for (let i = 0; i < voices.length; i++) { const v = voices[i], left = v.at >= t ? v.gain * 2 : v.gain * Math.pow((v.end - t) / (v.end - v.at), 3); if (left < how) { how = left; least = i; } }
            hush(voices.splice(least, 1)[0]);
        }
        const v = { src, g, at, end, gain };
        voices.push(v);
        return v;
    }
    function hush(v, seconds = 0.03) {
        const t = ac.currentTime;
        try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, seconds / 5); v.src.stop(t + seconds); } catch (e) {}
    }

    // plays a recording (its own, or one the workshop made); rate < 1 is lower and slower, > 1 higher and quicker
    function put(b, { gain = 1, rate = 1, when = 0, out = sfxBus } = {}) {
        if (!ac || !b || gain < 0.002) return null;
        const src = ac.createBufferSource(), g = ac.createGain(), at = ac.currentTime + Math.max(0, when);
        src.buffer = b; src.playbackRate.value = rate; g.gain.value = gain;
        src.connect(g); g.connect(out);
        src.start(at);
        return voice(src, g, at, at + b.duration / rate, gain);
    }
    const sample = (name, opt) => put(buffers[name], opt);

    // ---------- THE WORKSHOP ----------
    // The building blocks: each puts one simple part of a sound on the desk. f is a pitch in Hz, gain how loud (1 is
    // full), decay how many seconds until it has died away to a hundredth, at how many seconds from now it begins.

    // what they have in common: a source that comes up in `attack` seconds, without a click, and dies away
    function part(src, gain, decay, { at = 0, attack = 0.0015, out } = {}) {
        const { c } = desk, t = c.currentTime + at, g = c.createGain(), end = t + attack + decay * 1.6;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(gain, t + attack);
        g.gain.setTargetAtTime(0, t + attack, decay / 4.6);
        src.connect(g); g.connect(out || desk.out);
        src.stop(end);
        if (c === ac) voice(src, g, t, end, gain);
    }
    // ring: a pure tone. bend: it starts so many semitones off and slides home in `slide` seconds; detune: cents off
    // for good; sway: [times a second, cents], its pitch goes up and down a little
    function ring(f, gain, decay, opt = {}) {
        const { c } = desk, t = c.currentTime + (opt.at || 0), o = c.createOscillator();
        o.type = opt.type || 'sine';
        o.frequency.value = f;
        const off = opt.detune || 0;
        if (opt.bend) { o.detune.setValueAtTime(off + opt.bend * 100, t); o.detune.setTargetAtTime(off, t, (opt.slide || 0.05) / 3); }
        else if (off) o.detune.value = off;
        if (opt.sway) {
            const l = c.createOscillator(), d = c.createGain();
            l.frequency.value = opt.sway[0]; d.gain.value = opt.sway[1];
            l.connect(d); d.connect(o.detune); l.start(t); l.stop(t + decay * 1.7 + 0.1);
        }
        o.start(t);
        part(o, gain, decay, opt);
        return o;
    }
    // chirp: a tone that slides from one pitch to another while it sounds: a bubble, a squeak, a pop
    function chirp(from, to, gain, seconds, opt = {}) {
        const { c } = desk, t = c.currentTime + (opt.at || 0), o = c.createOscillator();
        o.type = opt.type || 'sine';
        o.frequency.setValueAtTime(from, t);
        o.frequency.exponentialRampToValueAtTime(to, t + seconds);
        o.start(t);
        part(o, gain, seconds * 1.15, { attack: 0.004, ...opt });
    }
    // thud: a deep body, a tone that falls as it dies away. A phone's small speaker can't play that, so there is a short
    // knock in it too (tok: how loud), at a pitch it can play
    function thud(f, gain, decay, { to = 0.45, open = 4, tok = 0.42, ...opt } = {}) {
        const { c } = desk, t = c.currentTime + (opt.at || 0), o = c.createOscillator(), low = c.createBiquadFilter();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, t);
        o.frequency.exponentialRampToValueAtTime(Math.max(28, f * to), t + decay);
        low.type = 'lowpass'; low.frequency.value = f * open; low.Q.value = 0.7;
        low.connect(opt.out || desk.out);
        o.start(t);
        part(o, gain, decay, { attack: 0.003, ...opt, out: low });
        const k = clamp(f * 6, 470, 900);
        if (tok) { ring(k, gain * tok, Math.min(0.13, decay * 0.6), { ...opt, bend: 3, slide: 0.03 }); ring(k * 1.51, gain * tok * 0.3, Math.min(0.07, decay * 0.4), opt); }
    }
    // hiss: noise through a filter (type) at f, which slides to `to`: grit, a splash, breath, sparks
    let noise = null;
    function hiss(f, gain, decay, { to = f, type = 'lowpass', q = 0.8, ...opt } = {}) {
        const { c } = desk, t = c.currentTime + (opt.at || 0), src = c.createBufferSource(), band = c.createBiquadFilter();
        if (!noise) {
            noise = c.createBuffer(1, RATE, RATE);
            const d = noise.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        src.buffer = noise; src.loop = true;
        band.type = type; band.Q.value = q;
        band.frequency.setValueAtTime(f, t);
        if (to !== f) band.frequency.exponentialRampToValueAtTime(to, t + (opt.attack || 0) + decay);
        band.connect(opt.out || desk.out);
        src.start(t, Math.random() * 0.9);
        part(src, gain, decay, { ...opt, out: band });
    }
    // crumbs: n tiny grains of noise round f, scattered from one moment to another: grit, splinters, embers
    function crumbs(n, f, gain, from, to) {
        for (let i = 0; i < n; i++) hiss(jitter(f, 0.35), jitter(gain, 0.5) * (1 - 0.5 * i / n), 0.012 + Math.random() * 0.012, { type: 'bandpass', q: 2.5, at: from + (to - from) * (i + Math.random()) / n });
    }
    // tape: a recorded sound as a part of another
    function tape(name, gain, rate, at = 0) {
        const { c, out } = desk;
        if (!buffers[name]) return;
        const src = c.createBufferSource(), g = c.createGain();
        src.buffer = buffers[name]; src.playbackRate.value = rate; g.gain.value = gain;
        src.connect(g); g.connect(out);
        src.start(c.currentTime + at);
    }

    // The room a sound is in: what is put on the desk while `build` runs also sounds back from its walls, for `seconds`,
    // darker than `dark` Hz, `wet` loud. The echo is made of noise that dies away, different for the two ears.
    const rooms = {};
    function inRoom([seconds, dark, wet], build) {
        const { c, out } = desk, send = c.createGain(), high = c.createBiquadFilter(), low = c.createBiquadFilter(), walls = c.createConvolver(), g = c.createGain();
        const key = `${seconds}`;
        if (!rooms[key]) {
            const n = Math.round(seconds * RATE), b = rooms[key] = c.createBuffer(2, n, RATE);
            for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let was = 0;
                for (let i = 0; i < n; i++) { const k = i / n, v = Math.random() * 2 - 1; was += (v - was) * (0.9 - 0.75 * k); d[i] = i < 330 ? 0 : was * Math.pow(1 - k, 2) * Math.exp(-3.5 * k); } }
        }
        walls.buffer = rooms[key];
        high.type = 'highpass'; high.frequency.value = 220; low.type = 'lowpass'; low.frequency.value = dark; g.gain.value = wet;
        send.connect(out); send.connect(high); high.connect(low); low.connect(walls); walls.connect(g); g.connect(out);
        const was = desk; desk = { c, out: send };
        build();
        desk = was;
    }

    // A sound of many parts is played once, off stage, on the browser's own sound thread, and kept as a recording (a
    // take): from then on it costs two nodes to play, however rich it is. The workshop makes the takes of the set in
    // play when the page has loaded, one after the other in the moments in between, those that are heard first first.
    const takes = {};
    let opened = null, hurry = false;
    // Every take is brought to the same loudness, whatever it is made of, so that all sets are equally loud: measured over
    // its first 0.4 seconds, the time an ear takes to judge it. The deepest tones count less: the ear hears them less, and
    // a phone's small speaker hardly plays them.
    function levelOf(b) {
        const n = Math.min(b.length, RATE * 0.4), a = 1 - Math.exp(-2 * Math.PI * 200 / RATE); let sum = 0;
        for (let ch = 0; ch < b.numberOfChannels; ch++) { const d = b.getChannelData(ch); let low = 0; for (let i = 0; i < n; i++) { low += (d[i] - low) * a; sum += (d[i] - low) ** 2; } }
        return 0.1 / Math.sqrt(sum / b.numberOfChannels / (RATE * 0.4) + 1e-9);
    }
    // plays a take, `loud` LUFS loud
    const dB = k => 20 * Math.log10(k), amp = loud => Math.pow(10, (loud + 17.7) / 20);
    const take = (name, { loud = -20, ...opt } = {}) => takes[name] ? put(takes[name].b, { gain: takes[name].level * amp(loud), ...opt }) : null;
    function make({ name, seconds, wide, build }) {
        return new Promise(done => {
            const c = new Offline(wide ? 2 : 1, Math.ceil(seconds * RATE), RATE), out = c.createGain(), was = desk;
            out.connect(c.destination);
            desk = { c, out };
            try { build(); } catch (e) { console.warn('sound:', name, e); }
            desk = was;
            c.oncomplete = e => {
                const b = e.renderedBuffer, fade = Math.min(b.length, Math.round(0.03 * RATE));   // (it ends in silence, so without a click)
                for (let ch = 0; ch < b.numberOfChannels; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < fade; i++) d[b.length - 1 - i] *= i / fade; }
                takes[name] = { b, level: levelOf(b) };
                done();
            };
            const p = c.startRendering();
            if (p && p.catch) p.catch(done);
        });
    }
    const moment = () => new Promise(r => hurry ? setTimeout(r, 0) : window.requestIdleCallback ? requestIdleCallback(r, { timeout: 80 }) : setTimeout(r, 30));
    function openWorkshop() {
        if (ac) hurry = true;
        if (opened || !prefs.sfx) return opened;
        return opened = (async () => {
            await Promise.all(download().slice(0, FIRST));
            for (const job of plan()) { await moment(); await make(job); }
            for (const room in rooms) delete rooms[room];   // (their echoes are in the takes now)
        })();
    }
    window.addEventListener('load', () => setTimeout(openWorkshop, 150));

    // ---------- THE SETS ----------
    // What each gem set is made of. Every set has an instrument (`tone`: merges, chains and all other notes are played
    // on it) and three noises: `body`, the two gems of a merge becoming one, `land`, a gem coming down or knocking on
    // another, and `drop`, letting go. k is the size of the gem, 0 (small) to 1 (the biggest).
    // An instrument: parts, [how many times the note's pitch, how loud, seconds until it is gone] each; pair, cents
    // between the two of each part (they beat: it shimmers); bend, [semitones off at the start, seconds to come home];
    // sway, [times a second, cents]; tick, the strike, [pitch of the noise, how loud, seconds]; saw and fm, see tone();
    // echo, [seconds later, how loud]; room, [seconds, darker than Hz, how loud]. key: the keynote while no song plays (0 is C ... 11 is B).
    const SETS = {
        // stone: pebbles that knock together, and a marimba with stone plates in a small cave
        rocks: {
            key: 0, tone: { parts: [[1, 1, 0.75], [2, 0.12, 0.35], [2.76, 0.2, 0.1], [5.4, 0.06, 0.05]], tick: [1500, 0.5, 0.014], room: [0.7, 2600, 0.3] },
            body(k) { thud(mix(230, 100, k), mix(0.55, 1, k), mix(0.12, 0.36, k)); ring(mix(740, 330, k), 0.36, mix(0.05, 0.11, k)); ring(mix(1260, 545, k), 0.2, mix(0.03, 0.06, k));
                hiss(mix(2600, 1200, k), mix(0.2, 0.34, k), mix(0.03, 0.09, k)); tape(pick('pop_1', 'pop_3', 'pop_5'), 0.22, mix(1.05, 0.7, k)); crumbs(Math.round(1 + 4 * k), 1300, 0.12, 0.05, mix(0.1, 0.26, k)); },
            land(k) { thud(mix(200, 86, k), mix(0.5, 1, k), mix(0.08, 0.24, k)); ring(mix(640, 310, k), mix(0.24, 0.34, k), mix(0.035, 0.07, k)); hiss(mix(2200, 1000, k), mix(0.14, 0.3, k), mix(0.025, 0.07, k)); },
            drop(k) { ring(mix(880, 600, k), 0.4, 0.06); hiss(2000, 0.14, 0.02); }
        },
        // ice and glass: a crack of ice, splinters, and a bell of glass in a big bright cave
        crystal: {
            key: 4, tone: { parts: [[1, 1, 1.3], [2.32, 0.16, 0.6], [4.25, 0.05, 0.25]], pair: 5, tick: [3000, 0.16, 0.008], room: [1.7, 4200, 0.45] },
            body(k) { thud(mix(260, 120, k), mix(0.4, 0.85, k), mix(0.08, 0.26, k)); [1, 1.52, 2.1].forEach((r, i) => ring(mix(1180, 640, k) * r, [0.26, 0.14, 0.07][i], mix(0.1, 0.24, k), { at: i * 0.007 }));
                hiss(mix(4200, 2400, k), mix(0.1, 0.2, k), mix(0.02, 0.06, k)); tape(pick('pop_2', 'pop_4'), 0.2, mix(1.2, 0.8, k)); crumbs(Math.round(2 + 4 * k), 2100, 0.07, 0.03, mix(0.12, 0.3, k)); },
            land(k) { thud(mix(210, 92, k), mix(0.4, 0.95, k), mix(0.06, 0.2, k)); ring(mix(1240, 700, k), mix(0.16, 0.2, k), mix(0.07, 0.14, k)); ring(mix(1890, 1060, k), 0.07, 0.06); hiss(mix(3000, 1500, k), mix(0.08, 0.18, k), 0.025); },
            drop(k) { ring(mix(1180, 820, k), 0.32, 0.1); ring(mix(1770, 1240, k), 0.1, 0.05); },
            // (its rule, game.js WAVE: every merge goes off with a blast: ice that cracks, and splinters that fall and ring)
            blast(k) { thud(mix(180, 84, k), mix(0.6, 1, k), mix(0.2, 0.5, k)); hiss(mix(2800, 1500, k), mix(0.24, 0.4, k), mix(0.1, 0.24, k)); crumbs(Math.round(4 + 4 * k), 1900, 0.16, 0.01, mix(0.16, 0.4, k));
                for (let i = 0; i < 7 + 4 * k; i++) ring(mix(1900, 1000, k) * (0.75 + Math.random() * 0.9), 0.075, 0.06 + Math.random() * 0.12, { at: 0.03 + Math.random() * mix(0.18, 0.45, k) }); }
        },
        // water: bubbles that come up through each other, and a marimba under water
        ocean: {
            key: 5, tone: { parts: [[1, 1, 0.8], [3.93, 0.13, 0.1], [2, 0.08, 0.4]], bend: [-1.1, 0.05], sway: [4.6, 7], tick: [900, 0.34, 0.018], room: [1.1, 1700, 0.42] },
            body(k) { chirp(mix(300, 130, k), mix(720, 330, k), 0.62, mix(0.07, 0.16, k)); chirp(mix(430, 200, k), mix(980, 460, k), 0.32, mix(0.05, 0.11, k), { at: mix(0.05, 0.1, k) });
                hiss(mix(1700, 850, k), mix(0.22, 0.42, k), mix(0.1, 0.3, k), { type: 'bandpass', to: mix(650, 280, k), attack: 0.008 }); thud(mix(180, 84, k), mix(0.35, 0.9, k), mix(0.09, 0.32, k)); tape(pick('bubble_1', 'bubble_2', 'bubble_3'), 0.3, mix(1.1, 0.7, k)); },
            land(k) { thud(mix(190, 84, k), mix(0.45, 0.95, k), mix(0.08, 0.24, k), { open: 3 }); hiss(mix(1100, 600, k), mix(0.14, 0.26, k), mix(0.04, 0.1, k)); chirp(mix(420, 200, k), mix(620, 300, k), 0.12, 0.05, { at: 0.02 }); },
            drop(k) { chirp(mix(480, 330, k), mix(860, 560, k), 0.4, 0.05); },
            // (its rule, game.js WATER: a gem goes into the water)
            splash(k) { hiss(mix(2300, 1050, k), mix(0.5, 0.8, k), mix(0.16, 0.42, k), { type: 'bandpass', to: mix(800, 360, k), attack: 0.01 }); chirp(mix(390, 160, k), mix(720, 310, k), mix(0.3, 0.5, k), mix(0.08, 0.17, k), { at: 0.03 });
                chirp(mix(520, 230, k), mix(980, 430, k), mix(0.12, 0.3, k), mix(0.05, 0.1, k), { at: mix(0.1, 0.17, k) + Math.random() * 0.05 }); }
        },
        // gold: coins, velvet, and a harp in a hall
        royal: {
            key: 2, tone: { parts: [[1, 1, 1.15], [2, 0.42, 0.8], [3, 0.19, 0.5], [4, 0.09, 0.34], [5, 0.045, 0.22], [6, 0.02, 0.15]], pair: 3, tick: [1100, 0.3, 0.01], room: [1.4, 3800, 0.34] },
            body(k) { thud(mix(220, 100, k), mix(0.5, 0.95, k), mix(0.1, 0.32, k), { open: 3 }); [1, 1.47, 1.93, 2.6].forEach((r, i) => ring(mix(1080, 620, k) * r, [0.16, 0.12, 0.09, 0.03][i], mix(0.12, 0.3, k), { at: i * 0.004, detune: jitter(1, 1) * 8 }));
                hiss(mix(2400, 1400, k), mix(0.12, 0.2, k), 0.03); tape(pick('pop_1', 'pop_4', 'pop_6'), 0.2, mix(1.1, 0.75, k)); if (k > 0.4) [1, 1.5].forEach((r, i) => ring(1500 * r, 0.05, 0.12, { at: 0.07 + i * 0.05 })); },
            land(k) { thud(mix(200, 88, k), mix(0.45, 0.95, k), mix(0.07, 0.22, k), { open: 3 }); [1, 1.52].forEach((r, i) => ring(mix(1020, 560, k) * r, [0.16, 0.09][i], mix(0.06, 0.13, k))); hiss(mix(1800, 900, k), mix(0.1, 0.2, k), 0.03); },
            drop(k) { ring(mix(1180, 800, k), 0.3, 0.09); ring(mix(1760, 1190, k), 0.12, 0.06); hiss(1500, 0.08, 0.015); }
        },
        // space: soft bumps that float up, breath, and airy bells that hang in the dark
        cosmic: {
            key: 8, tone: { parts: [[1, 1, 1.7], [2, 0.26, 1.1], [3.01, 0.07, 0.7], [4.2, 0.03, 0.4]], pair: 11, attack: 0.004, bend: [-0.35, 0.12], tick: [1300, 0.14, 0.03], room: [2.2, 3000, 0.6] },
            body(k) { chirp(mix(150, 70, k), mix(230, 118, k), mix(0.7, 1, k), mix(0.15, 0.4, k), { type: 'triangle' }); hiss(mix(700, 380, k), mix(0.3, 0.5, k), mix(0.16, 0.42, k), { type: 'bandpass', to: mix(1700, 1000, k), attack: 0.012, q: 0.9 }); ring(mix(600, 300, k), 0.28, mix(0.08, 0.16, k), { bend: -3, slide: 0.06 }); tape(pick('bubble_1', 'pop_2'), 0.16, mix(1, 0.7, k)); },
            land(k) { thud(mix(200, 92, k), mix(0.45, 0.9, k), mix(0.09, 0.26, k), { to: 0.62, open: 3 }); hiss(mix(1300, 700, k), mix(0.12, 0.24, k), mix(0.05, 0.12, k), { type: 'bandpass' }); ring(mix(560, 290, k), 0.14, 0.08, { bend: 2, slide: 0.06 }); },
            drop(k) { ring(mix(700, 480, k), 0.32, 0.12, { bend: -4, slide: 0.08 }); hiss(1400, 0.1, 0.05, { type: 'bandpass', attack: 0.004 }); }
        },
        // fire: big soft drums, embers, and a steel drum by the fire
        volcano: {
            key: 9, tone: { parts: [[1, 1, 1.05], [2, 0.42, 0.7], [3, 0.12, 0.35], [0.5, 0.3, 0.5]], pair: 4, tick: [700, 0.6, 0.03], room: [1.1, 1700, 0.38] },
            body(k) { thud(mix(180, 84, k), 1, mix(0.2, 0.55, k), { to: 0.5 }); hiss(mix(900, 520, k), mix(0.36, 0.55, k), mix(0.05, 0.12, k)); ring(mix(360, 170, k), 0.3, mix(0.09, 0.2, k), { bend: 5, slide: 0.05 }); crumbs(Math.round(3 + 5 * k), 1900, 0.13, 0.04, mix(0.2, 0.5, k)); tape(pick('pop_2', 'pop_4'), 0.16, mix(0.9, 0.6, k)); },
            land(k) { thud(mix(170, 78, k), mix(0.6, 1, k), mix(0.12, 0.34, k), { to: 0.5 }); hiss(mix(800, 480, k), mix(0.22, 0.4, k), mix(0.04, 0.09, k)); ring(mix(400, 220, k), 0.16, 0.05); crumbs(1, 1700, 0.08, 0.03, 0.1); },
            drop(k) { ring(mix(520, 380, k), 0.4, 0.09, { bend: 4, slide: 0.04 }); hiss(1000, 0.16, 0.03); }
        },
        // an old game machine: square waves and steps, dry
        pixel: {
            key: 0, tone: { chip: true, seconds: 0.7 },
            body(k) { [1, 0.75, 0.5, 0.375].forEach((r, i) => ring(mix(460, 210, k) * r, [0.5, 0.46, 0.4, 0.32][i], mix(0.05, 0.1, k), { type: 'square', at: i * mix(0.022, 0.045, k), out: softly(2600) })); hiss(mix(2600, 1300, k), mix(0.2, 0.34, k), mix(0.05, 0.14, k), { q: 0.3 }); thud(mix(170, 86, k), 0.5, mix(0.1, 0.26, k)); },
            land(k) { [1, 0.6].forEach((r, i) => ring(mix(230, 110, k) * r, mix(0.4, 0.6, k), mix(0.04, 0.09, k), { type: 'square', at: i * 0.025, out: softly(1500) })); hiss(mix(1800, 900, k), mix(0.12, 0.28, k), mix(0.03, 0.08, k)); },
            drop(k) { ring(mix(660, 440, k), 0.24, 0.05, { type: 'square', out: softly(1300) }); ring(mix(880, 587, k), 0.2, 0.05, { type: 'square', at: 0.03, out: softly(1300) }); }
        },
        // rubber: boings, and notes that wobble like jelly
        odd: {
            key: 7, tone: { parts: [[1, 1, 0.6], [2, 0.22, 0.25], [3, 0.09, 0.12]], jelly: [1.5, 12, 0.09], tick: [600, 0.5, 0.02], room: [0.5, 2400, 0.2] },
            body(k) { chirp(mix(240, 110, k), mix(430, 200, k), 0.75, mix(0.08, 0.17, k), { type: 'triangle' }); chirp(mix(430, 200, k), mix(250, 120, k), 0.5, mix(0.09, 0.2, k), { type: 'triangle', at: mix(0.07, 0.15, k) }); hiss(mix(700, 420, k), 0.3, mix(0.04, 0.09, k)); thud(mix(190, 90, k), mix(0.4, 0.8, k), mix(0.08, 0.25, k)); tape(pick('pop_1', 'pop_2', 'pop_6'), 0.4, mix(1.05, 0.65, k)); },
            land(k) { boinged(mix(330, 150, k), mix(0.5, 0.75, k), mix(0.16, 0.34, k)); thud(mix(180, 84, k), mix(0.35, 0.8, k), mix(0.07, 0.2, k)); },
            drop(k) { chirp(mix(620, 420, k), mix(420, 280, k), 0.4, 0.06, { type: 'triangle' }); }
        },
        // circuits: relays, small zaps, and a clean digital pluck with an echo
        cyber: {
            key: 9, tone: { parts: [[1, 0.9, 0.55]], fm: [2, 1.5, 0.12], tick: [2200, 0.16, 0.006], echo: [0.105, 0.3], room: [0.5, 3200, 0.2] },
            body(k) { chirp(mix(1000, 560, k), mix(170, 70, k), 0.34, mix(0.08, 0.17, k), { type: 'sawtooth', out: softly(1900) }); thud(mix(190, 92, k), mix(0.55, 1, k), mix(0.1, 0.3, k)); hiss(2600, 0.2, 0.008); ring(mix(880, 440, k), 0.16, 0.05, { at: 0.045 }); ring(mix(1320, 660, k), 0.1, 0.05, { at: 0.085 }); },
            land(k) { thud(mix(200, 88, k), mix(0.5, 1, k), mix(0.07, 0.2, k)); hiss(mix(2200, 1300, k), mix(0.16, 0.26, k), 0.012); ring(mix(720, 380, k), 0.18, 0.035); },
            drop(k) { ring(mix(990, 700, k), 0.3, 0.04); hiss(2400, 0.1, 0.006); ring(mix(1480, 1050, k), 0.12, 0.03, { at: 0.03 }); }
        },
        // a synthesizer at night: a round kick, a clap, and a warm pluck
        neon: {
            key: 5, tone: { saw: [9, 7, 1.3, 0.2, 2], decay: 0.55, tick: [1800, 0.1, 0.008], room: [0.9, 3000, 0.28] },
            body(k) { thud(mix(200, 130, k), 1, mix(0.14, 0.34, k), { to: 0.32, open: 5 }); [0, 0.011, 0.023].forEach((at, i) => hiss(1200, [0.2, 0.2, 0.3][i], i === 2 ? mix(0.07, 0.16, k) : 0.01, { type: 'bandpass', q: 1.1, at })); ring(mix(330, 165, k), 0.2, mix(0.06, 0.14, k), { type: 'triangle' }); },
            land(k) { thud(mix(190, 104, k), mix(0.6, 1, k), mix(0.09, 0.24, k), { to: 0.35, open: 5 }); hiss(mix(1700, 900, k), mix(0.14, 0.24, k), 0.02, { type: 'bandpass' }); ring(mix(440, 220, k), 0.12, 0.04, { type: 'triangle' }); },
            drop(k) { ring(mix(740, 520, k), 0.3, 0.05, { type: 'triangle', bend: 5, slide: 0.03 }); hiss(1500, 0.09, 0.012); }
        },
        // soft toys: plush, a small squeak, and a toy flute with a music box in it
        pets: {
            key: 7, tone: { parts: [[1, 1, 0.75], [2, 0.14, 0.4], [3, 0.05, 0.2], [5.1, 0.035, 0.09]], bend: [-1.6, 0.045], sway: [5.4, 8], tick: [800, 0.36, 0.022], room: [0.5, 2600, 0.24] },
            body(k) { hiss(mix(850, 450, k), mix(0.4, 0.6, k), mix(0.07, 0.15, k)); chirp(mix(520, 290, k), mix(880, 480, k), 0.34, mix(0.05, 0.08, k)); chirp(mix(880, 480, k), mix(660, 370, k), 0.26, mix(0.06, 0.1, k), { at: mix(0.045, 0.075, k) }); thud(mix(200, 96, k), mix(0.45, 0.9, k), mix(0.1, 0.28, k), { open: 3 }); tape(pick('pop_1', 'pop_3', 'pop_5'), 0.34, mix(1.05, 0.7, k)); },
            land(k) { thud(mix(180, 84, k), mix(0.45, 0.9, k), mix(0.08, 0.22, k), { open: 3 }); hiss(mix(700, 420, k), mix(0.3, 0.5, k), mix(0.05, 0.1, k)); chirp(mix(560, 330, k), mix(460, 270, k), 0.14, 0.04); },
            drop(k) { chirp(mix(560, 400, k), mix(780, 540, k), 0.4, 0.05); hiss(700, 0.14, 0.03); }
        },
        // glass marbles on their rounds: notes that swing round you as they fade
        atoms: {
            key: 2, tone: { parts: [[1, 1, 1.25], [2.76, 0.1, 0.4], [5.4, 0.03, 0.15], [2, 0.12, 0.8]], pair: 9, sway: [3.1, 4], tick: [1600, 0.26, 0.01], room: [1.5, 3400, 0.42] },
            body(k) { ring(mix(620, 330, k), 0.4, mix(0.14, 0.3, k), { sway: [13, 90] }); ring(mix(930, 495, k), 0.2, mix(0.12, 0.24, k), { sway: [13, -90], at: 0.02 }); thud(mix(220, 100, k), mix(0.5, 0.95, k), mix(0.1, 0.32, k)); hiss(mix(700, 420, k), mix(0.16, 0.28, k), mix(0.14, 0.3, k), { type: 'bandpass', to: mix(1700, 1100, k), attack: 0.006 }); tape(pick('pop_2', 'bubble_2'), 0.24, mix(1.05, 0.7, k)); },
            land(k) { thud(mix(200, 92, k), mix(0.45, 0.9, k), mix(0.08, 0.22, k)); ring(mix(900, 500, k), 0.2, mix(0.07, 0.12, k)); ring(mix(1500, 830, k), 0.08, 0.05); hiss(1600, 0.1, 0.02); },
            drop(k) { ring(mix(880, 620, k), 0.34, 0.09, { bend: -2, slide: 0.05 }); }
        },
        // the fruit game: juicy pops and bubbles, and a thumb piano
        fruit: {
            key: 0, tone: { parts: [[1, 1, 0.7], [2, 0.1, 0.35], [3, 0.05, 0.2], [5.6, 0.05, 0.06]], tick: [1000, 0.4, 0.014], room: [0.5, 2600, 0.2] },
            body(k) { tape(pick('pop_1', 'pop_2', 'pop_3', 'pop_4', 'pop_5', 'pop_6'), 0.72, mix(1.2, 0.72, k)); tape(pick('bubble_1', 'bubble_2', 'bubble_3'), 0.45, mix(1.25, 0.75, k), 0.015); thud(mix(210, 96, k), mix(0.3, 0.85, k), mix(0.08, 0.3, k)); },
            land(k) { thud(mix(200, 88, k), mix(0.45, 0.95, k), mix(0.08, 0.22, k)); hiss(mix(1700, 800, k), mix(0.12, 0.26, k), mix(0.03, 0.08, k)); ring(mix(520, 270, k), 0.16, 0.05); },
            drop(k) { ring(mix(800, 560, k), 0.36, 0.06); hiss(1700, 0.1, 0.015); }
        }
    };
    // (sound.js loads before game.js, so the set is looked up when it is needed)
    let mySet = null;
    const SET = () => mySet || (mySet = SETS[(() => { try { return SKIN ? SKIN.id : MODE; } catch (e) { return ''; } })()] || SETS.fruit);

    // a gentle low-pass on the way to the desk, for waves with many overtones
    function softly(f) { const l = desk.c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = f; l.Q.value = 0.5; l.connect(desk.out); return l; }
    // a rubber boing: a note that dips, comes back up over the mark, and settles
    function boinged(f, gain, seconds) {
        const { c } = desk, t = c.currentTime, o = c.createOscillator();
        o.type = 'triangle'; o.frequency.value = f;
        [[0, 500], [0.22, -500], [0.5, 260], [0.75, -120], [1, 0]].forEach(([k, cents], i) => i ? o.detune.linearRampToValueAtTime(cents, t + k * seconds) : o.detune.setValueAtTime(cents, t));
        o.start(t);
        part(o, gain, seconds, { attack: 0.004 });
    }

    // One note (m) on a set's instrument
    const tamed = f => 1 / (1 + Math.pow(f / 2600, 4));   // what lies above 2.6 kHz is turned down: there an ear gets tired soonest
    function tone(T, m) {
        const f = pitch(m), slow = clamp(Math.pow(440 / f, 0.45), 0.55, 1.6);   // (low notes ring longer, as on any instrument)
        const build = () => {
            const play = (at, loud) => {
                const small = clamp((540 - f) / 420, 0, 0.75);   // (a phone hardly plays what is below 400 Hz: the lower the note, the more of its overtones)
                for (const [ratio, gain, decay] of [...(T.parts || []), ...(small && !T.fm ? [[2, small * 0.7, 0.5], [3, small * 0.6, 0.4], [4, small * 0.35, 0.3]] : [])]) {
                    if (f * ratio > 9000) continue;
                    const two = T.pair && ratio < 3.5 ? [-T.pair / 2, T.pair / 2] : [0];
                    two.forEach(detune => {
                        const opt = { at, attack: T.attack || 0.0015, detune, sway: T.sway };
                        if (T.bend) { opt.bend = T.bend[0]; opt.slide = T.bend[1]; }
                        const o = ring(f * ratio, loud * gain * tamed(f * ratio) / two.length, decay * slow, opt);
                        if (T.jelly) {   // [semitones, wobbles a second, seconds until it is still]
                            const [deep, fast, still] = T.jelly, n = 40, curve = new Float32Array(n);
                            for (let i = 0; i < n; i++) { const s = i / n * still * 5; curve[i] = 100 * deep * Math.exp(-s / still) * Math.cos(2 * Math.PI * fast * s); }
                            o.detune.setValueCurveAtTime(curve, desk.c.currentTime + at, still * 5);
                        }
                    });
                }
                if (T.fm) {   // the pitch is shaken by another tone `ratio` times as high: bright at the start, clean after `s` seconds
                    const [ratio, index, s] = T.fm, { c } = desk, t = c.currentTime + at, o = c.createOscillator(), d = c.createGain(), carrier = c.createOscillator();
                    carrier.frequency.value = f; o.frequency.value = f * ratio;
                    d.gain.setValueAtTime(f * ratio * index * tamed(f * 2.6), t); d.gain.setTargetAtTime(0, t, s / 2);
                    o.connect(d); d.connect(carrier.frequency); o.start(t); carrier.start(t); o.stop(t + 1.6);
                    part(carrier, loud * 0.6, T.parts[0][2] * slow, { at });
                }
                if (T.saw) {   // [cents between the two saws, how far open the filter starts and how far it closes (times the pitch), in how many seconds, its edge]
                    const [cents, from, to, s, q] = T.saw, { c } = desk, t = c.currentTime + at, low = c.createBiquadFilter();
                    low.type = 'lowpass'; low.Q.value = q;
                    low.frequency.setValueAtTime(Math.min(2400, f * from), t); low.frequency.setTargetAtTime(Math.min(1900, f * to), t, s / 3);
                    low.connect(desk.out);
                    [-cents / 2, cents / 2].forEach(detune => ring(f, loud * 0.4, T.decay * slow, { at, type: 'sawtooth', detune, out: low }));
                    ring(f, loud * 0.35, T.decay * slow, { at });
                    ring(f / 2, loud * 0.18, T.decay * slow * 0.8, { at, type: 'square', out: low });
                }
                if (T.chip) {   // a square wave that flicks up to its note and fades in steps
                    const { c } = desk, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(), low = softly(Math.min(2200, f * 3));
                    o.type = 'square'; o.frequency.setValueAtTime(f / 2, t); o.frequency.setValueAtTime(f, t + 0.028);
                    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.0015);
                    for (let i = 1; i <= 8; i++) g.gain.setTargetAtTime(loud * Math.pow(1 - i / 8, 1.6), t + 0.04 + i * 0.055 * slow, 0.002);
                    o.connect(g); g.connect(low); o.start(t); o.stop(t + 0.7);
                    ring(f, loud * 0.4, 0.3 * slow, { at: at + 0.028 });
                }
                if (T.tick) hiss(T.tick[0], loud * T.tick[1], T.tick[2], { at, type: 'bandpass' });
            };
            play(0, 1);
            if (T.echo) play(T.echo[0], T.echo[1]);
        };
        if (T.room) inRoom(T.room, build); else build();
    }

    // The takes: the notes of the set's instrument (one for every 9 semitones; the ones in between are the nearest one
    // played a little quicker or slower), its noises in a few sizes and two versions each, and what all sets share.
    const NOTES = [46, 55, 64, 73, 82, 90], BODIES = 4, LANDS = 3;
        function plan() {
        const S = SET(), jobs = [], add = (name, seconds, wide, build) => jobs.push({ name, seconds, wide, build });
        for (const i of [0, 1]) add(`drop${i}`, 0.25, false, () => S.drop(i));
        for (const v of ['a', 'b']) for (let i = 0; i < LANDS; i++) add(`land${i}${v}`, 0.32 + 0.1 * i, false, () => glued(() => S.land(i / (LANDS - 1))));
        for (const v of ['a', 'b']) for (let i = 0; i < BODIES; i++) add(`body${i}${v}`, 0.45 + 0.13 * i, false, () => glued(() => S.body(i / (BODIES - 1))));
        for (const m of [64, 73, 55, 82, 46, 90]) add(`note${m}`, S.tone.seconds || Math.min(2.4, 1.5 + (64 - m) / 40), true, () => tone(S.tone, m));
        for (const kind of ['blast', 'splash']) if (S[kind]) for (const v of ['a', 'b']) for (let i = 0; i < 3; i++) add(`${kind}${i}${v}`, 0.5 + 0.15 * i, false, () => S[kind](i / 2));
        // the ground under a great merge: a very low note (A, 55 Hz) that swells up, with the overtones a phone can play
        add('deep', 1.7, false, () => { const low = drive(2.2); [[1, 1, 1.05], [2, 0.55, 0.85], [3, 0.28, 0.6], [4, 0.24, 0.6], [6, 0.2, 0.5], [8, 0.16, 0.45], [12, 0.08, 0.3]].forEach(([r, g, d]) => ring(55 * r, g * 0.45, d, { attack: 0.045, bend: 3, slide: 0.12, out: low })); });
        // a warm chord note that opens and closes like a breath (A, 220 Hz)
        add('pad', 2.6, true, () => inRoom([1.5, 2600, 0.5], () => { const l = desk.c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.setValueAtTime(420, 0); l.frequency.linearRampToValueAtTime(1700, 0.4); l.frequency.setTargetAtTime(420, 0.45, 0.5); l.connect(desk.out);
            [-7, 0, 7].forEach(detune => ring(220, 0.22, 1.7, { attack: 0.11, type: 'sawtooth', detune, out: l })); ring(220, 0.3, 1.7, { attack: 0.08 }); }));
        // one heartbeat, lub and dub
add('heart', 0.7, false, () => { const low = drive(1.8); [[0, 88, 0.95], [0.18, 98, 0.66]].forEach(([at, f, g]) => { thud(f, g, 0.19, { to: 0.62, open: 6, tok: 0, at, out: low }); ring(f * 4, g * 0.5, 0.1, { at, bend: 4, slide: 0.05 }); ring(f * 5.9, g * 0.26, 0.07, { at }); }); });
        add('whoosh', 0.6, true, () => { const l = softly(1500); hiss(320, 0.8, 0.26, { type: 'bandpass', to: 1200, attack: 0.16, q: 1.4, out: l }); hiss(900, 0.25, 0.3, { type: 'bandpass', to: 380, attack: 0.2, q: 1.4, out: l }); });
        add('tick', 0.08, false, () => { ring(880, 0.5, 0.045); hiss(2200, 0.1, 0.006); });
        return jobs;
    }
    // warmth: bends the tops of a low sound over, which gives it overtones, so that a phone's small speaker can play it
    function drive(k) { const s = desk.c.createWaveShaper(), c = new Float32Array(1025); for (let i = 0; i < 1025; i++) c[i] = Math.tanh(k * (i / 512 - 1)) / Math.tanh(k); s.curve = c; s.connect(desk.out); return s; }
    // the parts of a body or a landing, glued into one thing: rounder, with no sharp peak at the start
    function glued(build) { const was = desk, g = desk.c.createGain(); g.gain.value = 0.5; g.connect(drive(2.6)); desk = { c: was.c, out: g }; build(); desk = was; }

    // ---------- HARMONY ----------
    // The songs, one plays on repeat. bpm: the song's beats a minute, first: when its first beat falls, in seconds (for
    // the beat that game.js BEAT plays to); tune: how many cents its instruments are above concert pitch. chords: what
    // it plays, from its first beat on, `each` beats to a step ('F2' is an F for two steps, m is minor); keys: its
    // keynotes, [from which step, note (0 is C ... 11 is B)]. All measured from the recordings.
    const line = (s, n = 1) => Array(n).fill(s).join(' ');
    const CAREFREE = ['F2 C2 F2 C2 Bb2 F2 Bb2 F C', 'Bb2 F2 Am2 D2 Bb2 C2 Am2 Bb C'], WALLPAPER = ['G C G2 G C G C G C G Em G C G D', 'Bb Eb Bb2 Bb Eb Bb Eb'];
    const SONGS = [
        { title: 'Carefree', file: 'carefree', bpm: 96, first: 0, tune: 5, each: 2, keys: [[0, 5]], chords: [0, 0, 1, 0, 0, 1, 0, 0, 0, 0].map(i => CAREFREE[i]).join(' ') + ' F9' },
        { title: 'Easy Lemon', file: 'easy_lemon', bpm: 82, first: 0, tune: 2, each: 2, keys: [[0, 9]], chords: line('A2 D2', 14) + ' D C Bm A D C Bm A D C Bm B D C Bm B A2 D2 A2 D2 A9' },
        { title: 'Wallpaper', file: 'wallpaper', bpm: 93, first: 0, tune: -6, each: 4, keys: [[0, 7], [32, 10], [64, 7]], chords: `${line(WALLPAPER[0], 2)} ${line(WALLPAPER[1], 3)} Bb Eb Gm2 Bb Eb Gm Cm ${WALLPAPER[0]} G9` },
        { title: 'Monkeys Spinning Monkeys', file: 'monkeys_spinning_monkeys', bpm: 72, first: 0.052, tune: 0, each: 2,
            keys: [[0, 0], [33, 1], [34, 2], [35, 3], [37, 4], [38, 5], [39, 6], [51, 7]], chords: 'C8 F2 C2 D2 G2 C8 F2 C2 D2 G2 C Db D Eb2 E F Gb12 G8 C2 G2 A2 D2 G9' }
    ];
    if (prefs.music >= SONGS.length || !Number.isInteger(prefs.music)) prefs.music = 0;   // (a song that is not there, from a broken save)
    const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    const chordOf = name => { const r = LETTERS[name[0]] + (name[1] === 'b' ? 11 : 0); return [r % 12, (r + (/m/.test(name) ? 3 : 4)) % 12, (r + 7) % 12]; };
    // a song's chords written out, one for every step: [root, third, fifth]
    const written = song => song.steps || (song.steps = song.chords.split(' ').flatMap(s => { const [, name, n] = s.match(/^([A-G]b?m?)(\d*)$/); return Array(+n || 1).fill(chordOf(name)); }));

    // THE TUNE. Merge after merge a combo plays it, one note at a time, from its second merge on; these are semitones
    // above the keynote. It climbs in phrases that end where the narrator speaks up (3, 6, 10, 15, 20 merges): sol DO,
    // re mi SOL, mi sol la DO an octave up, and then the same once more from there. After that it circles at the top,
    // for as long as the combo lasts. With no song to follow, TUNE_CHORDS go with it (steps of the scale, 1 to 6).
    const TUNE = [-5, 0, 2, 4, 7, 4, 7, 9, 12, 7, 12, 14, 16, 19, 14, 16, 19, 21, 24], ROUND = [16, 19, 21, 19, 24, 21, 19, 16, 19, 24];
    const TUNE_CHORDS = [1, 1, 5, 1, 1, 6, 5, 4, 1, 1, 4, 5, 6, 1, 5, 6, 1, 4, 1], ROUND_CHORDS = [6, 5, 4, 5, 1, 4, 1, 6, 5, 1];
    const along = (list, round, n) => n < list.length ? list[n] : round[(n - list.length) % round.length];
    const SCALE = [0, 2, 4, 7, 9];   // the five notes of the scale that go with any chord of a song
    const step = n => SCALE[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5);

    // What is playing `ahead` seconds from now: the keynote (as a note between the F above middle C and the E over it)
    // and the chord. With no song: the set's own key and the given step of the scale.
    function harmony(ahead = 0, own = 1) {
        const at = Music.at();
        let key = SET().key, chord = null, tune = 0;
        if (at >= 0) {
            const song = SONGS[prefs.music], steps = written(song), i = clamp(Math.floor((at + ahead - song.first) * song.bpm / 60 / song.each), 0, steps.length - 1);
            chord = steps[i]; tune = song.tune;
            for (const [from, note] of song.keys) if (i >= from) key = note;
        } else {
            const root = (key + [0, 0, 2, 4, 5, 7, 9][own]) % 12, minor = own === 2 || own === 3 || own === 6;
            chord = [root, (root + (minor ? 3 : 4)) % 12, (root + 7) % 12];
        }
        return { home: 65 + (key + 7) % 12, chord, tune };
    }
    const has = (chord, m) => chord.includes(((m % 12) + 12) % 12);
    // a note that would rub against the chord (half a step from one of its notes, and not one itself) gives way to it
    const fit = (m, chord) => has(chord, m) ? m : has(chord, m + 1) ? m + 1 : has(chord, m - 1) ? m - 1 : m;
    // the nearest note of the chord at least `far` below (or above) m
    const under = (m, chord, far = 3) => { for (let n = m - far; ; n--) if (has(chord, n)) return n; };
    const over = (m, chord, far = 0) => { for (let n = m + far; ; n++) if (has(chord, n)) return n; };

    // up the chord from note `from` on: does fn(m, i) with n of its notes
    const climb = (chord, from, n, fn) => { for (let i = 0, m = from; i < n; i++, m++) { m = over(m, chord); fn(m, i); } };

    // plays note m on the set's instrument, as loud as asked (a little softer the higher it is)
    function note(m, { loud = -20, when = 0, tune = 0 } = {}) {
        let near = NOTES[0];
        for (const n of NOTES) if (Math.abs(n - m) < Math.abs(near - m)) near = n;
        return take(`note${near}`, { loud: loud - Math.max(0, m - 66) / 8 + Math.random() - 0.5, rate: semitones(m - near + (tune + Math.random() * 6 - 3) / 100), when });
    }
    // a chord, softly rolled from its lowest note up, from about note `from` on, `size` notes
    const strum = (chord, from, size, { loud = -26, when = 0, apart = 0.028, tune = 0 } = {}) => climb(chord, from, size, (m, i) => note(m, { loud: loud + i / size, when: when + i * apart, tune }));
    // a warm chord that opens under everything and closes again
    const glow = (chord, from, { loud = -28, when = 0 } = {}) => climb(chord, from, 3, (m, i) => take('pad', { loud: loud - i, rate: semitones(m - 57), when: when + i * 0.02 }));

    // The notes of a chain never fall on top of each other: each waits for its turn, 50 ms after the one before it, so
    // five merges in one blink are a run on a harp and not a knock. In a set that plays to the beat (game.js BEAT) they
    // wait for the next sixteenth of the beat (two may share one, a thirty-second apart). Returns how many seconds
    // from now it is this note's turn, or -1 when too many are waiting already.
    let turn = 0;
    function myTurn() {
        const t = ac.currentTime;
        let at = Math.max(t, turn);
        if (onBeat()) {
            const b = beat(), grid = b.period / 4000, late = (b.drawn * 4) % 1 * grid;   // (a sixteenth, and how long ago the last one was)
            if (turn > t || late > 0.035) { at = t - late + grid; while (at < turn) at += grid / 2; }
            if (at - t > 2.2 * grid) return -1;
            turn = at + grid / 2 - 0.004;
            return at - t;
        }
        if (at - t > 0.34) return -1;
        turn = at + 0.05;
        return at - t;
    }
    const onBeat = () => { try { return !!BEAT; } catch (e) { return false; } };

    // ---------- narrator: one line at a time ----------
    // He never talks over himself. A line that comes in while he is talking waits until he is done.
    // If more lines come in meanwhile, only the most important one waits (game over, then
    // congratulations, then new high score, then the higher combo word; the newest on a tie) and the
    // others are dropped. Each line's word, sparkle and buzz (onStart) happen when its voice starts,
    // so the screen always matches what he says.
    const GAP = 0.12;          // short breath between two lines, seconds
    let talkingUntil = 0, queued = null, queueTimer = 0, speaking = null;

    // He also speaks a quarter less than the game asks: every 4th of the lines that come up all the time
    // (combo words, game over; marked often) stays silent, and with Voice off he is silent. The word on
    // screen, its sparkle and its buzz still come.
    let oftenCount = 0;
    function say(line) {   // { name, level, rank, when (delay after the event), extra(delay), onStart(), often }
        const quiet = !prefs.voice || (line.often && ++oftenCount % 4 === 0);
        const b = quiet ? null : buffers[line.name];
        if (!b) { if (line.extra) line.extra(0); if (line.onStart) line.onStart(); return; }   // not loaded yet: no voice
        const at = ac.currentTime + (line.when || 0);
        if (at >= talkingUntil && !queued) { speak(line, at); return; }
        if (!queued || line.rank >= queued.rank) queued = line;
        clearTimeout(queueTimer);
        queueTimer = setTimeout(() => {
            const next = queued; queued = null;
            if (next) speak(next, Math.max(ac.currentTime, talkingUntil) + (next.when ? 0.05 : 0));
        }, Math.max(0, (talkingUntil - ac.currentTime) * 1000));
    }

    // The recording as it is (no pitch change), a little warmer, louder and punchier the higher up
    // the combo ladder; the music dips while he talks
    function speak(line, at) {
        const b = buffers[line.name], level = line.level || 0, delay = Math.max(0, at - ac.currentTime);
        talkingUntil = at + b.duration + GAP;
        const warm = ac.createBiquadFilter(); warm.type = 'lowshelf'; warm.frequency.value = 200; warm.gain.value = 1 + level * 1.2;
        const punch = ac.createDynamicsCompressor();
        punch.threshold.value = -18 - level * 2.5; punch.ratio.value = 2.5 + level; punch.attack.value = 0.004; punch.release.value = 0.18;
        warm.connect(punch); punch.connect(sfxBus);
        const v = sample(line.name, { gain: 0.72 + level * 0.06, when: delay, out: warm });
        if (v) v.gain = 9;   // (no other sound ever takes his place, see voice)
        speaking = { voice: v, line, timers: [] };
        if (line.extra) line.extra(delay);
        if (delay < 0.3) Music.dip(0.4, delay + b.duration); else speaking.timers.push(setTimeout(() => Music.dip(0.4, b.duration), delay * 1000 - 100));
        // the word shows with the event (a line that waited shows when he starts it)
        const show = Math.max(0, delay - (line.when || 0)) * 1000;
        if (line.onStart) { if (show < 20) line.onStart(); else speaking.timers.push(setTimeout(line.onStart, show)); }
    }
    const praiseName = level => `praise_${PRAISE_VOICES[Math.min(level, PRAISE_VOICES.length - 1)]}`;
    // a new game has begun: what he still had to say about the last one is not said any more
    function hushNarrator() {
        clearTimeout(queueTimer); queued = null;
        if (speaking && ac && ac.currentTime < talkingUntil) { speaking.timers.forEach(clearTimeout); if (speaking.voice) hush(speaking.voice, 0.12); }
        speaking = null; talkingUntil = 0;
    }

    // ---------- game sounds ----------
    // loud: how loud each part is, in LUFS, the measure broadcasters use (3 dB is a clear step, 10 dB about twice as
    // loud). For comparison: a song here is about -29, the narrator -17; a small merge -21, a great one -14.

    // the noise of a merge or a landing: the take nearest in size, a little different every time, never the same one twice in a row
    let other = false;
    function noiseOf(kind, count, k, loud, amount = 0.05) {
        const i = clamp(k, 0, 1) * (count - 1), n = Math.round(i), opt = { loud: loud + Math.random() * 1.6 - 0.8, rate: jitter(semitones((n - i) * 3), amount) };
        other = !other;
        return take(`${kind}${n}${other ? 'a' : 'b'}`, opt) || sample(pick('pop_1', 'pop_2', 'pop_3'), { gain: amp(loud + 6), rate: mix(1.1, 0.6, k) });   // (a recorded pop, as long as the workshop is not ready)
    }
    // not more often than every `gap` seconds (of the sounds that may come many at a time)
    const last = {};
    function tooSoon(name, gap) { const t = ac.currentTime; if (t - last[name] < gap) return true; last[name] = t; return false; }

    let lastTune = 72, lastChord = -9, busy = 0, lastPop = 0;   // the chain's last note; when it last had a chord; how thick the merges come, 0 to 1, and when the last one was
    let fever = false;
    const OWN_NOTE = [14, 12, 9, 7, 4, 2, 0, -3, -5, -8, -12, -12];   // the note of a merge on its own, by level: high for a small gem, low for a big one
    const TOP = 97;   // no note of the tune is higher (C7, 2 kHz)

    const sfx = {
        // letting a gem go: light for a small gem, lower for a heavier one
        drop(tier = 0) { take(tier >= 3 ? 'drop1' : 'drop0', { loud: -33 + Math.min(tier, 6) * 0.3, rate: jitter(semitones((tier >= 3 ? 4 : 1) * 1.5 - tier * 1.5), 0.03) }); },
        // landing: every level up is deeper, longer and louder (it is heavier), and a harder landing is louder.
        // impact is 1 for a gem dropped from the top onto the floor, less for a short fall or a gentle touch.
        land(tier, impact = 1) { noiseOf('land', LANDS, tier / 9, mix(-34, -27, clamp(tier / 9, 0, 1)) + dB(clamp(impact, 0.1, 1.2))); },

        // Merging. Its body (the two gems becoming one) and its note. On its own that is the note of the new gem's level:
        // the old one flicks up into the new one. In a combo (shown: how many merges it has, from game.js; from 2 on the
        // tune plays, see combo) a big gem only adds its low octave. Level 7 and up move the ground (bigMerge).
        // rainbow: it was a Rainbow gem that did it, so the note comes with rainbowMerge
        pop(tier, shown = 0, rainbow = false) {
            const t = ac.currentTime, k = clamp(tier / 10, 0, 1);
            busy = clamp(busy * Math.exp((lastPop - t) / 0.22) + 0.24, 0, 1); lastPop = t;
            const less = -6 * Math.max(0, busy - 0.24);   // (many merges at once: each a little softer)
            noiseOf('body', BODIES, k, mix(-25.5, -22.5, k) + less);
            if (tier >= 6) sfx.bigMerge(tier);
            if (rainbow) return;
            const { home, chord, tune } = harmony();
            if (shown < 2) {
                const m = fit(home + OWN_NOTE[Math.min(tier, 11)], chord), when = onBeat() ? Math.max(0, myTurn()) : 0;
                if (tier < 6) note(under(m, chord), { loud: -31, when, tune });
                note(m, { loud: mix(-22.5, -22, k) + less, when: when + (tier < 6 ? 0.042 : 0), tune });
                if (tier >= 4) note(over(m, chord, 5), { loud: -28, when: when + 0.05, tune });
                lastTune = m;
            } else if (tier >= 4) note(under(home, chord, 1), { loud: -26 + less, tune });
            if (fever) sfx.gold();
        },
        // each step of a combo: the next note of the tune (HARMONY); from the 5th merge on a second voice goes with it,
        // and from the 10th on the chord of the moment opens under it
        combo(step) {
            const when = myTurn();
            if (when < 0) return;
            const { home, chord, tune } = harmony(when, along(TUNE_CHORDS, ROUND_CHORDS, step)), full = clamp(step / 10, 0, 1);
            let m = fit(home + along(TUNE, ROUND, step), chord);
            if (m > TOP) m -= 12;
            note(m, { loud: mix(-21, -20, full), when, tune });
            if (step >= 3) note(under(m, chord), { loud: mix(-29, -26, full), when: when + 0.012, tune });
            if (step >= 8 && ac.currentTime - lastChord > 0.55) { lastChord = ac.currentTime; strum(chord, home - 14, 4, { loud: -31, when: when + 0.01, tune }); glow(chord, home - 12, { loud: -35, when }); }
            lastTune = m;
        },
        // under a merge of level 7 and up: the ground moves. A very low note swells up, the chord of the song opens over it
        // and the music steps back to let it through; from level 10 on it is a real moment, with a run of bright notes to the top
        bigMerge(tier) {
            if (tooSoon('bigMerge', 0.25)) return;
            const k = clamp((tier - 6) / 5, 0, 1), { home, chord, tune } = harmony(), root = under(46, chord.slice(0, 1), 0);
            take('deep', { loud: mix(-31, -26, k), rate: semitones(root - 33) });
            glow(chord, root + 12, { loud: mix(-35, -30, k) });
            strum(chord, root + 11, tier >= 9 ? 6 : 4, { loud: mix(-31, -28, k), when: 0.03, apart: 0.034, tune });
            if (tier >= 9) {
                for (let i = 0; i < 8; i++) note(fit(home + 7 + step(i), chord), { loud: -30 + 0.4 * i, when: 0.26 + i * 0.058, tune });
                glow(chord, root + 24, { loud: -33, when: 0.3 });
            }
            Music.dip(mix(0.62, 0.35, k), mix(0.5, 1.5, k));
        },
        // the multiplier grew (step: how often): a spark an octave above the chain's note
        multiplier(step = 1) {
            const { chord, tune } = harmony(), m = over(Math.min(lastTune + 12, TOP - 7), chord);
            note(m, { loud: -30 + 0.3 * Math.min(step, 10), when: 0.075, tune });
            note(over(m, chord, 1), { loud: -32, when: 0.12, tune });
        },
        // a combo has ended: two soft notes go home. Small, never a punishment
        comboLost() { const { home, chord, tune } = harmony(0.1), m = over(home - 6, chord); note(m, { loud: -31, tune }); note(under(m, chord, 1), { loud: -32, when: 0.13, tune }); },

        // one heartbeat of a jar that is getting full (k: how far the countdown is, 0 to 1): deeper, harder and closer
        danger(k = 0) { take('heart', { loud: mix(-31, -24.5, clamp(k, 0, 1)), rate: mix(1.12, 0.86, clamp(k, 0, 1)) }); },
        // out of danger: a breath, and a chord that opens upward (k: how close it was)
        saved(k = 0.6) {
            if (tooSoon('saved', 0.3)) return;
            const { home, chord, tune } = harmony(0.1);
            take('whoosh', { loud: -36.5, rate: 0.8 });
            glow(chord, home - 13, { loud: mix(-33.5, -30.5, clamp(k, 0, 1)) });
            climb(chord, home - 6, 5, (m, i) => note(m, { loud: -28.5 + 0.6 * i, when: 0.05 + i * 0.075, tune }));
        },

        // the first gem of a level ever made: a harp runs up into the light, and a chord stays there
        discover() {
            if (tooSoon('discover', 0.8)) return;
            const { home, chord, tune } = harmony(0.5);
            for (let i = 0; i < 11; i++) note(fit(home - 5 + step(i - 2), chord), { loud: -31.5 + 0.4 * i, when: i * 0.046, tune });
            glow(chord, home - 12, { loud: -28.5, when: 0.25 });
            climb(chord, home, 4, (m, i) => note(m, { loud: -25.5, when: 0.54 + i * 0.05, tune }));
            for (let i = 0; i < 4; i++) note(over(home + 19, chord, i * 3), { loud: -32.5, when: 0.95 + i * 0.11, tune });
            Music.dip(0.45, 1.3);
        },
        // the end of a game: gem i of n goes, one after the other, each a step higher; the last one is a chord to come home to
        finale(i = 0, n = 1) {
            const p = n > 1 ? i / (n - 1) : 1, { home, chord, tune } = harmony();
            noiseOf('body', BODIES, mix(0.6, 0, p), -27);
            if (i < n - 1) {
                let m = fit(home - 12 + step(Math.round(p * 12)), chord);
                if (m === lastTune) m = over(m, chord, 1);
                lastTune = m;
                note(m, { loud: mix(-24, -21.5, p), tune });
                return;
            }
            const root = under(48, chord.slice(0, 1), 0);
            take('deep', { loud: -26, rate: semitones(root - 33) });
            glow(chord, root + 12, { loud: -30 });
            strum(chord, home - 13, 7, { loud: -27, apart: 0.032, tune });
            for (let j = 0; j < 4; j++) note(over(home + 12, chord, j * 4), { loud: -31 - j, when: 0.42 + j * 0.09, tune });
            Music.dip(0.45, 1.2);
        },
        // a number counting up (k: how far, 0 to 1): light ticks that climb
        countUp(k = 0) {
            if (tooSoon('countUp', 0.038)) return;
            const { home, chord, tune } = harmony();
            take('tick', { loud: mix(-34, -31, clamp(k, 0, 1)), rate: semitones(fit(home + step(Math.round(clamp(k, 0, 1) * 10)), chord) - 81 + tune / 100) });
        },
        whoosh() { take('whoosh', { loud: -30, rate: jitter(1, 0.06) }); },
        // a new game: a chord that looks up
        start() {
            const { home, chord, tune } = harmony(0.1);
            take('whoosh', { loud: -36.5, rate: 1.25 });
            climb(chord, home - 6, 5, (m, i) => note(m, { loud: -28.5 + 0.6 * i, when: 0.03 + i * 0.082, tune }));
            glow(chord, home - 12, { loud: -33.5, when: 0.2 });
        },
        // The jar is full: it breathes out, two warm notes, and the chord stays open like a question: the finale and the
        // next game are the answer. (He says his line after the finale.)
        gameOver() {
            const { home, chord, tune } = harmony(0.2), m = over(home + 3, chord);
            take('whoosh', { loud: -33, rate: 0.62 });
            glow(chord, home - 13, { loud: -28 });
            note(m, { loud: -24.5, tune }); note(m - 2, { loud: -26, when: 0.22, tune }); note(under(home, chord, 1), { loud: -28, when: 0.22, tune });
            Music.dip(0.6, 1);
            say({ name: 'voice_game_over', level: 0, rank: 9, when: 1.7, often: true });
        },

        // FEVER (game.js). It starts with a rush upward into a bright wide chord; while it runs every merge has a golden
        // shine on top (gold: soft, for it runs a good part of a game); it ends with a soft landing
        feverStart() {
            const { home, chord, tune } = harmony(0.45), root = under(48, chord.slice(0, 1), 0);
            take('whoosh', { loud: -28, rate: 0.95 });
            for (let i = 0; i < 12; i++) note(fit(home - 12 + step(i), chord), { loud: -33 + 0.4 * i, when: 0.02 + i * 0.034, tune });
            take('deep', { loud: -24, rate: semitones(root - 33), when: 0.42 });
            glow(chord, root + 12, { loud: -29, when: 0.36 });
            strum(chord, home - 5, 7, { loud: -26, when: 0.44, apart: 0.018, tune });
            for (let i = 0; i < 5; i++) note(over(home + 14, chord, i * 3), { loud: -31, when: 0.72 + i * 0.075, tune });
            Music.dip(0.45, 0.7);
        },
        feverEnd() {
            const { home, chord, tune } = harmony(0.2);
            for (let i = 0, m = home + 13; i < 4; i++) { m = under(m, chord, 1); note(m, { loud: -26 - 0.6 * i, when: i * 0.1, tune }); }
            glow(chord, home - 13, { loud: -30, when: 0.2 });
        },
        gold() {
            if (tooSoon('gold', 0.12)) return;
            const { chord, tune } = harmony(), m = over(Math.min(lastTune + 7, TOP - 9), chord);
            note(m, { loud: -30, when: 0.05, tune }); note(over(m, chord, 1 + Math.floor(Math.random() * 4)), { loud: -32, when: 0.1 + Math.random() * 0.02, tune });
        },
        // THE RAINBOW GEM (game.js). One has come into the tray: a little shimmer that makes you look. It lifts a gem to `tier`:
        // a run up through all the colours that blooms into the merge
        rainbow() {
            const { home, chord, tune } = harmony();
            climb(chord, home + 7, 6, (m, i) => note(m, { loud: -27 - 0.6 * i, when: i * 0.06, tune }));
            for (let i = 0; i < 3; i++) note(over(home + 16, chord, i * 4), { loud: -32, when: 0.46 + i * 0.07, tune });
        },
        rainbowMerge(tier = 3) {
            const k = clamp(tier / 10, 0, 1), { home, chord, tune } = harmony(0.35), at = 0.31;
            take('whoosh', { loud: -32, rate: 1.1 });
            for (let i = 0; i < 9; i++) note(home - 5 + step(i - 1), { loud: -32 + 0.5 * i, when: i * 0.034, tune });
            glow(chord, home - 12, { loud: mix(-32, -29, k), when: at - 0.05 });
            strum(chord, home - (tier < 6 ? 1 : 13), 5, { loud: -25.5, when: at, apart: 0.02, tune });
            for (let i = 0; i < 4; i++) note(over(home + 12, chord, i * 3), { loud: -32, when: at + 0.2 + i * 0.07, tune });
        },
        // MISSIONS (missions.js): one is done: short and proud; all three: a small fanfare
        mission() { const { home, chord, tune } = harmony(0.1); climb(chord, home - 1, 4, (m, i) => note(m, { loud: i === 3 ? -22.5 : -26, when: i * 0.09, tune })); },
        missionSet() {
            const { home, chord, tune } = harmony(0.3), m = over(home + 5, chord), top = over(m, chord, 1);
            [0, 0.1, 0.19].forEach(when => { note(m, { loud: -25.5, when, tune }); note(under(m, chord), { loud: -30, when, tune }); });
            note(top, { loud: -23, when: 0.3, tune });
            strum(chord, home - 12, 5, { loud: -27, when: 0.31, apart: 0.02, tune });
            glow(chord, home - 12, { loud: -29, when: 0.27 });
            for (let i = 0; i < 4; i++) note(over(top, chord, 1 + i * 3), { loud: -31, when: 0.5 + i * 0.07, tune });
            Music.dip(0.55, 0.9);
        },

        // praise word (SWEET! ... INCREDIBLE!) with a soft sparkle under it; onStart shows the word
        praise(level, onStart) {
            const strength = GAME.strength(level);
            say({ name: praiseName(level), level: strength, rank: level, onStart, often: true, extra: when => glitter(4 + Math.round(strength / 2), -30 + 0.6 * strength, when + 0.09) });
        },
        // biggest item made: everything at once, then CONGRATULATIONS!
        maxMerge(onStart) {
            const { home, chord, tune } = harmony(0.3);
            climb(chord, home - 1, 6, (m, i) => note(m, { loud: -25 + 0.4 * i, when: i * 0.085, tune }));
            strum(chord, home - 13, 7, { loud: -24.5, when: 0.52, apart: 0.02, tune });
            glow(chord, home - 13, { loud: -27, when: 0.45 });
            glitter(9, -27, 0.75);
            Music.dip(0.35, 1.6);
            say({ name: 'voice_congratulations', level: 4, rank: 7, when: 0.55, onStart });
        },
        newBest() { say({ name: 'voice_new_highscore', level: 2, rank: 6, extra: when => { glitter(7, -26, when); glitter(5, -28, when + 1.7); } }); },

        tap() { if (!tooSoon('tap', 0.06)) sample('tap', { gain: 0.36, rate: jitter(1, 0.02) }); },   // (once, when a button and the page both ask for it)
        // levels, quests and Gem Rush (meta.js): soft fanfares and rising runs
        levelUp() {
            const { home, chord, tune } = harmony(0.4);
            climb(chord, home - 1, 4, (m, i) => { note(m, { loud: i === 3 ? -22.5 : -25.5, when: [0, 0.11, 0.22, 0.36][i], tune }); if (i === 3) note(m, { loud: -22.5, when: 0.76, tune }); if (i === 2) note(m, { loud: -26, when: 0.62, tune }); });
            strum(chord, home - 13, 5, { loud: -27, when: 0.37, apart: 0.02, tune });
            glow(chord, home - 13, { loud: -28, when: 0.32 });
            strum(chord, home - 1, 5, { loud: -28, when: 0.78, apart: 0.03, tune });
            glitter(6, -29, 0.95);
            Music.dip(0.5, 1.5);
        },
        claim() { const { home, chord, tune } = harmony(0.1); climb(chord, home - 1, 5, (m, i) => note(m, { loud: -26.5 + 0.5 * i, when: i * 0.062, tune })); },
        star(i) {
            const { home, chord, tune } = harmony(0.1); let m = home + 4;
            for (let j = 0; j <= i; j++) m = over(m, chord, 1);
            note(m, { loud: -21.5, tune }); note(under(m, chord), { loud: -28 + i, when: 0.02, tune });
            climb(chord, m + 5, i + 1, (s, j) => note(s, { loud: -29, when: 0.09 + j * 0.06, tune }));
        },
        tick(urgent) { sample('tap', { gain: urgent ? 0.42 : 0.24, rate: urgent ? 1.5 : 1.25 }); },
        fill(k) { const { home, chord, tune } = harmony(); note(fit(home + step(k), chord), { loud: -26, tune }); },

        // the sets' own rules (game.js)

        // a pet hopping to the finger (CALL): a tiny rising pip, lower for a bigger pet, never many at once
        hop(tier = 0) { if (!tooSoon('hop', 0.09)) chirp(Math.max(260, 640 - tier * 70), Math.max(430, 1100 - tier * 110), 0.05, 0.06); },
        // a rubber gem bouncing (RUBBER): a boing, lower for a bigger gem and louder for a harder bounce; never many at once
        boing(tier = 0, impact = 1) { if (!tooSoon('boing', 0.05)) noiseOf('land', LANDS, tier / 9, mix(-32, -26, clamp(tier / 9, 0, 1)) + dB(clamp(impact, 0.12, 1.2)), 0.07); },
        // the beat (BEAT). kick: the soft drum that marks it when no music plays. beatHit: a gem let go on
        // the beat (a bright double note), or the merge it then makes (strong: higher, with a sparkle)
        kick() { take('land1a', { loud: -28, rate: 0.9 }); },
        beatHit(strong) {
            const { home, chord, tune } = harmony(), m = over(home + (strong ? 11 : 6), chord);
            note(m, { loud: -25, tune }); note(over(m, chord, 3), { loud: -27, when: 0.07, tune });
            if (strong) glitter(4, -30, 0.13);
        },
        // let go off the beat: the jar goes out of tune: two low notes a semitone apart, sliding down
        offBeat() { [196, 207.65].forEach(f => chirp(f, f * 0.8, 0.16, 0.22, { type: 'triangle', attack: 0.012 })); },
        // the seats (THE SWIRL). seat: an item takes one, a soft tick that climbs as the jar fills (full: 0 to 1);
        // lastSeat: none is left, two falling notes over a low thud; count: the countdown when there are too many
        // (n: 3, 2, 1, the last one higher); found: a level made for the first time ever
        seat(full) { const { home, chord, tune } = harmony(); note(fit(home - 12 + step(Math.round(full * 8)), chord), { loud: mix(-31, -27, full), tune }); },
        lastSeat() { const { home, chord, tune } = harmony(0.1), m = over(home, chord); note(m, { loud: -23, tune }); note(under(m, chord), { loud: -23, when: 0.15, tune }); thud(140, 0.4, 0.24); },
        count(n) { take('heart', { loud: -26 + (3 - n), rate: n === 1 ? 1.1 : 0.96 }); sample('tap', { gain: 0.4, rate: semitones(n === 1 ? 7 : 0) }); },
        found() { sfx.discover(); },
        // a spark running along a chain of gems (WIRES): a short electric fizz, never many at once
        zap() {
            if (tooSoon('zap', 0.07)) return;
            chirp(1500, 420, 0.06, 0.13, { type: 'sawtooth' });
            crumbs(4, 2300, 0.16, 0, 0.13);
        },
        // the blast of a merge (WAVE): a deep thud and ice that cracks and falls in splinters, deeper and louder for a bigger gem
        shatter(tier = 1) { noiseOf('blast', 3, tier / 10, mix(-26, -19, clamp(tier / 10, 0, 1)), 0.06); },
        // the lava bomb (LAVA BOMB). Ready: a short growl of the volcano and two low notes. Going off: a deep boom, a
        // burst of grit, a thick bubble and crackles.
        bombReady() {
            hiss(140, 0.4, 0.5, { to: 400, attack: 0.25 });
            const { home, chord, tune } = harmony(0.1), m = over(home - 6, chord); note(m, { loud: -24, when: 0.12, tune }); note(over(m, chord, 1), { loud: -23, when: 0.27, tune });
        },
        boom() { thud(96, 0.9, 0.7); hiss(1100, 0.5, 0.32); sample('bubble_big', { gain: 0.45, rate: 0.55 }); crumbs(8, 1900, 0.3, 0.08, 0.6); Music.dip(0.5, 0.6); },
        // a stone melts into the lava (HEAT): a hiss and a thick bubble, deeper for a bigger stone
        melt(tier = 0) {
            hiss(Math.max(1000, 2400 - tier * 180), 0.2 + tier * 0.014, 0.34 + tier * 0.03, { type: 'bandpass', to: 500, attack: 0.012 });
            chirp(Math.max(90, 300 - tier * 24), Math.max(170, 560 - tier * 45), 0.16 + tier * 0.014, 0.12 + tier * 0.012, { at: 0.05 });
        },
        // the volcano is calmed (LAVA): the lava sinks with a long hiss of steam, and two soft notes
        calm() { hiss(2200, 0.24, 0.7, { type: 'bandpass', to: 600, attack: 0.02 }); const { home, chord, tune } = harmony(0.1); climb(chord, home, 2, (m, i) => note(m, { loud: -24, when: i * 0.16, tune })); },
        // fire and stone (CLASH): two gems burn each other up: a low thud, a hiss and crackles, deeper for a bigger gem
        clash(tier = 5) { thud(150 - tier * 6, 0.45 + tier * 0.02, 0.24 + tier * 0.012); hiss(1900, 0.2, 0.3, { type: 'bandpass', to: 700, attack: 0.008 }); hiss(1300, 0.24, 0.18); crumbs(4, 2000, 0.2, 0.05, 0.26); },
        // a cinder breaking (CLASH): a dull crack and a rattle of grit, deeper for a bigger one (size: its radius, px)
        cinder(size = 40) { const k = clamp((size - 20) / 100, 0, 1); thud(170 - 70 * k, 0.4 + 0.14 * k, 0.14 + 0.1 * k); hiss(1600 - 700 * k, 0.3, 0.16 + 0.1 * k); crumbs(4, 1500, 0.2, 0.02, 0.16); },
        // the glitch (GLITCH): a gem jumps somewhere else: three quick square-wave blips, an old machine's
        // hiccup, a little lower for a bigger gem; never many at once
        glitch(tier = 0) {
            if (tooSoon('glitch', 0.06)) return;
            const f = Math.max(240, 800 - tier * 42);
            [1, 1.5, 0.75].forEach((m, i) => ring(f * jitter(m, 0.05), 0.075, 0.04, { type: 'square', at: i * 0.045 }));
        },
        // into the water (WATER): a splash and a bubble or two, deeper, longer and louder for a heavier gem and a harder fall
        splash(tier, impact = 1) { noiseOf('splash', 3, tier / 9, mix(-31, -23, clamp(tier / 9, 0, 1)) + dB(clamp(impact, 0.15, 1.2)), 0.08); },

        // Gem Mine (mine.js): a crate cracking (a knock), or breaking (a crisp crack and falling splinters)
        crate(broke) {
            if (broke) {
                sample(pick('crate_break_1', 'crate_break_2'), { gain: 0.6, rate: jitter(1, 0.08) });
                sample('crate_bits', { gain: 0.32, rate: jitter(1.05, 0.1), when: 0.06 });
                sample(pick('bubble_1', 'bubble_2', 'bubble_3'), { gain: 0.2, rate: jitter(1.3), when: 0.02 });
            } else sample('crate_hit', { gain: 0.5, rate: jitter(1.1, 0.06) });
        },
        stageClear() { sfx.levelUp(); say({ name: 'voice_congratulations', level: 4, rank: 7, when: 0.6, often: true }); },
        outOfDrops() { const { home, chord, tune } = harmony(0.1), m = over(home + 3, chord); glow(chord, home - 13, { loud: -28 }); note(m, { loud: -24, tune }); note(m - 2, { loud: -25, when: 0.2, tune }); }
    };
    // a run of n small bright notes up the chord, from now + when on
    function glitter(n, loud, when = 0) { const { home, chord, tune } = harmony(when); climb(chord, home + 11, n, (m, i) => note(m > TOP ? m - 12 : m, { loud: loud - 0.5 * i, when: when + i * 0.062, tune })); }

    // ---------- music: songs by Kevin MacLeod, one plays on repeat ----------
    // It breathes with the game. The song goes through a low-pass (`low`) that closes as a jar gets full (danger) and opens
    // again when it is saved, a brightness (`air`) that shines a little more in a long combo and most of all in Fever, and
    // its volume (`vol`), which steps back for a moment under a great merge or the narrator (dip). A new game in the
    // same page changes nothing about it: the song plays on.

    const MUSIC_VOLUME = 0.35, OPEN = 19000;

    const Music = (() => {
        let audio = null, loaded = -1, started = false;
        let low = null, air = null, vol = null;
        let danger = 0, shine = 0, dipTo = 1, dipUntil = 0, undip = 0, shineTimer = 0;
        // the song into the mix (once: from then on the element is heard only through it). Where that can't be, it plays by itself, with only its volume to change
        function wire() {
            if (vol || !ac || !audio) return;
            try {
                const src = ac.createMediaElementSource(audio);
                low = ac.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = OPEN; low.Q.value = 0.4;
                air = ac.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 2400; air.gain.value = 0;
                vol = ac.createGain(); vol.gain.value = 0;
                src.connect(low); low.connect(air); air.connect(vol); vol.connect(mixBus);
                audio.volume = 1;
            } catch (e) { vol = null; }
        }
        const level = () => MUSIC_VOLUME * (1 - 0.3 * danger) * (1 + 0.14 * shine);
        // brings everything to where it should be, in about `seconds`
        function settle(seconds = 0.3) {
            if (!audio) return;
            const t = ac ? ac.currentTime : 0, dipped = t < dipUntil;
            if (!vol) { audio.volume = clamp(level() * (dipped ? dipTo : 1), 0, 1); return; }
            vol.gain.cancelScheduledValues(t);
            vol.gain.setTargetAtTime(level() * (dipped ? dipTo : 1), t, dipped ? 0.05 : seconds / 3);
            if (dipped) vol.gain.setTargetAtTime(level(), dipUntil, 0.3);
            low.frequency.setTargetAtTime(OPEN * Math.pow(420 / OPEN, Math.pow(danger, 0.75)), t, seconds / 3);
            air.gain.setTargetAtTime(shine * 3.5, t, seconds / 3);
        }
        return {
            play() {
                if (prefs.music < 0) return;
                if (!audio) { audio = new Audio(); audio.loop = true; audio.volume = MUSIC_VOLUME; }
                wire();
                if (loaded !== prefs.music) { audio.src = `assets/music/${SONGS[prefs.music].file}.mp3`; loaded = prefs.music; if (vol) { vol.gain.cancelScheduledValues(0); vol.gain.value = 0; } }
                started = true;
                const p = audio.play();   // (blocked until the first tap; unlock() calls this again then)
                if (p) p.then(() => settle(1.2), () => {}); else settle(1.2);
            },
            pause() { if (audio) audio.pause(); },
            // where the song is, in seconds, while it plays (else -1)
            at() { return audio && started && !audio.paused && prefs.music >= 0 ? audio.currentTime : -1; },
            // the song steps back to `depth` of its volume for some seconds, then comes up again softly
            dip(depth, seconds) {
                if (!audio) return;
                const t = ac.currentTime;
                dipTo = t < dipUntil ? Math.min(dipTo, depth) : depth;
                dipUntil = Math.max(dipUntil, t + seconds);
                settle();
                if (!vol) { clearTimeout(undip); undip = setTimeout(() => settle(), (dipUntil - t) * 1000 + 60); }
            },
            // how full the jar is (0 to 1: the countdown): the song closes down, as if heard through a wall
            danger(k) { k = clamp(+k || 0, 0, 1); if (k === danger || (k > 0 && k < 1 && Math.abs(k - danger) < 0.03)) return; const open = k < danger; danger = k; settle(open ? 0.7 : 0.25); },
            // how well it goes (0 to 1): the song shines. It fades by itself when nothing more comes
            shine(k, seconds = 0.5) {
                clearTimeout(shineTimer);
                if (k > 0 && !fever) shineTimer = setTimeout(() => this.shine(0, 1.5), 6000);
                if (Math.abs(k - shine) < 0.02) return;
                shine = k; settle(seconds);
            },
            stop() { if (audio) { audio.pause(); audio.currentTime = 0; } }
        };
    })();

    // Play a game sound. With sound off (or before the first tap) nothing plays, but a callback
    // (the praise word on screen) still runs right away. Names it does not know are left alone.
    function play(name, ...args) {
        if (ac && prefs.sfx && sfx[name]) sfx[name](...args);
        else args.forEach(a => { if (typeof a === 'function') a(); });
    }

    // The beat (game.js BEAT): { period: how long a beat is, in ms; phase: how far into the beat we are, 0 to 1, as the
    // ear hears it; drawn: the same for a sound that sets off now, which takes a moment to reach the ear; music: whether
    // it is the song's }. With music playing it is the song's own beat, read off where the song is; without, a steady one.
    const OWN_BEAT = 600;
    const around = x => ((x % 1) + 1) % 1;
    function beat() {
        const at = Music.at();
        if (at > 0) {
            const song = SONGS[prefs.music], period = 60000 / song.bpm, on = (at - song.first) * 1000 / period;
            return { period, phase: around(on - ((ac && ac.outputLatency) || 0.04) * 1000 / period), drawn: around(on), music: true };
        }
        const phase = (performance.now() % OWN_BEAT) / OWN_BEAT;
        return { period: OWN_BEAT, phase, drawn: phase, music: false };
    }

    // ---------- what the game tells (onGame, game.js, which loads after this file) ----------
    function freshGame() {
        turn = 0; busy = 0; lastPop = 0; lastChord = -9; fever = false;
        for (const k in last) delete last[k];
        hushNarrator(); Music.shine(0, 0.8); Music.danger(0);
    }
    document.addEventListener('DOMContentLoaded', () => {
        if (typeof onGame !== 'function') return;
        onGame('merge', (tier, points, combo) => { if (!fever) Music.shine(clamp((combo - 3) / 8, 0, 0.7)); });
        onGame('comboBreak', () => { if (!fever) Music.shine(0, 1.5); });
        onGame('danger', k => Music.danger(k));
        onGame('saved', () => Music.danger(0));
        onGame('revive', () => Music.danger(0));
        onGame('fever', on => { fever = !!on; Music.shine(on ? 1 : 0, on ? 0.35 : 1.6); });
        onGame('gameOver', () => { fever = false; Music.danger(0); Music.shine(0, 1.5); });
        onGame('restart', freshGame);
    });

    function setSfx(on) { prefs.sfx = on; savePrefs(); if (sfxBus) sfxBus.gain.setTargetAtTime(on ? 1 : 0, ac.currentTime, 0.01); if (on) openWorkshop(); }
    // next song, and after the last one: off
    function nextMusic() {
        prefs.music = prefs.music + 1 >= SONGS.length ? -1 : prefs.music + 1;
        savePrefs();
        if (prefs.music < 0) Music.stop(); else Music.play();
    }
    const songTitle = () => prefs.music < 0 ? null : SONGS[prefs.music].title;

    function setVoice(on) { prefs.voice = on; savePrefs(); if (!on) hushNarrator(); }

    // ready: a promise of all the takes (for the tests)
    return { unlock, play, beat, setSfx, setVoice, nextMusic, songTitle, prefs: () => ({ ...prefs }), ready: () => Promise.resolve(openWorkshop()).then(() => takes) };
})();
