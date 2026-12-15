// Copyright (c) 2026 - kunitoki@gmail.com
import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {bundle} from '@remotion/bundler';
import {selectComposition, renderMedia, renderStill} from '@remotion/renderer';
import {episodeNarrator, releaseVoice} from './voice.mjs';
import {episodeMusic, postrollFrames, mixMusic} from './music.mjs';

const started = performance.now();
let stageStart = started;
function finished(stage) {
    const now = performance.now();
    console.log(`${stage}: ${((now-stageStart)/1000).toFixed(1)}s (${((now-started)/1000).toFixed(1)}s total)`);
    stageStart = now;
}

const mode = process.argv[2];
const audioOnly = process.argv[3] === '--qwen-audio';
const preview = mode === 'preview';
if (!preview && mode !== '01') throw Error('Only episode 01 is approved for production.');
const read = file => readFileSync(file, 'utf8');
const number = preview ? '01' : mode;
const episode = `episodes/${number}`;
const example = `${episode}/example`;
const manifest = JSON.parse(read(`${episode}/scenes.json`));
const music = episodeMusic(manifest.music);
const run = (cmd, ...args) => execFileSync(cmd, args, {maxBuffer: 32000000});
const target = audioOnly ? `audio/${mode}` : mode;
const deliver = `out/${target}`;
const scratch = `work/${target}`;
mkdirSync(deliver, {recursive:true});
mkdirSync(`${scratch}/images`, {recursive:true});
if (!existsSync('work/bootstrap.json')) throw Error('Run just bootstrap to record the CLI steps.');
const cli = JSON.parse(read('work/bootstrap.json'));
if (cli.commit !== JSON.parse(read(`${example}/yup.lock`)).yup.commit) throw Error('Framework changed. Run just bootstrap again.');
copyFileSync(`${example}/.yup/yup/docs/_static/logo-dark.png`,`${scratch}/images/logo.png`);
let take;
if (!preview || existsSync('work/audio.json')) {
    const record = preview || audioOnly ? 'work/audio.json' : 'work/capture.json';
    if (!existsSync(record)) throw Error('Run just capture first. No substitute images will be used.');
    take = JSON.parse(read(record));
    for (const [file, expected] of Object.entries(take.hashes))
        if (createHash('sha256').update(readFileSync(file)).digest('hex') !== expected)
            throw Error(`Stale take: ${file}. Record again.`);
}
const decode = file => run('ffmpeg','-v','error','-i',file,'-ar','48000','-ac','2','-f','s16le','-');
function stereoEnvelope(pcm) {
    const samples = pcm.length/4;
    return [0,1].map(channel => Array.from({length:1536}, (_,x) => {
        let low = 32767, high = -32768;
        const end = Math.floor((x+1)*samples/1536);
        for (let i=Math.floor(x*samples/1536); i<end; ++i) {
            const sample = pcm.readInt16LE(i*4+channel*2);
            low = Math.min(low,sample);
            high = Math.max(high,sample);
        }
        return `M${x} ${Math.round(-high/160)}V${Math.round(-low/160)}`;
    }).join(''));
}
const timeline = [], captions = [], chapters = [], scenes = [];
let cursor = 0;
const stamp = frame => new Date(Math.round(frame*1000/24)).toISOString().slice(11,23).replace('.',',');
function append(audio, gap = 8) {
    const frames = Math.ceil(audio.length/8000) + gap;
    timeline.push(audio, Buffer.alloc(frames*8000-audio.length));
    cursor += frames;
}
function qwenNarrator(name) {
    if (!name) throw Error('Choose a Qwen voice from just qwen-voices.');
    const profile = createHash('sha256').update(readFileSync('tools/qwen_voice.py')).update(name).digest('hex');
    return text => {
        const key = createHash('sha256').update(profile).update(text).digest('hex');
        const path = `work/narration/qwen/${key}.wav`;
        if (!existsSync(path)) {
            console.log(`Qwen: ${text}`);
            run('uv','run','--python','3.12','tools/qwen_voice.py','--voice',name,'--text',text,'--output',path);
        }
        return path;
    };
}
const selected = manifest.scenes.filter(scene => !preview || !['terminal','standalone','reaper'].includes(scene.kind));
const voice = audioOnly ? qwenNarrator(process.argv[4])
    : await episodeNarrator(selected.flatMap(scene => scene.lines));
