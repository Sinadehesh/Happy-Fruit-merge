// A recording studio for the game's sounds. Nobody can listen in a test, so this plays them, through the game's own
// mix, onto a tape in place of the speaker, and measures every one: its peak, how loud it is (LUFS, the loudest 0.4 s,
// and the same through a phone's little speaker), how soon it starts, its note, how much of it lies where the ear is
// sorest (2.5 to 5 kHz), how long it lasts, and whether it ends in silence. It draws each one too (time to the right,
// pitch upward, brighter is louder), because a picture shows a click or a shrill whistle at once.
//   node tools/tests/sound_lab.js                       every set
//   node tools/tests/sound_lab.js rocks neon --out=dir  these sets, the pictures (and with --wav the recordings) in dir
//   node tools/tests/sound_lab.js rocks --only=chain    only the sounds with that in their name
// sound_test.js uses the same studio for its checks.
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium, open } = require('./lib.js');
const RATE = 44100;

// Before the game loads: the audio context it asks for is a tape (an OfflineAudioContext) of so many seconds, and the
// music it plays is read from the file onto that tape, so the recording has the whole mix.
function studio([seconds, rate]) {
    const Tape = window.OfflineAudioContext, resume = Tape.prototype.resume;
    let song = null;
    window.AudioContext = window.webkitAudioContext = function () {
        if (window.tape) return window.tape;
        const tape = window.tape = new Tape(2, Math.ceil(seconds * rate), rate);
        tape.roll = () => resume.call(tape);
        tape.resume = tape.suspendAll = () => Promise.resolve();
        tape.createMediaElementSource = () => { const s = tape.createBufferSource(); s.buffer = song; s.loop = true; s.start(0, window.songFrom || 0); return s; };
        return tape;
    };
    window.Audio = class {   // stands in for the <audio> element of the music: only its clock
        constructor() { this.paused = true; this.volume = 1; this.from = 0; }
        play() { if (this.paused) { this.paused = false; this.t0 = (window.tape ? window.tape.currentTime : 0) - (window.songFrom || 0); } return Promise.resolve(); }
        pause() { this.paused = true; }
        addEventListener() {}
        get currentTime() { return this.paused ? this.from : window.tape.currentTime - this.t0; }
        set currentTime(v) { this.from = v; }
    };
    window.loadSong = async file => { const d = await (await fetch(`assets/music/${file}.mp3`)).arrayBuffer(); song = await new Tape(2, 1, rate).decodeAudioData(d); };
}

// the game with a tape of `seconds` in place of the speaker. audio: the sound settings; song, songFrom: the file of
// the song that plays and the second it starts from
async function openStudio(browser, skin, seconds, { audio = {}, song = null, songFrom = 0, path: where, query } = {}) {
    const taped = { newContext: async o => { const c = await browser.newContext(o); await c.addInitScript(studio, [seconds, RATE]); return c; } };
    const page = await open(taped, skin, { path: where, query, storage: { audio: { sfx: true, music: -1, voice: false, ...audio } } });
    await page.evaluate(async ([song, from, music, voice]) => {
        Runner.stop(runner);
        while (Sound.prefs().music !== music) Sound.nextMusic();   // (the fruit game keeps its settings under a name of its own)
        Sound.setVoice(voice);
        window.songFrom = from;
        if (song) await loadSong(song);
        Sound.unlock();
        if (Sound.ready) await Sound.ready();
        await new Promise(r => setTimeout(r, 600));   // (the recordings are decoded once the sound is unlocked)
    }, [song, songFrom, audio.music === undefined ? -1 : audio.music, !!audio.voice]);
    return page;
}

// Plays the cues, [{ at: seconds, play: [[name, ...], ...] or emit: [name, ...] }], and leaves the recording on the page
async function record(page, cues) {
    return page.evaluate(async cues => {
        const spent = [], step = 128 / tape.sampleRate, groups = new Map();
        for (const c of cues) { const at = Math.round(c.at / step) * step; groups.set(at, (groups.get(at) || []).concat(c)); }
        for (const [at, list] of groups) {
            const run = () => { for (const c of list) { const t = performance.now();
                for (const [what, list] of [[emitGame, c.emit], [Sound.play, c.play]]) for (const e of list || []) try { what(...e); } catch (err) { setTimeout(() => { throw new Error(`${e[0]}: ${err.message}`); }); }   // (the tape rolls on)
                spent.push(performance.now() - t); } };
            if (at === 0) run(); else tape.suspend(at).then(() => { run(); tape.roll(); });
        }
        window.take = await tape.startRendering();
        return spent;
    }, cues);
}

