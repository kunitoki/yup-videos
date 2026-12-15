// Copyright (c) 2026 - kunitoki@gmail.com
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {copyFileSync, existsSync, mkdirSync, readFileSync} from 'node:fs';
import {basename} from 'node:path';
import {pathToFileURL} from 'node:url';

const model = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const speed = 0.98;
let narrator;

export async function narrate(text, voice) {
    const spoken = text.replaceAll('JUCE','Juice').replaceAll('YUP','Yup').replaceAll('CMake','C Make')
        .replaceAll('VST3','V S T three').replaceAll('REAPER','Reaper').replaceAll('MIDI','midi')
        .replaceAll('CLI','C L I').replaceAll('GUI','G U I').replaceAll('SDK','S D K').replaceAll('Xcode','X code');
    const key = createHash('sha256').update(`${model}:fp32:${voice}:${speed}:${spoken}`).digest('hex');
    const path = `work/narration/${key}.wav`;
    if (existsSync(path)) return path;
    mkdirSync('work/narration', {recursive:true});
    if (!narrator) {
        const {KokoroTTS} = await import('kokoro-js');
        narrator = await KokoroTTS.from_pretrained(model, {dtype:'fp32',device:'cpu'});
    }
    const clip = await narrator.generate(spoken, {voice,speed});
    if (!clip.audio.length || !clip.audio.every(Number.isFinite) || !clip.audio.some(x=>Math.abs(x)>0.01))
        throw Error(`Invalid Kokoro output for ${voice}: ${text}`);
    await clip.save(path);
    return path;
}

export async function releaseVoice() {
    await narrator?.model.dispose();
    narrator = undefined;
}

export async function episodeNarrator(lines, voice = process.env.YUP_VOICE || 'michael-me') {
    if (voice !== 'michael-me') return text => narrate(text, voice);
    const reference = 'work/michael-reference.wav';
    if (!existsSync(reference))
        throw Error(`Missing ${reference}. Supply the original recording or set YUP_VOICE=am_michael.`);
    const script = 'tools/clone_voice.py';
    const profile = createHash('sha256').update(readFileSync(script)).update(readFileSync(reference)).digest('hex');
    const dir = `work/narration/michael-me/${profile}`;
    const clips = new Map();
    const pending = new Set();
    for (const text of new Set(lines)) {
        const source = await narrate(text.replace(/\byup\b/gi, 'Yap'), 'am_michael');
        const output = `${dir}/${basename(source)}`;
        clips.set(text, output);
        if (!existsSync(output)) pending.add(source);
    }
    await releaseVoice();
    if (pending.size)
        execFileSync('uv', ['run','--python','3.12',script,reference,dir,...pending], {stdio:'inherit'});
    return text => clips.get(text);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    mkdirSync('out/voices', {recursive:true});
    const sample = "We're building a gain plugin in YUP. Just like in JUCE, we'll use the same processor in a standalone app and a VST3.";
    try {
        for (const voice of ['af_heart','af_bella','am_michael','bf_emma']) {
            const path = `out/voices/${voice}.wav`;
            copyFileSync(await narrate(sample,voice),path);
            console.log(path);
        }
    } finally {
        await releaseVoice();
    }
}
