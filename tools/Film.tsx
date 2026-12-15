// Copyright (c) 2026 - kunitoki@gmail.com
import React from 'react';
import {AbsoluteFill, Composition, Img, interpolate, registerRoot, staticFile, useCurrentFrame} from 'remotion';

type Scene = {
    title: string; kind: string; start: number; frames: number;
    code?: string; file?: string; image?: string; db?: number;
    wave?: string[][]; offset?: number;
    peaks?: number[]; episode?: string;
    cues: number[]; focus?: number[];
    show?: number[][];
    parameter?: boolean; postroll?: number;
};
type Props = {scenes: Scene[]};
const blue = '#656cff';
const mono = 'Menlo, monospace';

function Preroll({scene, frame}: {scene:Scene; frame:number}) {
    const beat = frame*8/scene.frames;
    const reveal = (start:number, end:number) => 1-Math.pow(1-interpolate(beat,[start,end],[0,1],
        {extrapolateLeft:'clamp',extrapolateRight:'clamp'}),3);
    const lift = reveal(1.8,3.5);
    const energy = scene.peaks![frame];
    return <AbsoluteFill style={{justifyContent:'center',alignItems:'center'}}>
        <div style={{position:'absolute',top:440-lift*148,transform:`scale(${0.72+0.24*reveal(0,1)+Math.min(0.04,energy*0.1)})`,
            opacity:reveal(0,0.7)}}>
            <Img src={staticFile('logo.png')} style={{width:200,height:200}}/>
        </div>
        <svg width="1920" height="320" style={{position:'absolute',top:380-lift*148}}>
            <defs>
                <linearGradient id="trace">
                    <stop stopColor="#4046ff" stopOpacity="0"/>
                    <stop offset="0.45" stopColor="#7376ff"/>
                    <stop offset="1" stopColor="#3345ff" stopOpacity="0"/>
                </linearGradient>
            </defs>
            {[-1,1].map(side => <g key={side} transform={`translate(${960+side*126} 160) scale(${side} 1)`}>
                {[0,1,2,3,4].map(layer => {
                    const path = Array.from({length:375},(_,i) => {
                        const t = i/374;
                        const phase = t*(32+layer*2)-beat*3+layer*1.2;
                        const amplitude = (34+energy*190)*Math.sin(Math.PI*t)**2;
                        const y = amplitude*Math.sin(phase)*Math.cos(phase*0.29+layer);
                        return `${i?'L':'M'}${i*2} ${y.toFixed(1)}`;
                    }).join('');
                    return <path key={layer} d={path} fill="none" stroke="url(#trace)" strokeWidth={layer ? 2 : 4}
                        opacity={reveal(0.15,1.5)*(layer ? 0.45 : 1)}/>;
                })}
            </g>)}
        </svg>
        <div style={{position:'absolute',top:560,textAlign:'center',opacity:lift,transform:`translateY(${36*(1-lift)}px)`}}>
            <div style={{fontSize:106,fontWeight:600,letterSpacing:-3}}>{scene.title}</div>
            <div style={{fontSize:40,marginTop:28,color:'#adaebf',opacity:reveal(3,4.4)}}>From JUCE to YUP! &nbsp; / &nbsp; Episode {scene.episode}</div>
        </div>
    </AbsoluteFill>;
}