// On the page: everything there is to know about the piece of the recording from `at`, `len` seconds long
function measurer() {
    const rate = take.sampleRate, chans = [0, 1].map(c => take.getChannelData(Math.min(c, take.numberOfChannels - 1)));
    const db = v => v > 0 ? 20 * Math.log10(v) : -200;
    // loudness as broadcasters measure it (ITU-R BS.1770): two filters, then the mean square
    const biquad = (x, [b0, b1, b2, a1, a2]) => { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
    const shelf = (() => { const K = Math.tan(Math.PI * 1681.97445 / rate), Q = 0.70717524, V = Math.pow(10, 3.99984385 / 20), B = Math.pow(V, 0.49966677), a = 1 + K / Q + K * K;
        return [(V + B * K / Q + K * K) / a, 2 * (K * K - V) / a, (V - B * K / Q + K * K) / a, 2 * (K * K - 1) / a, (1 - K / Q + K * K) / a]; })();
    const pass = (f, Q) => { const K = Math.tan(Math.PI * f / rate), a = 1 + K / Q + K * K; return [1 / a, -2 / a, 1 / a, 2 * (K * K - 1) / a, (1 - K / Q + K * K) / a]; };
    const low = (() => { const K = Math.tan(Math.PI * 38.1354709 / rate), Q = 0.50032704, a = 1 + K / Q + K * K; return [1, -2, 1, 2 * (K * K - 1) / a, (1 - K / Q + K * K) / a]; })();
    const sums = filters => { const s = new Float64Array(chans[0].length + 1);
        const ys = chans.map(c => filters.reduce(biquad, c)); for (let i = 0; i < chans[0].length; i++) s[i + 1] = s[i] + ys[0][i] * ys[0][i] + ys[1][i] * ys[1][i]; return s; };
    const flat = sums([shelf, low]), phone = sums([pass(480, 0.7), pass(420, 0.7), shelf, low]);   // (a phone's speaker gives little below 500 Hz)
    const loudest = (s, a, b) => { const w = Math.round(rate * 0.4); let m = 0; for (let i = a; i + 64 <= b; i += 441) m = Math.max(m, s[Math.min(i + w, b)] - s[i]); return m > 0 ? -0.691 + 10 * Math.log10(m / w) : -200; };
    // a plain FFT (n a power of two)
    const fft = (re, im) => { const n = re.length;
        for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
        for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
            for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr;
                re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } } };
    const spectrum = (from, n, size = n) => { const re = new Float64Array(size), im = new Float64Array(size);
        for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n), k = from + i; re[i] = k >= 0 && k < chans[0].length ? (chans[0][k] + chans[1][k]) / 2 * w : 0; }
        fft(re, im); const m = new Float64Array(size / 2); for (let i = 0; i < size / 2; i++) m[i] = Math.hypot(re[i], im[i]) * 4 / n; return m; };
    const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const about = (at, len, from = 0.05) => {
        const a = Math.round(at * rate), b = Math.min(chans[0].length, Math.round((at + len - 0.006) * rate));
        let peak = 0, early = 0; const abs = i => Math.max(Math.abs(chans[0][i]), Math.abs(chans[1][i]));
        for (let i = a; i < b; i++) { const v = abs(i); if (v > peak) peak = v; if (i < a + rate * 0.2 && v > early) early = v; }
        let start = -1, half = -1, end = a;
        for (let i = a; i < b; i++) { const v = abs(i); if (start < 0 && v > early * 0.02) start = i; if (half < 0 && v >= early * 0.5) { half = i; break; } }
        for (let i = b - 1; i > a; i--) if (abs(i) > Math.max(0.0006, peak * 0.003)) { end = i; break; }
        let rest = 0; for (let i = b - Math.round(rate * 0.04); i < b; i++) rest = Math.max(rest, abs(i));
        // the strongest note, a moment after the strike
        const n = 8192, size = 32768, m = spectrum(a + Math.round(from * rate), n, size), hz = rate / size; let k = 0;
        for (let i = Math.ceil(90 / hz); i < 2600 / hz; i++) if (m[i] > m[k]) k = i;
        const l = Math.log(m[k - 1] + 1e-12), c = Math.log(m[k] + 1e-12), r = Math.log(m[k + 1] + 1e-12), f = (k + 0.5 * (l - r) / (l - 2 * c + r)) * hz;
        const midi = 69 + 12 * Math.log2(f / 440), near = Math.round(midi);
        // where the energy lies, over the whole sound
        let total = 0, sore = 0, centre = 0, top = 0, bass = 0;
        for (let i = a; i < b; i += 512) { const s = spectrum(i, 1024); for (let j = 1; j < 512; j++) { const e = s[j] * s[j], fr = j * rate / 1024; total += e; centre += e * fr; if (fr >= 2500 && fr < 5000) sore += e; if (fr >= 5000) top += e; if (fr < 200) bass += e; } }
        const share = e => +(10 * Math.log10((e + 1e-20) / (total + 1e-20))).toFixed(1);
        return { peak: +db(peak).toFixed(1), loud: +loudest(flat, a, b).toFixed(1), phone: +loudest(phone, a, b).toFixed(1), start: start < 0 ? NaN : +((start - a) / rate * 1000).toFixed(1), rise: half < 0 ? NaN : +((half - a) / rate * 1000).toFixed(1),
            hz: Math.round(f) || 0, midi: +midi.toFixed(2), note: midi > 0 ? `${NAMES[((near % 12) + 12) % 12]}${Math.floor(near / 12) - 1}` : '-', cents: Math.round((midi - near) * 100) || 0, sore: share(sore), top: share(top), bass: share(bass), centre: Math.round(centre / (total + 1e-20)), lasts: +((end - a) / rate).toFixed(2), rest: +db(rest).toFixed(0) };
    };
    // a picture of a piece: time to the right (`wide` seconds), 50 Hz to 16 kHz upward, brighter is louder; its loudness below
    const picture = (g, x, y, w, h, at, wide, label) => {
        const img = g.createImageData(w, h), cols = [];
        for (let c = 0; c < w; c++) cols.push(spectrum(Math.round((at + wide * c / w) * rate) - 512, 1024, 4096));
        for (let c = 0; c < w; c++) for (let r = 0; r < h; r++) {
            const f = 50 * Math.pow(320, 1 - r / (h - 1)), i = f * 4096 / rate, j = Math.floor(i), v = cols[c][j] + (cols[c][Math.min(2047, j + 1)] - cols[c][j]) * (i - j);
            const k = Math.max(0, Math.min(1, (db(v) + 84) / 66)), p = (r * w + c) * 4;
            img.data[p] = 255 * Math.min(1, k * 1.7); img.data[p + 1] = 255 * Math.max(0, k * 1.6 - 0.55); img.data[p + 2] = 255 * Math.min(1, k < 0.45 ? 0.1 + k * 1.2 : Math.max(0.2, 0.64 - (k - 0.45) * 1.6) + Math.max(0, k - 0.8) * 3); img.data[p + 3] = 255;
        }
        g.putImageData(img, x, y);
        g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 1; g.beginPath();
        for (const f of [100, 500, 1000, 2500, 5000]) { const r = y + (1 - Math.log(f / 50) / Math.log(320)) * (h - 1); g.moveTo(x, r); g.lineTo(x + (f === 1000 ? 14 : 7), r); }
        g.stroke();
        const lh = 22; g.fillStyle = '#111'; g.fillRect(x, y + h, w, lh); g.fillStyle = '#7fd';
        for (let c = 0; c < w; c++) { let m = 0; const a = Math.round((at + wide * c / w) * rate), b = a + Math.ceil(wide / w * rate); for (let i = a; i < b && i < chans[0].length; i += 3) m = Math.max(m, Math.abs(chans[0][i])); g.fillRect(x + c, y + h + lh * (1 - Math.min(1, Math.sqrt(m))), 1, lh * Math.min(1, Math.sqrt(m))); }
        g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.fillText(label, x + 3, y + h + lh + 13);
    };
    return { about, picture, chans, rate };
}
const measure = (page, pieces) => page.evaluate(([src, pieces]) => { const lab = window.lab = (0, eval)(`(${src})`)(); return pieces.map(p => ({ ...p, ...lab.about(p.at, p.len, p.from) })); }, [measurer.toString(), pieces]);
const draw = (page, pieces, { cols = 6, w = 230, h = 150, wide = 1.4 } = {}) => page.evaluate(([pieces, cols, w, h, wide]) => {
    const c = document.createElement('canvas'), ph = h + 44; c.width = cols * (w + 8) + 8; c.height = Math.ceil(pieces.length / cols) * ph + 6;
    const g = c.getContext('2d'); g.fillStyle = '#2a2a33'; g.fillRect(0, 0, c.width, c.height);
    pieces.forEach((p, i) => lab.picture(g, 8 + i % cols * (w + 8), 6 + Math.floor(i / cols) * ph, w, h, p.at, Math.min(p.wide || wide, p.len), p.label));
    return c.toDataURL('image/png').split(',')[1];
}, [pieces, cols, w, h, wide]).then(b => Buffer.from(b, 'base64'));
// the recording (or a piece of it) as a .wav file
const wav = async (page, at = 0, len = 1e9) => {
    const b = Buffer.from(await page.evaluate(([at, len]) => { const r = take.sampleRate, a = Math.round(at * r), n = Math.min(take.length - a, Math.round(len * r)), v = new DataView(new ArrayBuffer(44 + n * 4));
        const s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, r, true); v.setUint32(28, r * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 4, true);
        for (let c = 0; c < 2; c++) { const d = take.getChannelData(c); for (let i = 0; i < n; i++) v.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, d[a + i])) * 32767, true); }
        const u = new Uint8Array(v.buffer); let out = ''; for (let i = 0; i < u.length; i += 32768) out += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(out); }, [at, len]), 'base64');
    return b;
};

