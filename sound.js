// --- SOUND ---
// Recorded sound effects (assets/sfx, CC0: Kenney + OpenGameArt pops, see assets/sfx/CREDITS.txt),
// narrator voice lines (assets/voice, see assets/voice/CREDITS.txt), and background songs by Kevin MacLeod
// (assets/music, CC BY 4.0, credited in the settings and assets/music/CREDITS.txt).
// Sound can be switched off and the song picked (or switched off) in the settings; the choice is remembered.

const Sound = (() => {
    const KEY = `${GAME.id}.audio`;
    // music = index into SONGS, or -1 for off
    let prefs = { sfx: true, music: 0, voice: true };
    try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(KEY)) }; } catch (e) {}
    if (typeof prefs.music !== 'number') prefs.music = prefs.music === false ? -1 : 0;   // older saves stored true/false
    const savePrefs = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) {} };

    // ---------- recordings ----------

    const SAMPLES = ['drop', 'land', 'pop_1', 'pop_2', 'pop_3', 'pop_4', 'pop_5', 'pop_6', 'bubble_1', 'bubble_2', 'bubble_3',
        'bubble_big', 'chime', 'praise', 'fanfare', 'gameover', 'tap',
        ...(GAME.mine ? ['crate_break_1', 'crate_break_2', 'crate_bits', 'crate_hit'] : [])]   // Gem Mine crates
        .map(n => [n, `assets/sfx/${n}.wav`]);
    // The narrator (assets/voice): the combo words in ladder order, matching the words on screen,
    // plus the lines for the biggest item, a new best and game over.
    const PRAISE_VOICES = GAME.praise;   // config.js
    PRAISE_VOICES.forEach(n => SAMPLES.push([`praise_${n}`, `assets/voice/${n}.mp3`]));
    ['congratulations', 'new_highscore', 'game_over'].forEach(n => SAMPLES.push([`voice_${n}`, `assets/voice/${n}.mp3`]));

    // download everything now; decode once audio is unlocked
    const raw = {}, buffers = {};
    SAMPLES.forEach(([name, url]) => {
        raw[name] = fetch(url).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
    });
    function decodeAll() {
        SAMPLES.forEach(([name]) => raw[name].then(data => {
            if (!data || buffers[name]) return;
            ac.decodeAudioData(data.slice(0), b => { buffers[name] = b; }, () => {});
        }));
    }

    let ac = null, sfxBus = null;

    // Start audio on the first tap (browsers block sound until then)
    function unlock() {
        if (!ac) {
            try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
            sfxBus = ac.createGain(); sfxBus.gain.value = prefs.sfx ? 1 : 0;
            sfxBus.connect(ac.destination);
            decodeAll();
        }
        if (ac.state === 'suspended') ac.resume();
        Music.play();
    }
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) { if (ac) ac.suspend(); Music.pause(); }
        else { if (ac) ac.resume(); Music.play(); }
    });

    // play a recording; rate < 1 is lower and slower, > 1 higher and quicker
    function sample(name, { gain = 1, rate = 1, when = 0, out = sfxBus } = {}) {
        const b = buffers[name];
        if (!ac || !b) return;
        const src = ac.createBufferSource(), g = ac.createGain();
        src.buffer = b; src.playbackRate.value = rate; g.gain.value = gain;
        src.connect(g); g.connect(out);
        src.start(ac.currentTime + when);
    }
    // A deep body under a landing: a tone that falls in pitch as it fades, through a soft low-pass. Phone
    // speakers can't play the lowest part, so it is a triangle wave: its overtones carry the weight up to
    // where a small speaker plays it.
    function thump(freq, dur, gain) {
        const t = ac.currentTime, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(freq, t);
        o.frequency.exponentialRampToValueAtTime(Math.max(28, freq * 0.45), t + dur);
        f.type = 'lowpass'; f.frequency.value = freq * 3.5; f.Q.value = 0.7;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(f); f.connect(g); g.connect(sfxBus);
        o.start(t); o.stop(t + dur + 0.03);
    }
    // the grit of stone on stone: a short burst of noise, darker and longer for heavier gems
    let noise = null;
    function noiseBuffer() {
        if (!noise) {
            noise = ac.createBuffer(1, Math.round(ac.sampleRate * 0.5), ac.sampleRate);
            const d = noise.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        return noise;
    }
    function grit(cutoff, dur, gain) {
        const t = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
        src.buffer = noiseBuffer();
        f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 0.9;
        g.gain.setValueAtTime(gain, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f); f.connect(g); g.connect(sfxBus);
        src.start(t, Math.random() * 0.4); src.stop(t + dur + 0.02);
    }
    // Water (game.js WATER). wash: the rush of a splash, a burst of noise through a band that falls in pitch;
    // bloop: the round little note of the air a gem takes under with it, rising as it fades.
    function wash(freq, dur, gain) {
        const t = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
        src.buffer = noiseBuffer();
        f.type = 'bandpass'; f.Q.value = 0.8;
        f.frequency.setValueAtTime(freq, t);
        f.frequency.exponentialRampToValueAtTime(freq * 0.35, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f); f.connect(g); g.connect(sfxBus);
        src.start(t, Math.random() * 0.25); src.stop(t + dur + 0.02);
    }
    function bloop(freq, dur, gain, when = 0) {
        const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(freq, t);
        o.frequency.exponentialRampToValueAtTime(freq * 1.9, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(sfxBus);
        o.start(t); o.stop(t + dur + 0.03);
    }
    // The volcano (game.js LAVA BOMB). growl: a long low roar of noise that swells and dies away; crackle: one
    // short bright snap of it, a moment from now.
    function growl(dur, gain) {
        const t = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
        src.buffer = noiseBuffer(); src.loop = true;
        f.type = 'lowpass'; f.Q.value = 0.6;
        f.frequency.setValueAtTime(140, t);
        f.frequency.linearRampToValueAtTime(420, t + dur * 0.4);
        f.frequency.exponentialRampToValueAtTime(90, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.38);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f); f.connect(g); g.connect(sfxBus);
        src.start(t); src.stop(t + dur + 0.05);
    }
    function crackle(when, gain) {
        const t = ac.currentTime + when, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
        src.buffer = noiseBuffer();
        f.type = 'highpass'; f.frequency.value = 2200 + Math.random() * 1800;
        g.gain.setValueAtTime(gain, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
        src.connect(f); f.connect(g); g.connect(sfxBus);
        src.start(t, Math.random() * 0.4); src.stop(t + 0.07);
    }
    const pick = (...names) => names[Math.floor(Math.random() * names.length)];
    const jitter = (r, amount = 0.04) => r * (1 + (Math.random() * 2 - 1) * amount);   // so repeats don't sound identical
    const semitones = n => Math.pow(2, n / 12);
    const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];   // combo chime climbs a pentatonic scale

    // ---------- narrator: one line at a time ----------
    // He never talks over himself. A line that comes in while he is talking waits until he is done.
    // If more lines come in meanwhile, only the most important one waits (game over, then
    // congratulations, then new high score, then the higher combo word; the newest on a tie) and the
    // others are dropped. Each line's word, sparkle and buzz (onStart) happen when its voice starts,
    // so the screen always matches what he says.
    const GAP = 0.12;          // short breath between two lines, seconds
    let talkingUntil = 0, queued = null, queueTimer = 0;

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
        sample(line.name, { gain: 1 + level * 0.08, when: delay, out: warm });
        if (line.extra) line.extra(delay);
        Music.duck(delay + b.duration);
        // the word shows with the event (a line that waited shows when he starts it)
        const show = Math.max(0, delay - (line.when || 0)) * 1000;
        if (line.onStart) { if (show < 20) line.onStart(); else setTimeout(line.onStart, show); }
    }
    const praiseName = level => `praise_${PRAISE_VOICES[Math.min(level, PRAISE_VOICES.length - 1)]}`;

    // ---------- game sounds ----------

    const sfx = {
        // letting a gem go: a light high click for a small gem, a lower one for a heavier gem
        drop(tier = 0) { sample('drop', { gain: 0.26 + tier * 0.03, rate: jitter(Math.max(0.7, 1.32 - tier * 0.07)) }); },
        // landing: every level up is deeper, longer and louder (it is heavier), and a harder landing is louder.
        // impact is 1 for a gem dropped from the top onto the floor, less for a short fall or a gentle touch.
        land(tier, impact = 1) {
            const k = Math.max(0.12, Math.min(1.2, impact));
            sample('land', { gain: (0.16 + tier * 0.045) * k, rate: jitter(Math.max(0.5, 1.42 - tier * 0.08), 0.03) });
            thump(200 - tier * 12, 0.06 + tier * 0.022, (0.05 + tier * 0.032) * k);
            if (tier >= 2) grit(Math.max(700, 2600 - tier * 170), 0.035 + tier * 0.006, (0.025 + tier * 0.011) * k);
        },
        // a pet hopping to the finger (game.js CALL): a tiny rising pip, lower for a bigger pet, never many at once
        hop(tier = 0) {
            const now = ac.currentTime;
            if (now - (sfx.hop.last || 0) < 0.09) return;
            sfx.hop.last = now;
            bloop(Math.max(260, 640 - tier * 70), 0.06, 0.035);
        },
        // a rubber gem bouncing (game.js RUBBER): a boing, a note that dips and comes back up, lower for a bigger gem
        // and louder for a harder bounce; never many at once
        boing(tier = 0, impact = 1) {
            const now = ac.currentTime;
            if (now - (sfx.boing.last || 0) < 0.05) return;
            sfx.boing.last = now;
            const k = Math.max(0.15, Math.min(1.2, impact)), f = jitter(Math.max(150, 520 - tier * 34), 0.05);
            const o = ac.createOscillator(), g = ac.createGain();
            o.type = 'triangle';
            o.frequency.setValueAtTime(f, now);
            o.frequency.exponentialRampToValueAtTime(f * 0.55, now + 0.05);
            o.frequency.exponentialRampToValueAtTime(f * 0.95, now + 0.17);
            g.gain.setValueAtTime(0.0001, now);
            g.gain.exponentialRampToValueAtTime(0.11 * k + 0.01 * tier, now + 0.01);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22 + tier * 0.012);
            o.connect(g); g.connect(sfxBus);
            o.start(now); o.stop(now + 0.3 + tier * 0.012);
        },
        // the beat (game.js BEAT). kick: the soft drum that marks it when no music plays. beatHit: a gem let go on
        // the beat (a bright double note), or the merge it then makes (strong: higher, with a sparkle)
        kick() { thump(118, 0.11, 0.13); },
        beatHit(strong) {
            sample('chime', { gain: 0.3, rate: semitones(strong ? 19 : 12) });
            sample('chime', { gain: 0.24, rate: semitones(strong ? 24 : 19), when: 0.07 });
            if (strong) sample('praise', { gain: 0.16, rate: semitones(7), when: 0.03 });
        },
        // the seats (game.js THE SWIRL). seat: an item takes one, a soft tick that climbs as the jar fills (full: 0 to
        // 1); lastSeat: none is left, two falling notes over a low thud; count: the countdown when there are too many
        // (n: 3, 2, 1, the last one higher); saved: back down in time, a rising chord; found: a level made for the
        // first time ever
        seat(full) { sample('tap', { gain: 0.3 + 0.25 * full, rate: semitones(-4 + Math.round(full * 12)) }); },
        lastSeat() {
            sample('chime', { gain: 0.3, rate: semitones(-3) });
            sample('chime', { gain: 0.3, rate: semitones(-8), when: 0.14 });
            thump(140, 0.22, 0.2);
        },
        count(n) { thump(n === 1 ? 230 : 170, 0.17, 0.32); sample('tap', { gain: 0.55, rate: semitones(n === 1 ? 7 : 0) }); },
        saved() { [0, 4, 7, 12].forEach((st, i) => sample('chime', { gain: 0.3, rate: semitones(st), when: i * 0.06 })); },
        found() {
            sample('fanfare', { gain: 0.4 });
            [12, 16, 19].forEach((st, i) => sample('chime', { gain: 0.24, rate: semitones(st), when: 0.12 + i * 0.08 }));
        },
        // let go off the beat (game.js BEAT): the jar goes out of tune: two low notes a semitone apart, sliding down
        offBeat() {
            const now = ac.currentTime;
            [196, 207.65].forEach(f => {
                const o = ac.createOscillator(), g = ac.createGain();
                o.type = 'sawtooth';
                o.frequency.setValueAtTime(f, now);
                o.frequency.exponentialRampToValueAtTime(f * 0.8, now + 0.22);
                g.gain.setValueAtTime(0.0001, now);
                g.gain.exponentialRampToValueAtTime(0.05, now + 0.015);
                g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
                o.connect(g); g.connect(sfxBus);
                o.start(now); o.stop(now + 0.26);
            });
        },
        // a spark running along a chain of gems (game.js WIRES): a short electric fizz, never many at once
        zap() {
            const now = ac.currentTime;
            if (now - (sfx.zap.last || 0) < 0.07) return;
            sfx.zap.last = now;
            wash(3800, 0.16, 0.11);
            for (let i = 0; i < 3; i++) crackle(i * 0.035 + Math.random() * 0.02, 0.13 - i * 0.03);
        },
        // the blast of a merge (game.js WAVE): a deep thud, a crack of breaking glass with its splinters and a glassy
        // ring, deeper and louder for a bigger gem
        shatter(tier = 1) {
            thump(170 - tier * 9, 0.2 + tier * 0.02, 0.2 + tier * 0.035);
            grit(Math.max(1500, 4200 - tier * 260), 0.12 + tier * 0.012, 0.1 + tier * 0.014);
            crackle(0, 0.24 + tier * 0.015);
            crackle(0.03 + Math.random() * 0.02, 0.16);
            crackle(0.08 + Math.random() * 0.03, 0.1);
            sample('chime', { gain: 0.18 + tier * 0.012, rate: jitter(semitones(19 - tier * 1.5), 0.02) });
        },
        // the lava bomb (game.js LAVA BOMB). Ready: a short growl of the volcano and two low chimes. Going off: a
        // deep boom, a burst of grit, a thick bubble and crackles.
        bombReady() {
            growl(0.7, 0.3);
            sample('chime', { gain: 0.28, rate: semitones(-5), when: 0.12 });
            sample('chime', { gain: 0.28, rate: semitones(2), when: 0.26 });
        },
        boom() {
            thump(96, 0.6, 0.75);
            grit(1100, 0.3, 0.4);
            sample('bubble_big', { gain: 0.45, rate: 0.55 });
            for (let i = 0; i < 6; i++) crackle(0.08 + i * 0.09 + Math.random() * 0.05, 0.15 - i * 0.018);
        },
        // a stone melts into the lava (game.js HEAT): a hiss and a thick bubble, deeper for a bigger stone
        melt(tier = 0) {
            wash(Math.max(1200, 3000 - tier * 220), 0.32 + tier * 0.03, 0.14 + tier * 0.012);
            bloop(Math.max(90, 300 - tier * 24), 0.12 + tier * 0.012, 0.1 + tier * 0.012, 0.05);
            crackle(0.03, 0.1);
        },
        // the volcano is calmed (game.js LAVA): the lava sinks with a long hiss of steam, and two soft notes
        calm() {
            wash(2600, 0.7, 0.16);
            sample('chime', { gain: 0.24, rate: semitones(-3) });
            sample('chime', { gain: 0.22, rate: semitones(4), when: 0.16 });
        },
        // fire and stone (game.js CLASH): two gems burn each other up: a low thud, a hiss and crackles, deeper for a bigger gem
        clash(tier = 5) {
            thump(150 - tier * 6, 0.22 + tier * 0.012, 0.3 + tier * 0.02);
            wash(2200, 0.3, 0.16);
            grit(1300, 0.18, 0.2);
            for (let i = 0; i < 3; i++) crackle(0.05 + i * 0.07 + Math.random() * 0.03, 0.14 - i * 0.03);
        },
        // a cinder breaking (game.js CLASH): a dull crack and a rattle of grit, deeper for a bigger one (size: its radius, px)
        cinder(size = 40) {
            const k = Math.max(0, Math.min(1, (size - 20) / 100));
            thump(170 - 70 * k, 0.12 + 0.1 * k, 0.26 + 0.14 * k);
            grit(1700 - 700 * k, 0.16 + 0.1 * k, 0.24);
            crackle(0.02, 0.16); crackle(0.07 + Math.random() * 0.03, 0.1);
        },
        // the glitch (game.js GLITCH): a gem jumps somewhere else: three quick square-wave blips, an old machine's
        // hiccup, a little lower for a bigger gem; never many at once
        glitch(tier = 0) {
            const now = ac.currentTime;
            if (now - (sfx.glitch.last || 0) < 0.06) return;
            sfx.glitch.last = now;
            const base = Math.max(260, 880 - tier * 45);
            [1, 1.5, 0.75].forEach((m, i) => {
                const o = ac.createOscillator(), g = ac.createGain(), at = now + i * 0.045;
                o.type = 'square';
                o.frequency.setValueAtTime(base * m * (0.94 + Math.random() * 0.12), at);
                g.gain.setValueAtTime(0.0001, at);
                g.gain.exponentialRampToValueAtTime(0.05, at + 0.004);
                g.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
                o.connect(g); g.connect(sfxBus);
                o.start(at); o.stop(at + 0.05);
            });
        },
        // into the water: a splash and a bloop or two, deeper, longer and louder for a heavier gem and a harder fall
        splash(tier, impact = 1) {
            const k = Math.max(0.15, Math.min(1.2, impact));
            wash(Math.max(900, 3400 - tier * 230), 0.17 + tier * 0.024, (0.09 + tier * 0.016) * k);
            bloop(Math.max(130, 430 - tier * 27), 0.08 + tier * 0.009, (0.07 + tier * 0.013) * k, 0.03);
            if (tier >= 2) bloop(Math.max(170, 560 - tier * 30), 0.06 + tier * 0.006, (0.04 + tier * 0.007) * k, 0.11 + Math.random() * 0.05);
        },
        // merging: a mouth pop plus a bubble, lower for bigger items; big ones get a deep bubble
        pop(tier) {
            const r = Math.max(0.6, 1.25 - tier * 0.06);
            sample(pick('pop_1', 'pop_2', 'pop_3', 'pop_4', 'pop_5', 'pop_6'), { gain: 0.7, rate: jitter(r) });
            if (tier >= 5) sample('bubble_big', { gain: 0.55, rate: jitter(Math.max(0.7, 1.15 - (tier - 5) * 0.06)) });
            else sample(pick('bubble_1', 'bubble_2', 'bubble_3'), { gain: 0.45, rate: jitter(r * 1.05), when: 0.015 });
        },
        // each step of a combo: a glassy chime, one note higher each time
        combo(step) { sample('chime', { gain: 0.4, rate: semitones(PENTA[Math.min(step, PENTA.length - 1)]) }); },
        // praise word (SWEET! ... INCREDIBLE!) with a soft sparkle under it; onStart shows the word
        praise(level, onStart) {
            const strength = GAME.strength(level);
            say({ name: praiseName(level), level: strength, rank: level, onStart, often: true,
                extra: d => sample('praise', { gain: 0.3, rate: semitones(strength), when: d }) });
        },
        // biggest item made: fanfare right away, then CONGRATULATIONS!
        maxMerge(onStart) { sample('fanfare', { gain: 0.45 }); say({ name: 'voice_congratulations', level: 4, rank: 7, when: 0.25, onStart }); },
        newBest() {
            say({ name: 'voice_new_highscore', level: 2, rank: 6,
                extra: d => sample('praise', { gain: 0.3, rate: semitones(7), when: d + 1.8 }) });
        },
        gameOver() { sample('gameover', { gain: 0.45 }); say({ name: 'voice_game_over', level: 0, rank: 9, when: 0.3, often: true }); },
        tap() { sample('tap', { gain: 0.35 }); },
        // levels, quests and Gem Rush (meta.js): soft fanfares and rising glassy chimes
        levelUp() {
            sample('fanfare', { gain: 0.38 });
            [0, 4, 7, 12].forEach((n, i) => sample('chime', { gain: 0.28, rate: semitones(n + 12), when: 0.32 + i * 0.09 }));
        },
        claim() { [0, 4, 7, 12, 16].forEach((n, i) => sample('chime', { gain: 0.26, rate: semitones(n + 7), when: i * 0.07 })); },
        star(i) { sample('chime', { gain: 0.38, rate: semitones([12, 16, 19][i] || 12) }); sample('praise', { gain: 0.22, rate: semitones(i * 2) }); },
        tick(urgent) { sample('tap', { gain: urgent ? 0.4 : 0.22, rate: urgent ? 1.55 : 1.25 }); },
        // Gem Mine (mine.js): a crate cracking (a knock), or breaking (a crisp crack and falling splinters)
        crate(broke) {
            if (broke) {
                sample(pick('crate_break_1', 'crate_break_2'), { gain: 0.6, rate: jitter(1, 0.08) });
                sample('crate_bits', { gain: 0.32, rate: jitter(1.05, 0.1), when: 0.06 });
                sample(pick('bubble_1', 'bubble_2', 'bubble_3'), { gain: 0.2, rate: jitter(1.3), when: 0.02 });
            } else sample('crate_hit', { gain: 0.5, rate: jitter(1.1, 0.06) });
        },
        stageClear() {
            sample('fanfare', { gain: 0.45 });
            [0, 4, 7, 12, 16].forEach((n, i) => sample('chime', { gain: 0.28, rate: semitones(n + 12), when: 0.3 + i * 0.08 }));
            say({ name: 'voice_congratulations', level: 4, rank: 7, when: 0.4, often: true });
        },
        outOfDrops() { sample('gameover', { gain: 0.3, rate: 1.12 }); },
        fill(k) { sample('chime', { gain: 0.12, rate: semitones(PENTA[Math.min(k, PENTA.length - 1)] + 12) }); }
    };

    // ---------- music: songs by Kevin MacLeod, one plays on repeat ----------

    // (bpm: the song's beats a minute, first: when its first beat falls, in seconds; measured from the recordings,
    // for the beat that game.js BEAT plays to)
    const SONGS = [
        { title: 'Carefree', file: 'carefree', bpm: 96, first: 0 },
        { title: 'Easy Lemon', file: 'easy_lemon', bpm: 82, first: 0 },
        { title: 'Wallpaper', file: 'wallpaper', bpm: 93, first: 0 },
        { title: 'Monkeys Spinning Monkeys', file: 'monkeys_spinning_monkeys', bpm: 72, first: 0.616 }
    ];
    const MUSIC_VOLUME = 0.35;

    const Music = (() => {
        let audio = null, loaded = -1, started = false;
        return {
            play() {
                if (prefs.music < 0) return;
                if (!audio) { audio = new Audio(); audio.loop = true; audio.volume = MUSIC_VOLUME; }
                if (loaded !== prefs.music) { audio.src = `assets/music/${SONGS[prefs.music].file}.mp3`; loaded = prefs.music; }
                started = true;
                audio.play().catch(() => {});   // blocked until the first tap; unlock() calls this again then
            },
            pause() { if (audio) audio.pause(); },
            // where the song is, in seconds, while it plays (else -1)
            at() { return audio && started && !audio.paused && prefs.music >= 0 ? audio.currentTime : -1; },
            // dip the song for a few seconds so the narrator is clear
            duck(seconds) {
                if (!audio) return;
                clearTimeout(this.unduck);
                audio.volume = MUSIC_VOLUME * 0.4;
                this.unduck = setTimeout(() => { audio.volume = MUSIC_VOLUME; }, (seconds + 0.25) * 1000);
            },
            stop() { if (audio) { audio.pause(); audio.currentTime = 0; } }
        };
    })();

    // Play a game sound. With sound off (or before the first tap) nothing plays, but a callback
    // (the praise word on screen) still runs right away.
    function play(name, ...args) {
        if (ac && prefs.sfx && sfx[name]) sfx[name](...args);
        else args.forEach(a => { if (typeof a === 'function') a(); });
    }

    // The beat (game.js BEAT): { period: how long a beat is, in ms; phase: how far into the beat we are, 0 to 1;
    // music: whether it is the song's }. With music playing it is the song's own beat, read off where the song is
    // (less the moment the sound takes to reach the ear); without, a steady beat of its own.
    const OWN_BEAT = 600;
    function beat() {
        const at = Music.at();
        if (at > 0) {
            const song = SONGS[prefs.music], period = 60000 / song.bpm;
            const heard = at - song.first - ((ac && ac.outputLatency) || 0.04);
            return { period, phase: (((heard * 1000 / period) % 1) + 1) % 1, music: true };
        }
        return { period: OWN_BEAT, phase: (performance.now() % OWN_BEAT) / OWN_BEAT, music: false };
    }

    function setSfx(on) { prefs.sfx = on; savePrefs(); if (sfxBus) sfxBus.gain.value = on ? 1 : 0; }
    // next song, and after the last one: off
    function nextMusic() {
        prefs.music = prefs.music + 1 >= SONGS.length ? -1 : prefs.music + 1;
        savePrefs();
        if (prefs.music < 0) Music.stop(); else Music.play();
    }
    const songTitle = () => prefs.music < 0 ? null : SONGS[prefs.music].title;

    function setVoice(on) { prefs.voice = on; savePrefs(); }

    return { unlock, play, beat, setSfx, setVoice, nextMusic, songTitle, prefs: () => ({ ...prefs }) };
})();