function Excerpt({scene, frame}: {scene:Scene;frame:number}) {
    const source = scene.code!.split('\n');
    const cue = Math.max(0,scene.cues.findLastIndex(t => t<=frame));
    const lines = scene.show?.[cue].map(i=>source[i]) ?? source;
    const elapsed = scene.show ? Math.max(0,frame-scene.cues[cue]) : frame;
    const focus = scene.focus?.[cue];
    const size = Math.min(49, 2600/Math.max(...lines.map(l=>l.length)), 548/(lines.length*1.43));
    const previous = scene.focus?.[cue-1] ?? focus;
    const travel = 1-Math.pow(1-Math.min(1,Math.max(0,(frame-scene.cues[cue])/11)),3);
    return <div>
        <div style={{font:`31px ${mono}`,color:'#a6a8b8',marginBottom:30}}>{scene.file}</div>
        <div style={{position:'relative'}}>
        {focus !== undefined && previous !== undefined && <div style={{position:'absolute',inset:'0 0 auto',height:size*1.43,
            transform:`translateY(${(previous+(focus-previous)*travel)*100}%)`,background:'#111126',borderLeft:`4px solid ${blue}`}}/>}
        {lines.map((line,i) => {
            const selected = focus === i;
            const accent = selected || /applyGain|return new/.test(line);
            return <div key={i} style={{whiteSpace:'pre',font:`${size}px/1.43 ${mono}`,paddingLeft:26,
                borderLeft:`4px solid ${focus === undefined ? (accent ? blue : '#242538') : 'transparent'}`,
                color:accent ? '#adafff' : focus === undefined ? '#fafafa' : '#bcbcca',
                position:'relative',transform:`translateY(${Math.max(0,12-elapsed*2)}px)`,
                opacity:Math.min(1,Math.max(0,(elapsed-i*1.5)/6))}}>{line || ' '}</div>;
        })}
        </div>
    </div>;
}

function Formats({scene,frame}: {scene:Scene;frame:number}) {
    const cue = Math.max(0,scene.cues.findLastIndex(t=>t<=frame));
    const ports = [
        ['VST3','macOS, Windows, Linux',1],
        ['CLAP','macOS, Windows, Linux',1],
        ['AU','macOS · Audio Unit',2],
        ['AUv3','macOS · App extension',2],
        ['AAX','Pro Tools · AAX SDK required',3],
        ['LV2','In progress in YUP',4],
        ['Standalone','App · No host required',5]
    ] as const;
    return <svg width="1664" height="650" viewBox="0 0 1664 650">
        <text x="0" y="280" fill="#a1a3b6" fontSize="34">StereoGain.cpp</text>
        <text x="0" y="352" fill="white" fontFamily={mono} fontSize="56">gain_shared</text>
        <text x="0" y="422" fill="#a1a3b6" fontSize="32">One audio processor</text>
        {ports.map(([name,detail,step],i)=>{
            const y = 54+i*90;
            const active = cue === 0 || (cue === 5 ? i === 0 || i === 6 : cue === step);
            const reveal = Math.min(1,Math.max(0,(frame-i*4)/28));
            const path = `M430 331 C610 331 610 ${y} 805 ${y}`;
            const pulse = ((frame+i*7)%64)/64;
            return <g key={name}>
                <path d={path} fill="none" stroke={active ? blue : '#34344d'} strokeWidth={active?4:2}
                    pathLength="1" strokeDasharray={`${reveal} 1`}/>
                {active && reveal === 1 && <path d={path} stroke="#e4e6ff" fill="none" strokeWidth="6"
                    pathLength="1" strokeDasharray="0.055 1" strokeDashoffset={-pulse} strokeLinecap="round"/>}
                <g opacity={Math.max(0,2*reveal-1)}>
                    <circle cx="805" cy={y} r="10" stroke={active?'#aeb2ff':'#5b5c72'} fill={active?blue:'#11111a'} strokeWidth="3"/>
                    <text x="848" y={y+14} fontSize="44" fontWeight="600" fill={active?'white':'#9899aa'}>{name}</text>
                    <text x="1144" y={y+12} fontSize="34" fill={active?'#c4c7ff':'#838598'}>{detail}</text>
                </g>
            </g>;
        })}
        <circle cx="430" cy="331" r="15" fill={blue}/>
        <circle cx="430" cy="331" r="7" fill="white"/>
    </svg>;
}

