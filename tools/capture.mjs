// Copyright (c) 2026 - kunitoki@gmail.com
import {execFileSync, spawn} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, cpSync, globSync} from 'node:fs';
import {homedir} from 'node:os';
import {resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {createHash} from 'node:crypto';

const capture = process.argv[2] === 'capture';
const example = 'episodes/01/example';
const reaper = `${homedir()}/Applications/REAPER.app/Contents/MacOS/REAPER`;
const run = (cmd, args) => execFileSync(cmd, args, {timeout: 120000, maxBuffer: 16000000});
const windowId = (...args) => run('osascript', ['-l', 'JavaScript', 'tools/window.js', ...args]).toString().trim();
if (capture) windowId();
mkdirSync('work', {recursive: true});
const dir = mkdtempSync(resolve('work/take-'));
console.log(dir);
for (const command of ['configure', 'build gain_standalone_plugin', 'build gain_vst3_plugin', 'test']) {
    console.log(`just ${command}`);
    const output = execFileSync('just', command.split(' '), {cwd:example,maxBuffer: 32000000, timeout: 1800000, stdio:['ignore','pipe','inherit']});
    writeFileSync(`${dir}/${command}.log`, output);
}
function artifact(pattern) {
    const matches = globSync(`${example}/${pattern}`);
    if (matches.length !== 1) throw Error(`Expected one ${pattern}, found ${matches}`);
    return resolve(matches[0]);
}
mkdirSync(`${dir}/profile`);
cpSync(artifact('build/**/StereoGain.vst3'), `${dir}/plugins/StereoGain.vst3`, {recursive: true});
const cfg = ['-cfgfile', `${dir}/profile/reaper.ini`, '-newinst', '-nosplash'];
const preferences = `${homedir()}/Library/Application Support/REAPER/reaper.ini`;
const deviceSettings = existsSync(preferences) ? readFileSync(preferences,'utf8').split(/\r?\n/)
    .filter(line => /^coreaudio(bs|bsuse|ignorereset|ignprojsr|indevnew|outdevnew|srate|srateuse)=/i.test(line)) : [];
if (!deviceSettings.some(line => /^coreaudiooutdevnew=.+/i.test(line)))
    throw Error('Select an audio device in REAPER Preferences > Audio > Device and quit REAPER once before recording.');
writeFileSync(cfg[1], `[REAPER]\n${deviceSettings.join('\n')}\nvstpath_arm64=${dir}/plugins\nvstpath64=${dir}/plugins\nvstpath=${dir}/plugins\nlastproject=\n`);

// A two-bar pluck pattern, panned by note. Both renders use the same source.
const notes = [55, 62, 67, 70, 74, 67, 62, 65, 53, 60, 65, 69, 72, 65, 60, 64];
const pcm = Buffer.alloc(48000 * 4 * 8);
for (let i = 0; i < pcm.length / 8; i++) {
    const beat = Math.floor(i / 12000);
    const t = (i % 12000) / 48000;
    const phase = 2 * Math.PI * 440 * 2 ** ((notes[beat] - 69) / 12) * t;
    const sample = (Math.sin(phase) + 0.23 * Math.sin(2 * phase)) * 0.48
        * Math.min(1, t * 500) * Math.exp(-22 * t) * Math.min(1, (0.25 - t) * 500);
    for (let ch = 0; ch < 2; ch++) pcm.writeFloatLE(sample * (beat % 2 === ch ? 1 : 0.55), i * 8 + ch * 4);
}
execFileSync('ffmpeg', ['-v', 'error', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', '-', `${dir}/loop.wav`], {input: pcm});

async function waitFor(get, label, seconds = 45) {
    for (let i = 0; i < seconds * 2; i++) {
        if (existsSync(`${dir}/error`)) throw Error(readFileSync(`${dir}/error`, 'utf8'));
        const result = get();
        if (result) return result;
        await sleep(500);
    }
    throw Error(`Timeout waiting for ${label}. Check startup dialogs.`);
}
async function shot(pid, title, name) {
    const id = await waitFor(() => windowId(String(pid), title), title);
    await sleep(1200);
    const path = `${dir}/${name}.png`;
    run('screencapture', ['-x', '-o', '-l', id, path]);
    const pixels = run('ffmpeg', ['-v', 'error', '-i', path, '-vf', 'scale=160:90', '-pix_fmt', 'gray', '-f', 'rawvideo', '-']);
    if (!pixels.length || Math.max(...pixels) - Math.min(...pixels) < 40) throw Error(`Blank ${name} capture`);
}
const host = spawn(reaper, [...cfg, '-splashlog', `${dir}/startup.log`, '-new', resolve('tools/reaper.lua')], {
    env: {...process.env, YUP_VIDEO_RUN: dir, YUP_VIDEO_CAPTURE: capture ? 'yes' : 'no'}
});
try {
    await waitFor(() => {
        if (host.exitCode !== null || host.signalCode !== null) throw Error('REAPER exited before running the script');
        return existsSync(`${dir}/ready`);
    }, 'REAPER scan and script', 150);
    if (capture) await shot(host.pid, 'StereoGain', 'reaper');
} finally {
    host.kill('SIGTERM');
    await waitFor(() => host.exitCode !== null || host.signalCode !== null, 'isolated host exit');
}
function render(name) {
    run(reaper, [...cfg, '-renderproject', `${dir}/${name}.rpp`]);
    const samples = run('ffmpeg', ['-v', 'error', '-i', `${dir}/${name}.wav`, '-f', 'f32le', '-']);
    return new Float32Array(samples.buffer, samples.byteOffset, samples.length / 4);
}
const dry = render('dry');
const wet = render('wet');
const unity = render('unity');
if (dry.length !== 384000 || dry.length !== wet.length || dry.length !== unity.length) throw Error('Expected four seconds of stereo at 48 kHz');
let input = 0, output = 0;
for (let i = 0; i < dry.length; i++) {
    if (Math.abs(dry[i] * 0.5 - wet[i]) > 0.0001) throw Error(`Wrong gain at ${i}`);
    if (Math.abs(dry[i] - unity[i]) > 0.0001) throw Error(`Wrong unity gain at ${i}`);
    input += dry[i] ** 2;
    output += wet[i] ** 2;
}
const db = 10 * Math.log10(output / input);
if (!(input > 1 && Math.abs(db + 6.0206) < 0.01)) throw Error('Silent or incorrect output');
console.log(`Measured ${db.toFixed(2)} dB`);
if (capture) {
    const app = spawn(artifact('build/**/StereoGain.app/Contents/MacOS/StereoGain'), []);
    try { await shot(app.pid, 'StereoGain', 'standalone'); } finally { app.kill('SIGTERM'); }
    run('osascript', ['tools/terminal.applescript', resolve(example), dir]);
}
const files = [...['CMakeLists.txt', 'justfile', 'yup.yaml', 'yup.lock', 'cmake/yup_bootstrap.cmake', 'src/StereoGain.cpp', 'tests/Gain.cpp'].map(f => `${example}/${f}`),
    ...['dry.wav', 'wet.wav', 'unity.wav', 'ready', ...(capture ? ['terminal.png', 'standalone.png', 'reaper.png'] : [])].map(f => `${dir}/${f}`)];
const hashes = Object.fromEntries(files.map(f => [f, createHash('sha256').update(readFileSync(f)).digest('hex')]));
writeFileSync(`work/${capture ? 'capture' : 'audio'}.json`, JSON.stringify({dir, db, hashes}, null, 2));
