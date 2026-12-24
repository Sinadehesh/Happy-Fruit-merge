// Every test in this folder at the same time (the smoke test in four parts), a few browsers at once.
//   node tools/tests/run_all.js            (the game served at BASE, default http://localhost:8765)
//   node tools/tests/run_all.js smoke      only the tests with that in their name
// Prints what failed and one line for each test. AT_ONCE: how many browsers at the same time (default 4);
// SLOT: a program that waits for a free place before it runs a command, for a machine that is shared.
const { spawn } = require('child_process'), fs = require('fs'), path = require('path');
const AT_ONCE = +(process.env.AT_ONCE || 4), only = process.argv[2] || '';
const jobs = [];
for (const f of fs.readdirSync(__dirname).filter(f => f.endsWith('_test.js') && f.includes(only)).sort())
    if (f === 'smoke_test.js') for (let i = 1; i <= 4; i++) jobs.push([f, { PART: `${i}/4` }]); else jobs.push([f, {}]);
let failed = 0, running = 0;
const t0 = Date.now();
(function next() {
    while (running < AT_ONCE && jobs.length) {
        const [f, env] = jobs.shift(), at = Date.now(), cmd = [process.execPath, path.join(__dirname, f)];
        if (process.env.SLOT) cmd.unshift(process.env.SLOT);
        running++;
        const p = spawn(cmd[0], cmd.slice(1), { env: { ...process.env, ...env } });
        let out = '';
        p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
        p.on('close', code => {
            const lines = out.trim().split('\n'), bad = lines.filter(l => /^FAIL/.test(l)), good = lines.filter(l => /^PASS/.test(l)).length;
            if (code || bad.length) { failed++; console.log((bad.length ? bad : lines.slice(-12)).join('\n')); }
            console.log(`${code || bad.length ? 'FAIL' : 'ok  '} ${f}${env.PART ? ' ' + env.PART : ''}: ${good} passed, ${bad.length} failed (${Math.round((Date.now() - at) / 1000)} s)`);
            running--;
            if (jobs.length || running) next();
            else { console.log(`${failed ? failed + ' WITH FAILURES' : 'ALL PASS'} in ${Math.round((Date.now() - t0) / 1000)} s`); process.exit(failed ? 1 : 0); }
        });
    }
})();
