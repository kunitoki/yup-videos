// Copyright (c) 2026 - kunitoki@gmail.com
import {execFileSync} from 'node:child_process';
import {homedir} from 'node:os';
import {resolve, sep} from 'node:path';

const fps = 24;
export const postrollFrames = 6.5 * fps;

export function episodeMusic({file, bpm}) {
    const root = resolve(homedir(),'Music/TheDailyGlitch');
    if (typeof file !== 'string' || !file || !resolve(root,file).startsWith(root+sep))
        throw Error('music.file must reference a track under ~/Music/TheDailyGlitch.');
    if (!Number.isFinite(bpm) || bpm <= 0) throw Error('music.bpm must be positive.');
    const track = resolve(root,file);
    const introFrames = Math.round(8 * 60 / bpm * fps);
    const pcm = execFileSync('ffmpeg', ['-v','error','-i',track,'-t',String(introFrames/fps),
        '-ar','48000','-ac','1','-f','s16le','-']);
    if (pcm.length < introFrames*4000) throw Error('Selected track is shorter than the eight-beat intro.');
    const peaks = Array.from({length:introFrames}, (_,i) => {
        let energy = 0;
        for (let j=0; j<2000; ++j) energy += (pcm.readInt16LE((i*2000+j)*2)/32768)**2;
        return Math.sqrt(energy/2000);
    });
    return {track, introFrames, peaks};
}

export function mixMusic(scratch, frames, scenes, {track, introFrames}) {
    const seconds = frames/fps;
    const intro = introFrames/fps;
    const postroll = seconds-postrollFrames/fps;
    const levels = [`0.1+0.34*clip((${intro}-t)/0.65,0,1)+0.34*clip((t-${postroll})/0.5,0,1)`];
    // Fade to silence around each comparison so the bed can't change its measured ratio.
    for (const scene of scenes.filter(s => s.kind === 'compare')) {
        const start = (scene.start+scene.offset)/fps;
        levels.push(`clip((${start-0.08}-t)/0.3,0,1)+clip((t-${start+8.08})/0.35,0,1)`);
    }
    const filter = [
        '[0:a]asplit=2[program][key]',
        `[1:a]aresample=48000,atrim=duration=${seconds},volume='${levels.map(l=>`(${l})`).join('*')}':eval=frame,afade=t=out:st=${postroll+0.5}:d=6[bed]`,
        '[bed][key]sidechaincompress=threshold=0.018:ratio=6:attack=9:release=420:link=maximum[ducked]',
        '[program][ducked]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.89:level=false:latency=true[mix]'
    ].join(';');
    const file = `${scratch}/soundtrack.wav`;
    execFileSync('ffmpeg', ['-v','error','-y','-f','s16le','-ar','48000','-ac','2','-i',`${scratch}/mix.pcm`,
        '-stream_loop','-1','-i',track,'-filter_complex',filter,'-map','[mix]','-c:a','pcm_s16le',file]);
    for (const scene of scenes.filter(s => s.kind === 'compare')) {
        const start = String((scene.start+scene.offset)/fps);
        const section = args => execFileSync('ffmpeg',['-v','error','-ss',start,...args,'-t','8','-f','s16le','-'],{maxBuffer:2000000});
        const actual = section(['-i',file]);
        const expected = section(['-f','s16le','-ar','48000','-ac','2','-i',`${scratch}/mix.pcm`]);
        if (actual.length !== 8*48000*4 || !actual.equals(expected))
            throw Error('The music mix altered the REAPER comparison.');
    }
}