async function speak(text) {
    const path = await voice(text);
    const start = cursor;
    const audio = decode(path);
    if (!audio.length) throw Error(`Empty narration: ${text}`);
    append(audio);
    const words = text.split(' ');
    const at = n => stamp(start + (cursor-start-8)*n/words.length);
    for (let i=0; i<words.length;) {
        const lines = [];
        const first = i;
        while (i<words.length && lines.length<2) {
            let line = words[i++];
            while (i<words.length && !/[.?!]$/.test(line) && line.length+words[i].length<42)
                line += ` ${words[i++]}`;
            lines.push(line);
            if (/[.?!]$/.test(line)) break;
        }
        if (lines.length === 2) {
            const left = lines[0].split(' ');
            while (left.length > 1 && lines[0].length-lines[1].length > left.at(-1).length+1) {
                lines[1] = `${left.pop()} ${lines[1]}`;
                lines[0] = left.join(' ');
            }
        }
        captions.push(`${captions.length+1}\n${at(first)} --> ${at(i)}\n${lines.join('\n')}\n`);
    }
}
finished('Music setup and input checks');
for (const scene of selected) {
    if (!take) throw Error('Run just audio for real build output and the REAPER comparison.');
    if (scene.chapter) chapters.push(`${stamp(cursor).slice(3,8)} ${scene.chapter}`);
    if (scene.kind === 'preroll') {
        scenes.push({...scene,start:cursor,frames:music.introFrames,peaks:music.peaks,episode:number});
        append(Buffer.alloc(0),music.introFrames);
        continue;
    }
    if (scene.file) {
        const lines = read(`${example}/${scene.file}`).split('\n');
        const i = lines.findIndex(l => l.trimStart().startsWith(scene.start));
        if (i < 0) throw Error(`Missing excerpt ${scene.start}`);
        scene.code = lines.slice(i,i+scene.count).map(l => l.slice(lines[i].length-lines[i].trimStart().length)).join('\n');
    }
    if (scene.kind === 'bootstrap') {
        scene.file = 'Terminal';
        scene.code = `$ ${cli.version.command}\n${cli.version.output.trim()}\n$ ${cli.create.command}`;
    }
    if (scene.kind === 'sync') {
        scene.file = 'Terminal';
        scene.code = `$ ${cli.sync.command}\n${cli.sync.output.trim().split('\n')[0]}\nyup.lock\ncmake/yup_bootstrap.cmake`;
    }
    if (scene.kind === 'commands') {
        scene.file = 'Terminal / project root';
        scene.code = ['configure','build gain_standalone_plugin','build gain_vst3_plugin'].map(command => {
            if (!existsSync(`${take.dir}/${command}.log`)) throw Error(`Missing command: ${command}`);
            return `$ just ${command}`;
        }).join('\n');
    }
    if (scene.show && (scene.show.length !== scene.lines.length ||
        scene.show.some(indices => indices.some(index => !scene.code.split('\n')[index]?.trim()))))
        throw Error(`Check the narrated excerpts in "${scene.title}".`);
    if (!audioOnly && ['terminal','standalone','reaper'].includes(scene.kind)) {
        scene.image = `${scene.kind}.png`;
        copyFileSync(`${take.dir}/${scene.image}`, `${scratch}/images/${scene.image}`);
    }
    scene.start = cursor;
    scene.db = take?.db;
    scene.cues = [];
    append(Buffer.alloc(0), 12);
    for (const [index,line] of scene.lines.entries()) {
        scene.cues.push(cursor-scene.start);
        await speak(line);
        if (index === 0 && scene.kind === 'compare') {
            scene.offset = cursor-scene.start;
            const passes = scene.parameter ? ['wet','unity'] : ['dry','wet'];
            const clips = passes.map(name => decode(`${take.dir}/${name}.wav`));
            scene.wave = clips.map(stereoEnvelope);
            append(clips[0],0);
            append(clips[1],10);
        }
    }
    scene.frames = cursor-scene.start;
    scenes.push(scene);
}
await releaseVoice();
append(Buffer.alloc(0),postrollFrames);
scenes.at(-1).frames += postrollFrames;
scenes.at(-1).postroll = postrollFrames;
writeFileSync(`${scratch}/mix.pcm`,Buffer.concat(timeline));
writeFileSync(`${deliver}/captions.srt`, captions.join('\n'));
writeFileSync(`${deliver}/transcript.txt`, scenes.map(s => `${s.title}\n${s.lines.join(' ')}`).join('\n\n'));
writeFileSync(`${deliver}/chapters.txt`,chapters.join('\n'));
finished('Narration, timeline and captions');
if (process.env.CAPTIONS_ONLY !== '1') await render();