// what is recorded of a set: [label, seconds, [sounds that come together], how long after them the next set of sounds...]
const one = (label, len, ...play) => ({ label, len, play });
const merge = (tier, combo = 1) => [['pop', tier, combo], ...(combo >= 2 ? [['combo', combo - 2]] : [])];
const SHEET = [
    one('drop 1', 0.8, ['drop', 0]), one('drop 5', 0.8, ['drop', 4]),
    ...[[1, 1], [3, 1], [5, 1], [8, 1], [3, 0.3]].map(([l, k]) => one(`land ${l}${k < 1 ? ' soft' : ''}`, 1.2, ['land', l - 1, k])),
    ...[2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(l => ({ label: `merge to ${l}`, len: l > 6 ? 4.2 : 2.6, play: merge(l - 1, 1), ordinary: l <= 6 })),
    ...[2, 3, 4, 5, 6, 8, 10, 12, 15, 18].map(n => ({ label: `chain step ${n}`, len: 2.8, play: merge(2, n), chain: n })),
    ...['danger 0.2', 'danger 0.9', 'saved', 'comboLost', 'multiplier 3', 'bigMerge 7', 'bigMerge 10', 'discover', 'finale 3', 'finale 9', 'countUp 0.1', 'countUp 0.9', 'whoosh', 'start', 'gameOver',
        'feverStart', 'feverEnd', 'rainbow', 'rainbowMerge 4', 'rainbowMerge 9', 'mission', 'missionSet', 'levelUp', 'claim', 'star 2', 'tap', 'newBest', 'praise 1', 'maxMerge']
        .map(s => { const [n, a] = s.split(' '); return one(s, /bigMerge|discover|maxMerge|levelUp|gameOver|feverStart|rainbowMerge|missionSet|finale 9/.test(s) ? 4.4 : 2.6, n === 'finale' ? [n, +a, 10] : a === undefined ? [n] : [n, +a]); })
];
function layOut(sheet, lead = 0.2) { let at = lead; const pieces = sheet.map(s => { const p = { ...s, at: Math.round(at * RATE / 128) * 128 / RATE }; at += s.len; return p; }); return { pieces, seconds: at + 0.5 }; }

module.exports = { openStudio, record, measure, measurer, draw, wav, layOut, merge, one, SHEET, RATE };

if (require.main === module) (async () => {
    const args = process.argv.slice(2), opt = k => { const a = args.find(a => a.startsWith(`--${k}`)); return a && (a.split('=')[1] || true); };
    const out = opt('out') || fs.mkdtempSync(path.join(os.tmpdir(), 'sound-')); fs.mkdirSync(out, { recursive: true });
    const sets = args.filter(a => !a.startsWith('--')), all = ['rocks', 'crystal', 'ocean', 'royal', 'cosmic', 'volcano', 'pixel', 'odd', 'cyber', 'neon', 'pets', 'atoms'];
    const browser = await chromium.launch(), only = opt('only');
    for (const set of sets.length ? sets : all) {
        const { pieces, seconds } = layOut(SHEET.filter(s => !only || s.label.includes(only)));
        const page = await openStudio(browser, set === 'fruit' ? 'rocks' : set, seconds, { path: set === 'fruit' ? '/' : undefined });
        await record(page, pieces);
        const rows = await measure(page, pieces);
        console.log(`\n${set.padEnd(16)}   peak   loud  phone | start  rise ms | note      cents | 2.5-5k   >5k  <200 | centre Hz  lasts  rest dB`);
        for (const r of rows) console.log(r.label.padEnd(16), String(r.peak).padStart(6), String(r.loud).padStart(6), String(r.phone).padStart(6), '|', String(r.start).padStart(5), String(r.rise).padStart(6), '  |', `${r.note} ${r.hz}`.padEnd(9), String(r.cents).padStart(4), ' |', String(r.sore).padStart(6), String(r.top).padStart(5), String(r.bass).padStart(5), '|', String(r.centre).padStart(6), String(r.lasts).padStart(9), String(r.rest).padStart(7));
        fs.writeFileSync(path.join(out, `${set}.png`), await draw(page, pieces));
        if (opt('wav')) fs.writeFileSync(path.join(out, `${set}.wav`), await wav(page));
        if (page.errs.length) console.log('ERRORS', page.errs.join(' | '));
        await page.context().close();
    }
    console.log(`\npictures: ${out}`);
    await browser.close();
})();
