# yup-videos

**From JUCE to YUP** builds a stereo delay one lesson at a time. Episode 01 starts with a measurable signal path: two channels in, two out, half amplitude. The [series plan](plans/series.md) describes the six lessons. The [pilot script](episodes/01/scenes.json) drives both narration and animation.

## Episode 01: Building a Gain Plugin

Use macOS, Xcode, CMake 3.31+, Ninja, Git and `just`. From this directory:

```sh
just configure
just build gain_standalone_plugin
just build gain_vst3_plugin
just test
open build/StereoGain.app
```

The first configure fetches the pinned YUP source and SDK dependencies. The wrapper targets share [one processor](src/StereoGain.cpp). The standalone is a display, not a gain control. Use headphones and keep live monitoring off to avoid feedback. To hear the effect, add `build/VST3/Release` to a test host's VST3 search paths and rescan. Insert **StereoGain** on a stereo track. Toggle bypass without moving the fader. The output should drop by 6.02 dB, not go silent.

## Produce locally

Use Node 22.17+ with npm, Chrome in `/Applications`, and FFmpeg with ffprobe. For host renders use REAPER in `~/Applications`. No cloud account is needed.

```sh
npm ci --prefix tools
just voices
just configure
just preview
```

Open `out/preview/01-building-a-gain-plugin.mp4` to judge motion, narration and pacing. This is **not** the complete pilot. Without a verified REAPER take it uses only explanatory scenes.

### Narration

`just voices` runs [tools/voice.mjs](tools/voice.mjs) without building the plugin or launching REAPER. Compare the four readings in `out/voices/`. Heart is the default. To change the voice for both previews and final episodes, run `export YUP_VOICE=bf_emma` before rendering. Use `af_heart`, `af_bella`, `am_michael` or another [Kokoro voice ID](https://www.npmjs.com/package/kokoro-js). Regenerate the video after changing voices: speech duration determines scene cuts and captions.

The first synthesis downloads the [full-precision ONNX model](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX). [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) and `kokoro-js` are Apache-2.0 licensed. Synthesis runs locally on the CPU, with no script uploads or per-character charges. Unchanged clips are reused from `work/narration/`. Check Remotion's separate licensing terms before publishing.

The opening uses YUP's own `backdrop.jpg` and the in-video mark comes from `docs/_static/logo-dark.png` in the pinned checkout. The A/B display draws the peak envelope of each actual render. Run `just audio` before `just preview` to include it.

```sh
just audio
just capture
just episode 01
```

`just audio` exercises the real host without window capture. Each run stages a separate VST3, original loop and REAPER profile under `work/take-*`. The profile reads only the saved CoreAudio device and format settings from your REAPER preferences. It never writes to your normal configuration. If the device is unavailable, choose a connected device in REAPER, then quit once to save the selection. `just capture` repeats that process with screenshots. Grant the invoking app **System Settings > Privacy & Security > Screen & System Audio Recording**, relaunch it, and allow Terminal automation when prompted. Keep only the dedicated demo windows in frame. Review all captures for private information.

`just episode 01` requires the verified capture, not just the audio take. If a recorded source or asset changed, rerun `just capture`. Review the MP4, thumbnail, SRT, chapters and transcript in `out/01/` before starting episode 02. Keep `work/`, `build/` and `out/` local.