async function render() {
    mixMusic(scratch,cursor,scenes,music);
    writeFileSync(`${scratch}/timeline.json`,JSON.stringify(scenes,null,2));
    finished('Soundtrack mix');
    if (audioOnly) {
        const output = `${deliver}/01-building-a-gain-plugin.wav`;
        copyFileSync(`${scratch}/soundtrack.wav`, output);
        console.log(`${output} / ${cursor/24} seconds / ${captions.length} captions`);
        return;
    }
    const serveUrl = await bundle({entryPoint: resolve('tools/Film.tsx'), publicDir: resolve(`${scratch}/images`), rootDir:resolve('tools')});
    finished('Remotion bundle');
    const options = {serveUrl,inputProps:{scenes},browserExecutable:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'};
    const composition = await selectComposition({...options,id:'Tutorial'});
    await renderStill({...options,composition,frame:Math.floor(music.introFrames*0.8),output:`${deliver}/thumbnail.png`});
    finished('Browser setup and thumbnail');
    if (process.env.STORYBOARD === '1') {
        for (const [i,scene] of scenes.entries()) {
            const frame = scene.start + Math.floor(scene.frames/2);
            await renderStill({...options,composition,frame,output:`${scratch}/scene-${String(i).padStart(2,'0')}.png`});
            finished(scene.title);
        }
        return;
    }
    let lastReport = 0;
    await renderMedia({...options,composition,codec:'h264',concurrency:6,muted:true,outputLocation:`${scratch}/video.mp4`,
        onProgress:({renderedFrames,encodedFrames}) => {
            const seconds = (performance.now()-stageStart)/1000;
            if (seconds-lastReport < 10) return;
            lastReport = seconds;
            console.log(`${seconds.toFixed(0)}s video: ${renderedFrames}/${cursor} rendered, ${encodedFrames} encoded, ${(renderedFrames/seconds).toFixed(1)} fps`);
        }});
    finished('Frame rendering and H.264 encoding');
    const movie = `${deliver}/01-building-a-gain-plugin.mp4`;
    run('ffmpeg','-y','-v','error','-i',`${scratch}/video.mp4`,'-i',`${scratch}/soundtrack.wav`,
        '-c:v','copy','-c:a','aac','-b:a','256k','-metadata','title=Building a Gain Plugin','-movflags','+faststart',movie);
    finished('AAC encoding and MP4 mux');
    const probe = JSON.parse(run('ffprobe','-v','error','-show_streams','-of','json',movie));
    const [video,audio] = probe.streams;
    if (video.width !== 1920 || video.height !== 1080 || video.codec_name !== 'h264' || audio.codec_name !== 'aac'
        || Math.abs(video.duration-audio.duration)>0.05 || Number(video.nb_frames)!==cursor) throw Error('Delivery verification failed');
    finished('Delivery checks');
    console.log(`${movie} / ${video.duration} seconds / ${captions.length} captions`);
}