function Signal({scene, frame}: {scene: Scene; frame: number}) {
    const elapsed = frame - scene.offset!;
    const active = elapsed >= 0 && elapsed < 192;
    const pass = elapsed >= 96 ? 1 : 0;
    const position = elapsed >= 192 ? 1536 : Math.max(0, elapsed % 96)*16;
    return <>
        <div style={{height:76, fontSize:52,position:'relative'}}>
            {scene.parameter ? (pass ? 'Gain  1.00' : 'Gain  0.50') : (pass ? 'StereoGain' : 'Bypassed')}
            {scene.parameter && <svg width="660" height="64" style={{position:'absolute',left:420}}>
                <path d="M20 32H640" stroke="#36374c" strokeWidth="8" strokeLinecap="round"/>
                <path d={`M20 32H${pass?640:330}`} stroke={blue} strokeWidth="8" strokeLinecap="round"/>
                {[20,330,640].map(x=><circle key={x} cx={x} cy="32" r="5" fill="#bfc3ff"/>)}
                <circle cx={pass?640:330} cy="32" r="17" fill="white"/>
                {elapsed>=96 && elapsed<112 && <circle cx="640" cy="32" r={17+(elapsed-96)*0.9}
                    stroke={blue} strokeWidth="3" fill="none" opacity={(112-elapsed)/16}/>}
            </svg>}
            <span style={{float:'right',fontFamily:mono}}>{(scene.parameter ? !pass : pass) ? `${scene.db!.toFixed(2)} dB` : '0.00 dB'}</span>
        </div>
        <svg width="1664" height="524">
            <defs><clipPath id="played"><rect x="0" y="-120" width={position} height="240"/></clipPath></defs>
            <g transform="translate(84 0)">
                {[0,1,2,3,4].map(second => <g key={second} transform={`translate(${second*384} 0)`}>
                    <path d="M0 6V465" stroke="#303039" strokeWidth="2"/>
                    <text y="509" textAnchor="middle" fill="#a6a8b8" fontSize="30">{second} s</text>
                </g>)}
                {scene.wave![pass].map((path,channel) => <g key={channel} transform={`translate(0 ${119+channel*232})`}>
                    <text x="-80" y="12" fill="#cccddd" fontSize="36">{channel?'R':'L'}</text>
                    <path d="M0 0H1536" stroke="#555672" strokeWidth="2"/>
                    {pass === 1 && <path d={scene.wave![0][channel]} stroke="#32334d" strokeWidth="1.3"/>}
                    <path d={path} stroke={blue} strokeWidth="1.3"/>
                    <path d={path} stroke="#b7c0ff" strokeWidth="1.3" clipPath="url(#played)"/>
                </g>)}
                {active && <path d={`M${position} 6V465`} stroke="white" strokeWidth="3"/>}
            </g>
        </svg>
    </>;
}

const Film = ({scenes}: Props) => {
    const frame = useCurrentFrame();
    const scene = scenes.findLast(s => frame >= s.start)!;
    const f = frame-scene.start;
    const remaining = scene.frames-f;
    const fade = Math.min(1,(f+1)/8,scene.postroll ? Math.max(0,(remaining-12)/(scene.postroll-24)) : remaining/8);
    return <AbsoluteFill style={{background:'black',color:'white',fontFamily:'Helvetica Neue, sans-serif'}}>
        <AbsoluteFill style={{opacity:fade}}>
            {scene.kind === 'preroll' ? <Preroll scene={scene} frame={f}/> : <div style={{padding:'105px 128px'}}>
                <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',borderBottom:'2px solid #252633',paddingBottom:32}}>
                    <div style={{fontSize:72,fontWeight:600,letterSpacing:-1.8}}>{scene.title}</div>
                    <Img src={staticFile('logo.png')} style={{width:90}}/>
                </div>
                <div style={{height:660,display:'flex',justifyContent:'center',flexDirection:'column'}}>
                    {scene.image ? <Img src={staticFile(scene.image)} style={{width:'100%',height:650,objectFit:'contain'}}/> :
                    scene.kind === 'formats' ? <Formats scene={scene} frame={f}/> :
                    scene.code ? <Excerpt scene={scene} frame={f}/> : <Signal scene={scene} frame={f}/>}
                </div>
            </div>}
        </AbsoluteFill>
    </AbsoluteFill>;
};
registerRoot(() => <Composition id="Tutorial" component={Film} width={1920} height={1080} fps={24}
    durationInFrames={24} defaultProps={{scenes: []} as Props}
    calculateMetadata={({props}) => ({durationInFrames:props.scenes.reduce((n,s)=>n+s.frames,0)})}/>);
